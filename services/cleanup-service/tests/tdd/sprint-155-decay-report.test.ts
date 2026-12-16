import { query } from '../../src/database/db';
import { generateDecayReport } from '../../src/jobs/reputationDecayJob';
import { logger } from '../../src/utils/logger';

jest.mock('../../src/database/db', () => ({ query: jest.fn() }));
jest.mock('../../src/utils/logger', () => ({ logger: { info: jest.fn(), error: jest.fn() } }));

it('reports the same effective karma setting scoring uses, including zero', async () => {
  const community = { community_name: 'Fixture', total_users: '2', avg_months_inactive: '1', inactive_6mo: '0', inactive_12mo: '0' };
  (query as jest.Mock).mockResolvedValue({ rows: [
    { ...community, karma_decay_half_life_days: 0, reputation_half_life_months: 6 },
  ] });
  await generateDecayReport();
  expect(query).toHaveBeenCalledWith(expect.stringMatching(/LEFT JOIN communities\.community_configs/i));
  expect(query).not.toHaveBeenCalledWith(expect.stringMatching(/reputation_half_life_months/));
  expect(logger.info).toHaveBeenCalledWith('Reputation Decay Report', {
    communities: [expect.objectContaining({ community: 'Fixture', half_life_days: 0 })],
  });
});
