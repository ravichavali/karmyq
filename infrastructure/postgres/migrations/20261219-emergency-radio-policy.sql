-- Sprint 158: community emergency radio policy, key records and lifecycle backstop.
--
-- Additive only. No existing row is created or changed: a community without an emergency_policies
-- row is disabled, so every legacy community stays off. The tables hold public keys, signed proofs
-- and opaque envelopes wrapped to one holder; never a plaintext channel key or any device private key.
-- Revoked admin-key, enrollment and gateway rows are kept as history; partial unique indexes allow one
-- active row per holder while a revoked row for the same device survives a rotation.
--
-- Both appliers (gotcha migration-appliers-disagree-on-transaction-wrapping): no top-level
-- BEGIN/COMMIT/LOCK. Tables and indexes are guarded top-level statements; the functions are
-- CREATE OR REPLACE; trigger installation is one DO block. Rerunnable: CI replays this file over an
-- init.sql that already contains it.

CREATE TABLE IF NOT EXISTS communities.emergency_policies (
  community_id UUID PRIMARY KEY REFERENCES communities.communities(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  rotation_required BOOLEAN NOT NULL DEFAULT FALSE,
  region_code TEXT,
  location_codes JSONB NOT NULL DEFAULT '[]'::jsonb,
  signed_admin_key_bundle BYTEA,
  epoch INTEGER NOT NULL DEFAULT 0 CHECK (epoch >= 0),
  credential_ttl_days INTEGER NOT NULL DEFAULT 30 CHECK (credential_ttl_days BETWEEN 1 AND 30),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT emergency_policies_location_codes_array CHECK (jsonb_typeof(location_codes) = 'array')
);

-- One row per designated admin device key. Two distinct live admins, devices and keys are required
-- before a community can be enabled (enforced by community-service, Task 4).
CREATE TABLE IF NOT EXISTS communities.emergency_admin_keys (
  id UUID PRIMARY KEY,
  community_id UUID NOT NULL REFERENCES communities.communities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  device_id UUID NOT NULL,
  signing_public_key BYTEA NOT NULL,
  possession_signature BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS emergency_admin_active_user
  ON communities.emergency_admin_keys (community_id, user_id) WHERE revoked_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS emergency_admin_active_device
  ON communities.emergency_admin_keys (community_id, device_id) WHERE revoked_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS emergency_admin_active_key
  ON communities.emergency_admin_keys (community_id, signing_public_key) WHERE revoked_at IS NULL;

-- Pending member consent. Each epoch needs its own signed request; an enrollment points back to it.
CREATE TABLE IF NOT EXISTS communities.emergency_enrollment_requests (
  id UUID PRIMARY KEY,
  community_id UUID NOT NULL REFERENCES communities.communities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  device_id UUID NOT NULL,
  epoch INTEGER NOT NULL CHECK (epoch >= 1),
  signing_public_key BYTEA NOT NULL,
  encryption_public_key BYTEA NOT NULL,
  consented_at TIMESTAMPTZ NOT NULL,
  member_consent_signature BYTEA NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'approved', 'rejected', 'superseded')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT emergency_enrollment_requests_identity UNIQUE (id, community_id, user_id, device_id, epoch)
);
CREATE UNIQUE INDEX IF NOT EXISTS emergency_request_pending_member
  ON communities.emergency_enrollment_requests (community_id, user_id, epoch) WHERE state = 'pending';

CREATE TABLE IF NOT EXISTS communities.emergency_enrollments (
  id UUID PRIMARY KEY,
  request_id UUID NOT NULL,
  community_id UUID NOT NULL REFERENCES communities.communities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  device_id UUID NOT NULL,
  epoch INTEGER NOT NULL CHECK (epoch >= 1),
  signing_public_key BYTEA NOT NULL,
  encryption_public_key BYTEA NOT NULL,
  consented_at TIMESTAMPTZ NOT NULL,
  member_consent_signature BYTEA NOT NULL,
  approved_by_admin_key_id UUID NOT NULL REFERENCES communities.emergency_admin_keys(id) ON DELETE CASCADE,
  encrypted_channel_key BYTEA NOT NULL,
  signed_credential BYTEA NOT NULL,
  credential_expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  CONSTRAINT emergency_enrollments_request_same_epoch
    FOREIGN KEY (request_id, community_id, user_id, device_id, epoch)
    REFERENCES communities.emergency_enrollment_requests(id, community_id, user_id, device_id, epoch)
    ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS emergency_enrollment_active_member
  ON communities.emergency_enrollments (community_id, user_id, epoch) WHERE revoked_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS emergency_enrollment_active_device
  ON communities.emergency_enrollments (community_id, device_id, epoch) WHERE revoked_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS emergency_enrollment_request_once
  ON communities.emergency_enrollments (request_id);

-- A local one-radio gateway's own identity and its own wrapped channel key. local_link_fingerprint
-- pins the phone-to-gateway local link (the key or certificate shown in the gateway's setup QR).
CREATE TABLE IF NOT EXISTS communities.emergency_gateways (
  id UUID PRIMARY KEY,
  community_id UUID NOT NULL REFERENCES communities.communities(id) ON DELETE CASCADE,
  gateway_device_id UUID NOT NULL,
  epoch INTEGER NOT NULL CHECK (epoch >= 1),
  signing_public_key BYTEA NOT NULL,
  encryption_public_key BYTEA NOT NULL,
  local_link_fingerprint BYTEA NOT NULL,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_by_admin_key_id UUID NOT NULL REFERENCES communities.emergency_admin_keys(id) ON DELETE CASCADE,
  signed_approval BYTEA NOT NULL,
  encrypted_channel_key BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS emergency_gateway_active_device
  ON communities.emergency_gateways (community_id, gateway_device_id, epoch) WHERE revoked_at IS NULL;

-- Backstop for every membership writer, present and future: a member who leaves, is removed or is
-- deleted loses their active enrollment and pending requests; a member who stops being an admin loses
-- their admin key. Whenever an active key is revoked the community needs an admin-device rotation
-- before emergency mode can be used again. Rejoining never re-enrolls anyone.
CREATE OR REPLACE FUNCTION communities.emergency_revoke_member() RETURNS trigger
LANGUAGE plpgsql AS $fn$
DECLARE
  lost_member boolean;
  lost_admin boolean;
  revoked integer := 0;
  n integer;
BEGIN
  IF TG_OP = 'DELETE' THEN
    lost_member := true;
    lost_admin := true;
  ELSE
    lost_member := OLD.status = 'active' AND NEW.status IS DISTINCT FROM 'active';
    lost_admin := lost_member OR (OLD.role = 'admin' AND NEW.role IS DISTINCT FROM 'admin');
  END IF;

  IF lost_member THEN
    UPDATE communities.emergency_enrollments SET revoked_at = NOW()
      WHERE community_id = OLD.community_id AND user_id = OLD.user_id AND revoked_at IS NULL;
    GET DIAGNOSTICS n = ROW_COUNT;
    revoked := revoked + n;
    UPDATE communities.emergency_enrollment_requests SET state = 'superseded'
      WHERE community_id = OLD.community_id AND user_id = OLD.user_id AND state = 'pending';
  END IF;

  IF lost_admin THEN
    UPDATE communities.emergency_admin_keys SET revoked_at = NOW()
      WHERE community_id = OLD.community_id AND user_id = OLD.user_id AND revoked_at IS NULL;
    GET DIAGNOSTICS n = ROW_COUNT;
    revoked := revoked + n;
  END IF;

  IF revoked > 0 THEN
    UPDATE communities.emergency_policies SET rotation_required = TRUE, updated_at = NOW()
      WHERE community_id = OLD.community_id;
  END IF;
  RETURN NULL;
END
$fn$;

-- Archiving (or any status other than active) closes the community's emergency mode entirely.
CREATE OR REPLACE FUNCTION communities.emergency_revoke_community() RETURNS trigger
LANGUAGE plpgsql AS $fn$
BEGIN
  UPDATE communities.emergency_enrollments SET revoked_at = NOW()
    WHERE community_id = OLD.id AND revoked_at IS NULL;
  UPDATE communities.emergency_admin_keys SET revoked_at = NOW()
    WHERE community_id = OLD.id AND revoked_at IS NULL;
  UPDATE communities.emergency_gateways SET revoked_at = NOW()
    WHERE community_id = OLD.id AND revoked_at IS NULL;
  UPDATE communities.emergency_enrollment_requests SET state = 'superseded'
    WHERE community_id = OLD.id AND state = 'pending';
  UPDATE communities.emergency_policies
    SET enabled = FALSE, rotation_required = TRUE, updated_at = NOW()
    WHERE community_id = OLD.id;
  RETURN NULL;
END
$fn$;

DO $migration$
BEGIN
  -- Fail fast rather than queue behind live traffic; a failed migration rolls the deploy back.
  PERFORM set_config('lock_timeout', '10s', true);

  DROP TRIGGER IF EXISTS members_emergency_revoke ON communities.members;
  CREATE TRIGGER members_emergency_revoke
    AFTER UPDATE OF status, role OR DELETE ON communities.members
    FOR EACH ROW EXECUTE FUNCTION communities.emergency_revoke_member();

  DROP TRIGGER IF EXISTS communities_emergency_revoke ON communities.communities;
  CREATE TRIGGER communities_emergency_revoke
    AFTER UPDATE OF status ON communities.communities
    FOR EACH ROW
    WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status IS DISTINCT FROM 'active')
    EXECUTE FUNCTION communities.emergency_revoke_community();
END;
$migration$;
