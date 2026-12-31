-- Sprint 163 PR A (ADR-030, ADR-106): communities.communities decides who can join and how many fit.
--
-- access_type ('public' = join at once, anything else = ask first) and max_members were always what joining read.
-- community_configs.join_approval_required and member_cap were a second copy that nothing enforced, so the page could
-- say "Join approval required" on a community anyone could join. This makes the copies say what is enforced. Nobody's
-- access, membership or cap changes, a community without a config row stays without one, and a legacy cap outside
-- 1..150 (or NULL) is copied exactly as it is: the old 10..150 CHECK on the copy goes, rather than clamping it.
--
-- It also takes six settings that nothing applies out of the templates and the setup questions. Their columns and
-- every stored value stay. Question wording is changed only where a row still has the text we shipped, so a platform
-- admin's edits survive.
--
-- Both appliers (gotcha migration-appliers-disagree-on-transaction-wrapping): one DO block, no top-level
-- BEGIN/COMMIT/LOCK. Rerunnable: CI replays this file over an init.sql that already contains it.

DO $migration$
DECLARE
  withdrawn constant text[] := ARRAY[
    'outsider_response_allowed', 'base_karma_pool_per_request', 'trust_path_max_hops',
    'request_approval_required', 'new_member_karma_lockout_days', 'joining_counts_as_interaction'];
  -- The settings a setup answer can still change to some effect.
  applied constant text[] := ARRAY[
    'member_cap', 'join_approval_required', 'visibility_mode', 'enabled_request_types',
    'karma_split_helper', 'karma_split_requestor', 'karma_decay_half_life_days',
    'trust_depth_weight', 'trust_breadth_weight', 'trust_decay_half_life_days', 'min_interactions_for_trust'];
BEGIN
  -- Fail fast rather than queue behind live traffic; a failed migration rolls the deploy back.
  PERFORM set_config('lock_timeout', '10s', true);
  -- Hold writers of either copy off until this commits, community first: the application's order. Foreign-key checks
  -- from other tables still pass.
  LOCK TABLE communities.communities IN SHARE ROW EXCLUSIVE MODE;

  ALTER TABLE communities.community_configs DROP CONSTRAINT IF EXISTS community_configs_member_cap_check;

  UPDATE communities.community_configs AS cc
  SET join_approval_required = (c.access_type IS DISTINCT FROM 'public'),
      member_cap = c.max_members
  FROM communities.communities AS c
  WHERE c.id = cc.community_id
    AND (cc.join_approval_required IS DISTINCT FROM (c.access_type IS DISTINCT FROM 'public')
         OR cc.member_cap IS DISTINCT FROM c.max_members);

  UPDATE communities.config_templates
  SET config_json = config_json - withdrawn, updated_at = NOW()
  WHERE config_json ?| withdrawn;

  UPDATE communities.trust_question_choices
  SET config_delta = config_delta - withdrawn
  WHERE config_delta ?| withdrawn;

  UPDATE communities.trust_questions AS q
  SET subtext = shipped.new_text, updated_at = NOW()
  FROM (VALUES
    ('who_is_this_for', 'This shapes who can find you, join, and participate.',
     'This shapes how people join, how many can, and who can see and copy your settings.'),
    ('new_member_warmth', 'This controls how quickly newcomers can earn karma and post requests.',
     'This sets how many completed exchanges it takes to earn a small trust bonus here.')
  ) AS shipped (slug, old_text, new_text)
  WHERE q.slug = shipped.slug AND q.subtext = shipped.old_text;

  UPDATE communities.trust_question_choices AS choice
  SET description = shipped.new_text
  FROM communities.trust_questions AS q, (VALUES
    ('who_is_this_for', 'just_us', 'Private, invite-only. Small and intentional. Members are hand-picked.',
     'Joining needs approval. Small and intentional, with room for up to 50 people.'),
    ('new_member_warmth', 'trust_takes_time',
     'New members observe before participating. Karma and requests are gated for two weeks.',
     'Members earn a 5-point trust bonus after 3 completed exchanges in a year.'),
    ('new_member_warmth', 'cautious',
     'A short waiting period, then full access. Requests are open, karma comes after a week.',
     'Members earn a 5-point trust bonus after 2 completed exchanges in a year.'),
    ('new_member_warmth', 'open_arms',
     'New members can post and earn immediately. Joining itself counts as your first act.',
     'Members earn a 5-point trust bonus with their first completed exchange.')
  ) AS shipped (slug, value, old_text, new_text)
  WHERE choice.question_id = q.id AND q.slug = shipped.slug AND choice.value = shipped.value
    AND choice.description = shipped.old_text;

  -- A question none of whose answers changes anything is not asked (request_curation, as shipped).
  UPDATE communities.trust_questions AS q
  SET active = false, updated_at = NOW()
  WHERE q.active AND NOT EXISTS (
    SELECT 1 FROM communities.trust_question_choices AS choice
    WHERE choice.question_id = q.id AND choice.config_delta ?| applied);

  COMMENT ON COLUMN communities.communities.access_type IS
    'public: joining is immediate; anything else: joining asks for approval. The one rule every join reads (ADR-030, Sprint 163).';
  COMMENT ON COLUMN communities.communities.max_members IS
    'The most active members this community takes. The one cap every admission reads (ADR-106, Sprint 163).';
  COMMENT ON COLUMN communities.community_configs.join_approval_required IS
    'A copy of communities.access_type, kept for older readers. Never read to decide or show how joining works.';
  COMMENT ON COLUMN communities.community_configs.member_cap IS
    'A copy of communities.max_members, kept for older readers. Never read to decide or show the cap.';
END
$migration$;
