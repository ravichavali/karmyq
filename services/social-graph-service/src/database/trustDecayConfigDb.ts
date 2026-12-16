import { pool } from '../config/database';

export const DEFAULT_BOND_FADE_DAYS = 30;

export interface DecayConfig {
  communityId: string | null;
  baseHalfLifeDays: number;
  stabilityGrowthRate: number;
  disappearanceThreshold: number;
}

export async function getDecayConfig(communityId: string): Promise<DecayConfig> {
  const result = await pool.query(
    `SELECT $1::uuid AS community_id,
            COALESCE(cc.trust_decay_half_life_days, global.base_half_life_days, $2) AS base_half_life_days,
            COALESCE(local.stability_growth_rate, global.stability_growth_rate, 0.20) AS stability_growth_rate,
            COALESCE(local.disappearance_threshold, global.disappearance_threshold, 0.5) AS disappearance_threshold
     FROM (VALUES ($1::uuid)) AS requested(id)
     LEFT JOIN communities.community_configs cc ON cc.community_id = requested.id
     LEFT JOIN social_graph.trust_decay_config local ON local.community_id = requested.id
     LEFT JOIN social_graph.trust_decay_config global ON global.community_id IS NULL`,
    [communityId, DEFAULT_BOND_FADE_DAYS]
  );
  const row = result.rows[0];
  return {
    communityId: row.community_id,
    baseHalfLifeDays: row.base_half_life_days,
    stabilityGrowthRate: row.stability_growth_rate,
    disappearanceThreshold: row.disappearance_threshold,
  };
}

export async function getGlobalDecayConfig(): Promise<DecayConfig> {
  const result = await pool.query(
    `SELECT * FROM social_graph.trust_decay_config
     WHERE community_id IS NULL
     LIMIT 1`
  );
  const row = result.rows[0];
  return {
    communityId: null,
    baseHalfLifeDays: row?.base_half_life_days ?? DEFAULT_BOND_FADE_DAYS,
    stabilityGrowthRate: row?.stability_growth_rate ?? 0.20,
    disappearanceThreshold: row?.disappearance_threshold ?? 0.5,
  };
}

export async function upsertDecayConfig(
  communityId: string,
  params: Partial<Pick<DecayConfig, 'stabilityGrowthRate' | 'disappearanceThreshold'>>
): Promise<DecayConfig> {
  await pool.query(
    `INSERT INTO social_graph.trust_decay_config
       (community_id, stability_growth_rate, disappearance_threshold)
     VALUES ($1, COALESCE($2, 0.20), COALESCE($3, 0.5))
     ON CONFLICT (community_id) DO UPDATE SET
       stability_growth_rate = COALESCE($2, trust_decay_config.stability_growth_rate),
       disappearance_threshold = COALESCE($3, trust_decay_config.disappearance_threshold),
       updated_at = NOW()`,
    [communityId, params.stabilityGrowthRate ?? null, params.disappearanceThreshold ?? null]
  );
  return getDecayConfig(communityId);
}
