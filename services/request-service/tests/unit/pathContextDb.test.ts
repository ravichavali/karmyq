/**
 * Sprint 153 (ADR-111, R3): the path-context resolvers. Each returns the target only when the viewer has the
 * named context, else null. These lock the SQL guards and parameters; the integration suite runs them against
 * Postgres.
 */

const mockQuery = jest.fn();
jest.mock('../../src/database/db', () => ({ query: (...args: unknown[]) => mockQuery(...args) }));

import {
  matchPathTarget,
  providerOfferPathTarget,
  providerPathTarget,
  requestPathTarget,
} from '../../src/db/pathContextDb';

const REQUEST = '00000000-0000-4000-8000-000000000001';
const VIEWER = '00000000-0000-4000-8000-000000000002';
const TARGET = '00000000-0000-4000-8000-000000000003';
const COMMUNITY = '00000000-0000-4000-8000-000000000004';
const OTHER = '00000000-0000-4000-8000-000000000005';

const squash = (sql: string) => sql.replace(/\s+/g, ' ');
const lastSql = () => squash(mockQuery.mock.calls[0][0] as string);
const lastParams = () => mockQuery.mock.calls[0][1] as unknown[];

beforeEach(() => mockQuery.mockReset());

describe('requestPathTarget (C2)', () => {
  it('returns the requester and the chosen community', async () => {
    mockQuery.mockResolvedValue({ rows: [{ target_id: TARGET, community_id: COMMUNITY }] });
    await expect(requestPathTarget(REQUEST, VIEWER, COMMUNITY)).resolves.toEqual({ targetId: TARGET, communityId: COMMUNITY });
    expect(lastParams()).toEqual([REQUEST, VIEWER, COMMUNITY]);
  });

  it('defaults the surface community to null', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await requestPathTarget(REQUEST, VIEWER);
    expect(lastParams()).toEqual([REQUEST, VIEWER, null]);
  });

  it('requires an open, unexpired, readable request whose requester is not the viewer', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await expect(requestPathTarget(REQUEST, VIEWER)).resolves.toBeNull();
    const sql = lastSql();
    expect(sql).toContain("hr.status = 'open'");
    expect(sql).toContain('hr.expired = FALSE');
    expect(sql).toContain('hr.requester_id <> $2');
  });

  it('prefers the surface community only among communities where the viewer is active', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await requestPathTarget(REQUEST, VIEWER, OTHER);
    const sql = lastSql();
    expect(sql).toMatch(/(\w+)\.user_id = \$2 AND \1\.status = 'active'/);
    expect(sql).toContain('ORDER BY (rc.community_id IS NOT DISTINCT FROM $3::uuid) DESC, rc.community_id LIMIT 1');
  });

  it('maps a missing community to the platform scope', async () => {
    mockQuery.mockResolvedValue({ rows: [{ target_id: TARGET, community_id: null }] });
    await expect(requestPathTarget(REQUEST, VIEWER)).resolves.toEqual({ targetId: TARGET, communityId: null });
  });
});

describe('matchPathTarget (C1)', () => {
  it('limits to the two parties and returns the other one', async () => {
    mockQuery.mockResolvedValue({ rows: [{ target_id: TARGET, community_id: COMMUNITY }] });
    await expect(matchPathTarget(REQUEST, 'match-1', VIEWER)).resolves.toEqual({ targetId: TARGET, communityId: COMMUNITY });
    const sql = lastSql();
    expect(sql).toContain('(hr.requester_id = $3 OR m.responder_id = $3)');
    expect(sql).toContain('hr.requester_id <> m.responder_id');
    expect(lastParams()).toEqual([REQUEST, 'match-1', VIEWER]);
  });

  it('returns null when the viewer is not a party', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await expect(matchPathTarget(REQUEST, 'match-1', VIEWER)).resolves.toBeNull();
  });
});

describe('providerOfferPathTarget (C1)', () => {
  it('limits to the requester and the offering provider', async () => {
    mockQuery.mockResolvedValue({ rows: [{ target_id: TARGET }] });
    await expect(providerOfferPathTarget(REQUEST, 'offer-1', VIEWER)).resolves.toEqual({ targetId: TARGET, communityId: null });
    const sql = lastSql();
    expect(sql).toContain('(hr.requester_id = $3 OR o.provider_user_id = $3)');
    expect(sql).toContain('hr.requester_id <> o.provider_user_id');
  });
});

describe('providerPathTarget (C3)', () => {
  it('returns the owner of the profile the detail page serves, active or not, in the platform scope', async () => {
    mockQuery.mockResolvedValue({ rows: [{ target_id: TARGET }] });
    await expect(providerPathTarget('provider-1', VIEWER)).resolves.toEqual({ targetId: TARGET, communityId: null });
    const sql = lastSql();
    expect(sql).not.toContain('is_active');
    expect(sql).toContain('pp.user_id <> $2');
    expect(lastParams()).toEqual(['provider-1', VIEWER]);
  });

  it('returns null without a row', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await expect(providerPathTarget('provider-1', VIEWER)).resolves.toBeNull();
  });
});
