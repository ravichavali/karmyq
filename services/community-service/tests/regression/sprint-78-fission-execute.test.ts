/**
 * Sprint 78/Sprint 103 — executeSplit must leave both child communities usable:
 *   (a) each child gets one assigned child member as an active 'admin' member, and
 *   (b) each child's current_members is recomputed from actual membership
 *       (previously left at the table default 0, so children rendered empty).
 *
 * The pg pool/client is mocked; we assert on the exact SQL the function issues.
 */
import { executeSplit } from '../../src/services/fissionService';

const PROPOSAL_ID = 'prop-1';
const ADMIN_ID = 'admin-1';
const COMMUNITY_ID = 'parent-1';
const CHILD_A = 'child-a';
const CHILD_B = 'child-b';

function makeMockPool(calls: Array<{ sql: string; params: any[] }>, proposalStatus = 'approved') {
  let childInsertCount = 0;
  const client = {
    query: jest.fn(async (sql: string, params: any[] = []) => {
      calls.push({ sql, params });
      if (/SELECT \* FROM communities\.split_proposals/i.test(sql)) {
        return { rows: [{ id: PROPOSAL_ID, status: proposalStatus, community_id: COMMUNITY_ID, group_a_name: 'A', group_b_name: 'B' }] };
      }
      if (/SELECT id FROM communities\.members/i.test(sql)) {
        return { rows: [{ id: 'm-admin' }] }; // admin is a member of parent
      }
      if (/LEFT JOIN communities\.community_configs/i.test(sql)) {
        return { rows: [{ hasConfig: false, karma_decay_half_life_days: 180, trust_decay_half_life_days: 30 }] };
      }
      if (/SELECT name, description, location/i.test(sql)) {
        return { rows: [{ name: 'Parent', description: 'd', location: 'l', category: 'c', community_type: 'mutual_aid', access_type: 'public' }] };
      }
      if (/SELECT user_id, assigned_to FROM communities\.split_member_assignments/i.test(sql)) {
        return { rows: [{ user_id: 'u1', assigned_to: 'group_a' }, { user_id: 'u2', assigned_to: 'group_b' }] };
      }
      if (/INSERT INTO communities\.communities/i.test(sql)) {
        childInsertCount += 1;
        return { rows: [{ id: childInsertCount === 1 ? CHILD_A : CHILD_B }] };
      }
      return { rows: [] };
    }),
    release: jest.fn(),
  };
  return { connect: jest.fn(async () => client) } as any;
}

describe('Sprint 78 — executeSplit child finalization', () => {
  it('promotes one assigned child member to admin and recomputes current_members for BOTH children', async () => {
    const calls: Array<{ sql: string; params: any[] }> = [];
    const pool = makeMockPool(calls);

    const result = await executeSplit(PROPOSAL_ID, ADMIN_ID, pool);
    expect(result).toEqual({ childAId: CHILD_A, childBId: CHILD_B });

    const adminUpserts = calls.filter(
      (c) => /INSERT INTO communities\.members/i.test(c.sql) && /role\s*=\s*'admin'/i.test(c.sql)
    );
    // One admin upsert per child, targeting each child id with a member assigned to that child.
    expect(adminUpserts).toHaveLength(2);
    const upsertedChildIds = adminUpserts.map((c) => c.params[0]).sort();
    expect(upsertedChildIds).toEqual([CHILD_A, CHILD_B].sort());
    expect(adminUpserts.find((c) => c.params[0] === CHILD_A)?.params[1]).toBe('u1');
    expect(adminUpserts.find((c) => c.params[0] === CHILD_B)?.params[1]).toBe('u2');

    const recomputes = calls.filter(
      (c) => /UPDATE communities\.communities/i.test(c.sql) && /current_members\s*=\s*\(/i.test(c.sql)
    );
    expect(recomputes).toHaveLength(2);
    expect(recomputes.map((c) => c.params[0]).sort()).toEqual([CHILD_A, CHILD_B].sort());
  });

  it('carries each group\'s within-group trust edges + karma into its child (S86)', async () => {
    const calls: Array<{ sql: string; params: any[] }> = [];
    const pool = makeMockPool(calls); // assignments: u1→group_a (childA), u2→group_b (childB)

    await executeSplit(PROPOSAL_ID, ADMIN_ID, pool);

    // One trust-edge carry per child, copying FROM the parent community INTO the child, scoped to the
    // child's member group (full weight — no carry factor applied to within-group edges).
    const trustCarries = calls.filter(
      (c) => /INSERT INTO social_graph\.trust_edges/i.test(c.sql) && /FROM social_graph\.trust_edges/i.test(c.sql)
    );
    expect(trustCarries).toHaveLength(2);
    expect(trustCarries.map((c) => c.params[0]).sort()).toEqual([CHILD_A, CHILD_B].sort());
    trustCarries.forEach((c) => expect(c.params[1]).toBe(COMMUNITY_ID)); // copied FROM the parent
    // must carry `stability` (Sprint 68 half-life) — omitting it resets stable bonds to the 1.0 default
    trustCarries.forEach((c) => expect(c.sql).toMatch(/stability/));
    trustCarries.forEach((c) => expect(c.sql.match(/\bcarried_weight\b/g) ?? []).toHaveLength(2));
    // each child scoped to exactly its assigned group
    const childAGroup = trustCarries.find((c) => c.params[0] === CHILD_A)!.params[2];
    const childBGroup = trustCarries.find((c) => c.params[0] === CHILD_B)!.params[2];
    expect(childAGroup).toEqual(['u1']);
    expect(childBGroup).toEqual(['u2']);

    // One karma carry per child, parent → child, same group scoping.
    const karmaCarries = calls.filter(
      (c) => /INSERT INTO reputation\.karma_records/i.test(c.sql) && /FROM reputation\.karma_records/i.test(c.sql)
    );
    expect(karmaCarries).toHaveLength(2);
    expect(karmaCarries.map((c) => c.params[0]).sort()).toEqual([CHILD_A, CHILD_B].sort());
    karmaCarries.forEach((c) => expect(c.params[1]).toBe(COMMUNITY_ID));
  });

  it('assigns each child the same founder as its promoted live admin', async () => {
    const calls: Array<{ sql: string; params: any[] }> = [];
    await executeSplit(PROPOSAL_ID, ADMIN_ID, makeMockPool(calls));
    const childInserts = calls.filter(({ sql }) => /INSERT INTO communities\.communities/i.test(sql));
    // The service can set the founder in the insert or in an update in the same transaction.
    const founderUpdates = calls.filter(({ sql }) => /UPDATE communities\.communities\s+(?:\w+\s+)?SET creator_id/i.test(sql));
    const founderWrites = [...childInserts, ...founderUpdates];
    expect(founderWrites.some(({ params }) => params.includes('u1'))).toBe(true);
    expect(founderWrites.some(({ params }) => params.includes('u2'))).toBe(true);
  });

  it('refuses to execute a proposal that is not approved', async () => {
    const calls: Array<{ sql: string; params: any[] }> = [];
    const pool = makeMockPool(calls, 'voting');

    await expect(executeSplit(PROPOSAL_ID, ADMIN_ID, pool)).rejects.toThrow(/approved/i);

    // No child communities should have been created on the rejected path.
    expect(calls.some((c) => /INSERT INTO communities\.communities/i.test(c.sql))).toBe(false);
  });
});
