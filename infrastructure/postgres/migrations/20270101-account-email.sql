-- Sprint 164 PR A: email that gets you back in, and signing out everywhere.
--
-- Nothing here sends anything. auth-service and notification-service queue ids in notifications.email_outbox, and only
-- notification-service sends. notifications.can_mail(kind) is the one answer to "can this be sent", for every service, and
-- notifications.queue_email() the one way to queue a message.
--
-- Two addresses that differ only by case may already exist, so the index on lower(email) is not unique and nobody is
-- merged or renamed. Existing members stay unconfirmed, keep their sessions and get no message.
--
-- The email switch was stored but never read and never shown, so every FALSE in it is a column default, not a choice.
-- It becomes TRUE once, guarded by the old default: a second run must not undo what a member has chosen since.
--
-- Both appliers (gotcha migration-appliers-disagree-on-transaction-wrapping): no top-level BEGIN/COMMIT. Rerunnable.

ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS email_confirmed_at TIMESTAMPTZ;
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS sessions_valid_from TIMESTAMPTZ;
COMMENT ON COLUMN auth.users.sessions_valid_from IS
  'Access tokens issued before this moment are refused by every service. NULL: none are.';

CREATE INDEX IF NOT EXISTS idx_users_email_lower ON auth.users (lower(btrim(email::text)));

-- One-time links. Only the hash is kept: the raw token exists in the sender's memory and in the email.
CREATE TABLE IF NOT EXISTS auth.account_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CONSTRAINT account_tokens_purpose_check CHECK (purpose IN ('confirm_email', 'reset_password')),
  token_hash TEXT NOT NULL CONSTRAINT account_tokens_token_hash_key UNIQUE,
  email TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_account_tokens_user ON auth.account_tokens (user_id, purpose);
CREATE INDEX IF NOT EXISTS idx_account_tokens_expires ON auth.account_tokens (expires_at);

-- Who and what kind. Never an address, a name, a link or a token.
CREATE TABLE IF NOT EXISTS notifications.email_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CONSTRAINT email_outbox_kind_check
    CHECK (kind IN ('confirm_email', 'reset_password', 'offer_received', 'offer_accepted')),
  subject_id UUID,
  state TEXT NOT NULL DEFAULT 'queued' CONSTRAINT email_outbox_state_check
    CHECK (state IN ('queued', 'sending', 'sent', 'failed', 'dropped')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  claimed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ,
  last_error TEXT
);
COMMENT ON COLUMN notifications.email_outbox.last_error IS 'A code from our own list, never a mail server''s words.';
CREATE UNIQUE INDEX IF NOT EXISTS email_outbox_once_per_subject
  ON notifications.email_outbox (user_id, kind, subject_id) WHERE subject_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_email_outbox_due
  ON notifications.email_outbox (next_attempt_at) WHERE state IN ('queued', 'sending');
CREATE INDEX IF NOT EXISTS idx_email_outbox_recent ON notifications.email_outbox (user_id, kind, created_at);
CREATE INDEX IF NOT EXISTS idx_email_outbox_sent ON notifications.email_outbox (sent_at) WHERE sent_at IS NOT NULL;

-- One row, written only by notification-service.
CREATE TABLE IF NOT EXISTS notifications.mail_state (
  singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CONSTRAINT mail_state_one_row CHECK (singleton),
  ready BOOLEAN NOT NULL DEFAULT FALSE,
  reason TEXT NOT NULL DEFAULT 'off',
  holder_pid INTEGER,
  daily_limit INTEGER NOT NULL DEFAULT 0,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- TRUE only while the sender's own database connection is alive and holds its advisory lock (164, 1). A sender that
-- stops, however it stops, closes that connection, and the answer is FALSE at once. checked_at is for people to read.
CREATE OR REPLACE FUNCTION notifications.mail_ready() RETURNS BOOLEAN
LANGUAGE sql STABLE AS $mail_ready$
  SELECT EXISTS (
    SELECT 1
    FROM notifications.mail_state AS state
    JOIN pg_catalog.pg_locks AS held ON held.pid = state.holder_pid
    WHERE state.ready
      AND held.locktype = 'advisory' AND held.granted
      AND held.classid = 164 AND held.objid = 1 AND held.objsubid = 2
      AND held.database = (SELECT oid FROM pg_catalog.pg_database WHERE datname = current_database())
  )
$mail_ready$;

-- Can a message of this kind be sent, if it is queued now? Somebody must be sending, and the day's limit must have room
-- for it behind everything that is sent or waiting. The last fifth is kept for resets, so nothing else can block one.
CREATE OR REPLACE FUNCTION notifications.can_mail(wanted TEXT) RETURNS BOOLEAN
LANGUAGE sql STABLE AS $can_mail$
  SELECT notifications.mail_ready() AND (
    SELECT count(*) FROM notifications.email_outbox
    WHERE state IN ('queued', 'sending') OR sent_at > now() - interval '24 hours'
  ) < (
    SELECT CASE WHEN wanted = 'reset_password' THEN daily_limit ELSE floor(daily_limit * 0.8) END
    FROM notifications.mail_state
  )
$can_mail$;

-- Queue a message, and answer whether it is queued: everything that is queued can be sent. Callers take turns (164, 2), so
-- two of them can't both take the last place. The account row comes before that turn, because others hold it while they
-- wait for theirs. An account email has no subject, and one person gets at most three of a kind in an hour.
CREATE OR REPLACE FUNCTION notifications.queue_email(for_user UUID, wanted TEXT, about UUID DEFAULT NULL) RETURNS BOOLEAN
LANGUAGE plpgsql VOLATILE AS $queue_email$
BEGIN
  PERFORM 1 FROM auth.users WHERE id = for_user FOR KEY SHARE;
  IF NOT FOUND THEN RETURN FALSE; END IF;
  PERFORM pg_advisory_xact_lock(164, 2);
  IF NOT notifications.can_mail(wanted) THEN RETURN FALSE; END IF;
  IF about IS NULL AND (
    SELECT count(*) FROM notifications.email_outbox
    WHERE user_id = for_user AND kind = wanted AND created_at > now() - interval '1 hour'
  ) >= 3 THEN RETURN FALSE; END IF;
  INSERT INTO notifications.email_outbox (user_id, kind, subject_id) VALUES (for_user, wanted, about)
  ON CONFLICT (user_id, kind, subject_id) WHERE subject_id IS NOT NULL DO NOTHING;
  RETURN FOUND;
END
$queue_email$;

-- Queue a reset for each account of an address, and answer whether resets can be sent: decided in the same turn as the
-- queueing, so a yes is never given for a place that someone else has just taken. The answer is about email and never
-- about the accounts: for none, and for one that had its three within the hour, it is the same as for any other.
CREATE OR REPLACE FUNCTION notifications.queue_resets(accounts UUID[]) RETURNS BOOLEAN
LANGUAGE plpgsql VOLATILE AS $queue_resets$
BEGIN
  PERFORM 1 FROM auth.users WHERE id = ANY(accounts) ORDER BY id FOR KEY SHARE;
  PERFORM pg_advisory_xact_lock(164, 2);
  IF NOT notifications.can_mail('reset_password') THEN RETURN FALSE; END IF;
  PERFORM notifications.queue_email(account, 'reset_password') FROM unnest(accounts) AS account;
  RETURN TRUE;
END
$queue_resets$;

ALTER TABLE notifications.global_preferences
  ADD COLUMN IF NOT EXISTS email_off_key UUID NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX IF NOT EXISTS global_preferences_email_off_key
  ON notifications.global_preferences (email_off_key);

DO $migration$
DECLARE
  target text;
BEGIN
  FOREACH target IN ARRAY ARRAY['global_preferences', 'preferences'] LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'notifications' AND table_name = target
        AND column_name = 'email_enabled' AND column_default = 'false'
    ) THEN
      EXECUTE format('ALTER TABLE notifications.%I ALTER COLUMN email_enabled SET DEFAULT TRUE', target);
      EXECUTE format('UPDATE notifications.%I SET email_enabled = TRUE WHERE email_enabled = FALSE', target);
    END IF;
  END LOOP;
END
$migration$;

-- The stored copy of a borrow notice carried the ask's title and its recipients. It now holds ids, like the job it becomes.
UPDATE inventory.borrow_notification_outbox
SET payload = payload - 'title' - 'recipient_user_ids'
WHERE payload ?| ARRAY['title', 'recipient_user_ids'];
