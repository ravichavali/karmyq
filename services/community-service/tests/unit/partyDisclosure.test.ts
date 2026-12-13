/**
 * Sprint 153 (ADR-111, D7): shapePartyRows / shapePartyRow. The admin ids on a community link or fusion
 * proposal go only to a live admin of either party community; anyone else gets the row without them.
 * Roles come from getLiveRoles (live table read), never from the JWT claim.
 */

const mockGetLiveRoles = jest.fn();
jest.mock('../../src/utils/liveRole', () => ({
  getLiveRoles: (...args: unknown[]) => mockGetLiveRoles(...args),
}));

import { shapePartyRow, shapePartyRows } from '../../src/utils/partyDisclosure';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const C = '00000000-0000-4000-8000-00000000000c';
const CALLER = '00000000-0000-4000-8000-0000000000ff';

const link = {
  id: 'link-1', community_a_id: A, community_b_id: B, status: 'active',
  created_by_admin_a: 'admin-a', created_by_admin_b: 'admin-b',
};
const fusion = {
  id: 'fusion-1', community_a_id: A, community_b_id: B, status: 'pending',
  proposed_by: 'admin-a', accepted_by: 'admin-b',
};

beforeEach(() => mockGetLiveRoles.mockReset());

describe('shapePartyRows', () => {
  it('keeps the admin ids for a live admin of community A', async () => {
    mockGetLiveRoles.mockResolvedValue(new Map([[A, 'admin']]));
    const [row] = await shapePartyRows('community_link', [link], CALLER);
    expect(row).toMatchObject({ created_by_admin_a: 'admin-a', created_by_admin_b: 'admin-b' });
    expect(mockGetLiveRoles).toHaveBeenCalledWith([A, B], CALLER);
  });

  it('keeps the admin ids for a live admin of community B only', async () => {
    mockGetLiveRoles.mockResolvedValue(new Map([[B, 'admin']]));
    const [row] = await shapePartyRows('fusion_proposal', [fusion], CALLER);
    expect(row).toMatchObject({ proposed_by: 'admin-a', accepted_by: 'admin-b' });
  });

  it('drops the admin ids for a plain member of a party community', async () => {
    mockGetLiveRoles.mockResolvedValue(new Map([[A, 'member']]));
    const [row] = await shapePartyRows('community_link', [link], CALLER);
    expect(row).not.toHaveProperty('created_by_admin_a');
    expect(row).not.toHaveProperty('created_by_admin_b');
    expect(row).toMatchObject({ id: 'link-1', status: 'active' });
  });

  it('drops the admin ids for an admin of an unrelated community and for a signed-out caller', async () => {
    mockGetLiveRoles.mockResolvedValue(new Map([[C, 'admin']]));
    const [row] = await shapePartyRows('fusion_proposal', [fusion], CALLER);
    expect(row).not.toHaveProperty('proposed_by');
    expect(row).not.toHaveProperty('accepted_by');

    mockGetLiveRoles.mockResolvedValue(new Map());
    const [anon] = await shapePartyRows('fusion_proposal', [fusion], undefined);
    expect(anon).not.toHaveProperty('proposed_by');
  });

  it('shapes each row by its own parties in one live read', async () => {
    const other = { ...link, id: 'link-2', community_a_id: C, community_b_id: B };
    mockGetLiveRoles.mockResolvedValue(new Map([[A, 'admin']]));
    const rows = await shapePartyRows('community_link', [link, other], CALLER);
    expect(rows[0]).toHaveProperty('created_by_admin_a');
    expect(rows[1]).not.toHaveProperty('created_by_admin_a');
    expect(mockGetLiveRoles).toHaveBeenCalledTimes(1);
  });

  it('drops fields outside the allowlist', async () => {
    mockGetLiveRoles.mockResolvedValue(new Map([[A, 'admin']]));
    const [row] = await shapePartyRows('community_link', [{ ...link, secret_note: 'x' }], CALLER);
    expect(row).not.toHaveProperty('secret_note');
  });
});

describe('shapePartyRow', () => {
  it('returns null for a missing row without reading roles', async () => {
    await expect(shapePartyRow('community_link', null, CALLER)).resolves.toBeNull();
    expect(mockGetLiveRoles).not.toHaveBeenCalled();
  });

  it('shapes a single row like shapePartyRows', async () => {
    mockGetLiveRoles.mockResolvedValue(new Map());
    const row = await shapePartyRow('fusion_proposal', fusion, CALLER);
    expect(row).toMatchObject({ id: 'fusion-1' });
    expect(row).not.toHaveProperty('proposed_by');
  });
});
