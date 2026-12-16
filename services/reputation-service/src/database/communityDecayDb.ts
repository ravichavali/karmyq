import { query } from './db';

export const DEFAULT_KARMA_DECAY_DAYS = 180;

export async function getKarmaDecayDays(communityId: string): Promise<number> {
  const { rows } = await query(
    'SELECT karma_decay_half_life_days FROM communities.community_configs WHERE community_id = $1',
    [communityId],
  );
  return rows[0]?.karma_decay_half_life_days ?? DEFAULT_KARMA_DECAY_DAYS;
}
