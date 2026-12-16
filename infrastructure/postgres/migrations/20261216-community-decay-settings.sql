-- Sprint 155 / ADR-112: move live decay to community configuration and preserve carried bonds.
-- The DO block is atomic under both the deploy applier and CI's untracked replay.
DO $migration$
DECLARE
    global_before double precision;
    global_days integer;
    old_bond_default integer;
    old_karma_default integer;
    changed record;
BEGIN
    ALTER TABLE social_graph.trust_edges
        ADD COLUMN IF NOT EXISTS carried_weight double precision NOT NULL DEFAULT 0;

    DROP VIEW IF EXISTS social_graph.trust_edges_live;
    CREATE VIEW social_graph.trust_edges_live AS
        SELECT te.id, te.user_id_a, te.user_id_b, te.community_id,
               te.match_completed_count, te.endorsement_count, te.karma_given_count, te.event_count,
               te.raw_weight, te.last_interaction_at, te.created_at, te.updated_at,
               te.stability, te.carried_weight,
               te.raw_weight * exp(
                   (-extract(epoch FROM (now() - te.last_interaction_at)) / 86400.0)::double precision
                   / (te.stability * COALESCE(cc.trust_decay_half_life_days, global.base_half_life_days, 30))
               ) AS current_weight
        FROM social_graph.trust_edges AS te
        LEFT JOIN communities.community_configs AS cc ON cc.community_id = te.community_id
        LEFT JOIN social_graph.trust_decay_config AS global ON global.community_id IS NULL;

    SELECT base_half_life_days INTO global_before
    FROM social_graph.trust_decay_config
    WHERE community_id IS NULL;

    global_days := COALESCE(LEAST(365, GREATEST(30, round(global_before)))::integer, 30);
    IF global_before IS NOT NULL AND global_before IS DISTINCT FROM global_days::double precision THEN
        UPDATE social_graph.trust_decay_config
        SET base_half_life_days = global_days
        WHERE community_id IS NULL;
        RAISE NOTICE 'Global bond fade time changed from % to % days', global_before, global_days;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'social_graph.trust_decay_config'::regclass
          AND conname = 'trust_decay_config_global_fade_time_check'
    ) THEN
        ALTER TABLE social_graph.trust_decay_config
            ADD CONSTRAINT trust_decay_config_global_fade_time_check
            CHECK (community_id IS NOT NULL OR
                (base_half_life_days BETWEEN 30 AND 365 AND base_half_life_days = round(base_half_life_days)));
    END IF;

    SELECT column_default::integer INTO old_bond_default
    FROM information_schema.columns
    WHERE table_schema = 'communities' AND table_name = 'community_configs'
      AND column_name = 'trust_decay_half_life_days';

    IF old_bond_default IS DISTINCT FROM 30 THEN
        FOR changed IN
            SELECT community_id, base_half_life_days,
                   LEAST(365, GREATEST(30, round(base_half_life_days)))::integer AS days
            FROM social_graph.trust_decay_config
            WHERE community_id IS NOT NULL
              AND (base_half_life_days NOT BETWEEN 30 AND 365 OR base_half_life_days <> round(base_half_life_days))
        LOOP
            RAISE NOTICE 'Community % bond fade time changed from % to % days',
                changed.community_id, changed.base_half_life_days, changed.days;
        END LOOP;

        UPDATE communities.community_configs AS cc
        SET trust_decay_half_life_days = COALESCE((
            SELECT LEAST(365, GREATEST(30, round(legacy.base_half_life_days)))::integer
            FROM social_graph.trust_decay_config AS legacy WHERE legacy.community_id = cc.community_id
        ), global_days);

        INSERT INTO communities.community_configs (
            community_id, karma_decay_half_life_days, trust_decay_half_life_days,
            community_evolution_enabled, visibility_mode
        )
        SELECT legacy.community_id, 180,
               LEAST(365, GREATEST(30, round(legacy.base_half_life_days)))::integer,
               false, 'members_only'
        FROM social_graph.trust_decay_config AS legacy
        WHERE legacy.community_id IS NOT NULL
          AND NOT EXISTS (
              SELECT 1 FROM communities.community_configs AS cc WHERE cc.community_id = legacy.community_id
          );

        ALTER TABLE communities.community_configs ALTER COLUMN trust_decay_half_life_days SET DEFAULT 30;
    ELSE
        RAISE NOTICE 'Skipping community bond backfill: default is already 30 days';
    END IF;

    SELECT column_default::integer INTO old_karma_default
    FROM information_schema.columns
    WHERE table_schema = 'communities' AND table_name = 'community_configs'
      AND column_name = 'karma_decay_half_life_days';

    IF old_karma_default IS DISTINCT FROM 180 THEN
        UPDATE communities.community_configs
        SET karma_decay_half_life_days = 180
        WHERE karma_decay_half_life_days IS NULL OR karma_decay_half_life_days = 0;

        FOR changed IN
            SELECT community_id, karma_decay_half_life_days
            FROM communities.community_configs WHERE karma_decay_half_life_days <> 180
        LOOP
            RAISE NOTICE 'Community % karma now uses its configured % day half-life',
                changed.community_id, changed.karma_decay_half_life_days;
        END LOOP;

        ALTER TABLE communities.community_configs ALTER COLUMN karma_decay_half_life_days SET DEFAULT 180;
    ELSE
        RAISE NOTICE 'Skipping community karma backfill: default is already 180 days';
    END IF;

    ALTER TABLE communities.community_configs
        ALTER COLUMN karma_decay_half_life_days SET NOT NULL,
        ALTER COLUMN trust_decay_half_life_days SET NOT NULL;

    UPDATE communities.config_templates
    SET config_json = config_json || '{"karma_decay_half_life_days":180,"trust_decay_half_life_days":30}'::jsonb;

    UPDATE communities.trust_question_choices AS choice
    SET config_delta = choice.config_delta || jsonb_build_object('trust_decay_half_life_days', fade.days)
    FROM communities.trust_questions AS question,
         (VALUES ('forever', 180), ('seasonal', 60), ('present', 30)) AS fade (value, days)
    WHERE choice.question_id = question.id AND question.slug = 'generosity_memory' AND choice.value = fade.value;

    DROP FUNCTION IF EXISTS reputation.calculate_decayed_karma(uuid, uuid);
    DROP FUNCTION IF EXISTS reputation.calculate_decayed_karma(integer, timestamp with time zone, integer);

    COMMENT ON COLUMN communities.community_configs.karma_decay_half_life_days IS 'Karma half-life in days; 0 disables decay.';
    COMMENT ON COLUMN communities.community_configs.trust_decay_half_life_days IS 'Bond fade time in days (a 1/e time constant).';
END;
$migration$;
