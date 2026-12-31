import { query, type TxQuery } from '../database/db';

export const DEFAULT_KARMA_DECAY_DAYS = 180;
export const DEFAULT_BOND_FADE_DAYS = 30;

export type DecaySettings = {
  karma_decay_half_life_days: number;
  trust_decay_half_life_days: number;
};

export async function readDecaySettings(communityId: string, q: TxQuery = query): Promise<DecaySettings & { hasConfig: boolean }> {
  const { rows: [row] } = await q(
    `SELECT cc.community_id IS NOT NULL AS "hasConfig",
            COALESCE(cc.karma_decay_half_life_days, $2) AS karma_decay_half_life_days,
            COALESCE(cc.trust_decay_half_life_days, global.base_half_life_days, $3) AS trust_decay_half_life_days
     FROM (VALUES ($1::uuid)) AS requested(community_id)
     LEFT JOIN communities.community_configs cc USING (community_id)
     LEFT JOIN social_graph.trust_decay_config global ON global.community_id IS NULL`,
    [communityId, DEFAULT_KARMA_DECAY_DAYS, DEFAULT_BOND_FADE_DAYS],
  );
  return row;
}

/**
 * The first save of these settings makes the community's config row. Its copies of the join rule and cap come from the
 * community, never from the column defaults (Sprint 163), so lock the community first unless this transaction made it.
 */
export async function writeDecaySettings(communityId: string, patch: Partial<DecaySettings>, q: TxQuery): Promise<void> {
  const karma = patch.karma_decay_half_life_days ?? null;
  const bond = patch.trust_decay_half_life_days ?? null;
  await q(
    `INSERT INTO communities.community_configs
       (community_id, karma_decay_half_life_days, trust_decay_half_life_days, community_evolution_enabled, visibility_mode,
        join_approval_required, member_cap)
     SELECT c.id, COALESCE($2::integer, $4::integer), COALESCE($3::integer, (
       SELECT base_half_life_days FROM social_graph.trust_decay_config WHERE community_id IS NULL
     )::integer, $5::integer), false, 'members_only', c.access_type IS DISTINCT FROM 'public', c.max_members
     FROM communities.communities c WHERE c.id = $1
     ON CONFLICT (community_id) DO UPDATE SET
       karma_decay_half_life_days = COALESCE($2::integer, community_configs.karma_decay_half_life_days),
       trust_decay_half_life_days = COALESCE($3::integer, community_configs.trust_decay_half_life_days),
       updated_at = NOW()`,
    [communityId, karma, bond, DEFAULT_KARMA_DECAY_DAYS, DEFAULT_BOND_FADE_DAYS],
  );
}
