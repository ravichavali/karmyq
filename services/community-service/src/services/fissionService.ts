import { Pool } from 'pg';
import { readDecaySettings, writeDecaySettings } from './decaySettings';

export interface TrustEdge {
  user_id_a: string;
  user_id_b: string;
  effective_weight: number;
}

export interface ClusterResult {
  groupA: string[];
  groupB: string[];
}

export interface SplitAdminSelectionContext {
  executingAdminId: string;
  parentAdmins: Set<string>;
  joinedAtByUser: Map<string, string>;
  trustEdges: TrustEdge[];
}

// Pure function — testable without DB
export function computeSizeAlert(memberCount: number): string | null {
  if (memberCount >= 140) return 'urgent_split';
  if (memberCount >= 130) return 'recommend_split';
  if (memberCount >= 120) return 'approaching';
  return null;
}

function trustDegreeWithinGroup(userId: string, group: Set<string>, edges: TrustEdge[]): number {
  return edges.reduce((total, edge) => {
    const touchesUser = edge.user_id_a === userId || edge.user_id_b === userId;
    const other = edge.user_id_a === userId ? edge.user_id_b : edge.user_id_a;
    return touchesUser && group.has(other) ? total + Number(edge.effective_weight) : total;
  }, 0);
}

function compareJoinedThenId(a: string, b: string, joinedAtByUser: Map<string, string>): number {
  const joinedA = joinedAtByUser.get(a) ?? '';
  const joinedB = joinedAtByUser.get(b) ?? '';
  if (joinedA !== joinedB) return joinedA.localeCompare(joinedB);
  return a.localeCompare(b);
}

export function selectChildAdmin(group: string[], context: SplitAdminSelectionContext): string {
  if (group.length === 0) throw new Error('Cannot select admin for empty child group');
  if (group.includes(context.executingAdminId)) return context.executingAdminId;

  const assignedParentAdmins = group
    .filter((userId) => context.parentAdmins.has(userId))
    .sort((a, b) => compareJoinedThenId(a, b, context.joinedAtByUser));
  if (assignedParentAdmins.length > 0) return assignedParentAdmins[0];

  const groupSet = new Set(group);
  return [...group].sort((a, b) => {
    const degreeDelta =
      trustDegreeWithinGroup(b, groupSet, context.trustEdges) -
      trustDegreeWithinGroup(a, groupSet, context.trustEdges);
    if (degreeDelta !== 0) return degreeDelta;
    return compareJoinedThenId(a, b, context.joinedAtByUser);
  })[0];
}

// Pure function — testable without DB
export function clusterMembers(members: string[], edges: TrustEdge[]): ClusterResult {
  if (members.length === 0) return { groupA: [], groupB: [] };
  if (members.length === 1) return { groupA: members, groupB: [] };

  // Build adjacency: total trust degree per member
  const degree = new Map<string, number>();
  for (const m of members) degree.set(m, 0);

  for (const e of edges) {
    if (degree.has(e.user_id_a) && degree.has(e.user_id_b)) {
      degree.set(e.user_id_a, (degree.get(e.user_id_a) ?? 0) + e.effective_weight);
      degree.set(e.user_id_b, (degree.get(e.user_id_b) ?? 0) + e.effective_weight);
    }
  }

  // Sort by degree descending; members with no edges go last
  const sorted = [...members].sort((a, b) => (degree.get(b) ?? 0) - (degree.get(a) ?? 0));
  const half = Math.ceil(sorted.length / 2);

  const groupA = new Set<string>(sorted.slice(0, half));
  const groupB = new Set<string>(sorted.slice(half));

  // Build edge weight lookup
  const edgeWeight = (a: string, b: string): number => {
    let w = 0;
    for (const e of edges) {
      if ((e.user_id_a === a && e.user_id_b === b) || (e.user_id_a === b && e.user_id_b === a)) {
        w += e.effective_weight;
      }
    }
    return w;
  };

  const trustToGroup = (member: string, group: Set<string>): number => {
    let total = 0;
    for (const other of group) {
      if (other !== member) total += edgeWeight(member, other);
    }
    return total;
  };

  // Iterative improvement: up to 10 passes
  // Balance check: after the swap, |newA.size - newB.size| must be <= 1
  for (let pass = 0; pass < 10; pass++) {
    let swapped = false;
    for (const member of [...groupA]) {
      const toSame = trustToGroup(member, groupA);
      const toOther = trustToGroup(member, groupB);
      // After moving member from A to B: newA = size-1, newB = size+1
      const balanced = Math.abs((groupA.size - 1) - (groupB.size + 1)) <= 1;
      if (toOther > toSame && balanced) {
        groupA.delete(member);
        groupB.add(member);
        swapped = true;
      }
    }
    for (const member of [...groupB]) {
      const toSame = trustToGroup(member, groupB);
      const toOther = trustToGroup(member, groupA);
      // After moving member from B to A: newA = size+1, newB = size-1
      const balanced = Math.abs((groupA.size + 1) - (groupB.size - 1)) <= 1;
      if (toOther > toSame && balanced) {
        groupB.delete(member);
        groupA.add(member);
        swapped = true;
      }
    }
    if (!swapped) break;
  }

  return { groupA: [...groupA], groupB: [...groupB] };
}

export async function clusterCommunityMembers(
  communityId: string,
  pool: Pool
): Promise<ClusterResult> {
  const membersRes = await pool.query(
    `SELECT user_id FROM communities.members WHERE community_id = $1 AND status = 'active'`,
    [communityId]
  );
  const members: string[] = membersRes.rows.map((r: any) => r.user_id);

  const edgesRes = await pool.query(
    `SELECT user_id_a, user_id_b, current_weight AS effective_weight
     FROM social_graph.trust_edges_live
     WHERE community_id = $1
       AND user_id_a = ANY($2::uuid[])
       AND user_id_b = ANY($2::uuid[])`,
    [communityId, members]
  );
  const edges: TrustEdge[] = edgesRes.rows;

  return clusterMembers(members, edges);
}

export async function executeSplit(
  splitId: string,
  adminId: string,
  pool: Pool
): Promise<{ childAId: string; childBId: string }> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Fetch and validate proposal
    const propRes = await client.query(
      `SELECT * FROM communities.split_proposals WHERE id = $1 FOR UPDATE`,
      [splitId]
    );
    const proposal = propRes.rows[0];
    if (!proposal) throw new Error('Proposal not found');
    if (proposal.status !== 'approved') throw new Error('Proposal must be in approved status');

    const communityId = proposal.community_id;

    // 2. Lock the parent and get its info. Each child takes the parent's join rule and cap (Sprint 163), and the lock
    //    keeps a founder's save or a join that crosses this split wholly before it or after it. A child that starts over
    //    its cap keeps everyone and admits nobody until there is room.
    const parentRes = await client.query(
      `SELECT name, description, location, category, community_type, access_type, max_members FROM communities.communities WHERE id = $1
       FOR NO KEY UPDATE`,
      [communityId]
    );
    const parent = parentRes.rows[0];

    // The route's check came before the lock: an admin who left or was demoted meanwhile splits nothing (Sprint 163).
    const adminCheck = await client.query(
      `SELECT id FROM communities.members WHERE community_id = $1 AND user_id = $2 AND role = 'admin' AND status = 'active'`,
      [communityId, adminId]
    );
    if (!adminCheck.rows.length) throw new Error('Admin only');

    // 3. Auto-assign unassigned members to the smaller group
    const assignRes = await client.query(
      `SELECT user_id, assigned_to FROM communities.split_member_assignments WHERE proposal_id = $1`,
      [splitId]
    );
    const groupACnt = assignRes.rows.filter((r: any) => r.assigned_to === 'group_a').length;
    const groupBCnt = assignRes.rows.filter((r: any) => r.assigned_to === 'group_b').length;
    const defaultGroup = groupACnt <= groupBCnt ? 'group_a' : 'group_b';
    await client.query(
      `UPDATE communities.split_member_assignments
       SET assigned_to = $1
       WHERE proposal_id = $2 AND assigned_to = 'unassigned'`,
      [defaultGroup, splitId]
    );

    // 4. Create child community A
    const childARes = await client.query(
      `INSERT INTO communities.communities (name, description, location, category, community_type, access_type, max_members, creator_id, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active') RETURNING id`,
      [proposal.group_a_name, parent.description, parent.location, parent.category, parent.community_type, parent.access_type, parent.max_members, adminId]
    );
    const childAId = childARes.rows[0].id;

    // 5. Create child community B
    const childBRes = await client.query(
      `INSERT INTO communities.communities (name, description, location, category, community_type, access_type, max_members, creator_id, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active') RETURNING id`,
      [proposal.group_b_name, parent.description, parent.location, parent.category, parent.community_type, parent.access_type, parent.max_members, adminId]
    );
    const childBId = childBRes.rows[0].id;

    // 6. Move members to child communities
    const finalAssignments = await client.query(
      `SELECT user_id, assigned_to FROM communities.split_member_assignments WHERE proposal_id = $1`,
      [splitId]
    );
    for (const row of finalAssignments.rows) {
      const targetId = row.assigned_to === 'group_a' ? childAId : childBId;
      await client.query(
        `INSERT INTO communities.members (community_id, user_id, role, status)
         VALUES ($1, $2, 'member', 'active')
         ON CONFLICT (community_id, user_id) DO NOTHING`,
        [targetId, row.user_id]
      );
    }

    // The members assigned to each child — used to carry their existing bonds + karma forward.
    const groupA = finalAssignments.rows.filter((r: any) => r.assigned_to === 'group_a').map((r: any) => r.user_id);
    const groupB = finalAssignments.rows.filter((r: any) => r.assigned_to === 'group_b').map((r: any) => r.user_id);
    const parentMembersRes = await client.query(
      `SELECT user_id, role, joined_at
       FROM communities.members
       WHERE community_id = $1 AND status = 'active'`,
      [communityId]
    );
    const parentAdmins = new Set(
      parentMembersRes.rows.filter((row: any) => row.role === 'admin').map((row: any) => row.user_id)
    );
    const joinedAtByUser = new Map(
      parentMembersRes.rows.map((row: any) => [row.user_id, new Date(row.joined_at).toISOString()])
    );
    const assignedUserIds = finalAssignments.rows.map((row: any) => row.user_id);
    const trustEdgesRes = await client.query(
      `SELECT user_id_a, user_id_b, current_weight AS effective_weight
       FROM social_graph.trust_edges_live
       WHERE community_id = $1
         AND user_id_a = ANY($2::uuid[])
         AND user_id_b = ANY($2::uuid[])`,
      [communityId, assignedUserIds]
    );
    const selectionContext: SplitAdminSelectionContext = {
      executingAdminId: adminId,
      parentAdmins,
      joinedAtByUser,
      trustEdges: trustEdgesRes.rows,
    };
    const q = (sql: string, values?: unknown[]) => client.query(sql, values);
    const decay = await readDecaySettings(communityId, q);

    // 6b. Finalize each child: promote one child-local admin, recompute current_members, and CARRY the
    //     members' existing relationships forward. executeSplit previously moved members but left their
    //     trust edges + karma under the (now 'split') parent community_id, so each child started at 0 —
    //     defeating the whole point of clustering on strong bonds. We now copy, per child:
    //       • within-group trust edges at FULL strength (the relationship is intact; the split just
    //         relabels the container). Cross-group trust still flows via the split_origin link (0.40).
    //       • karma records, so reputation doesn't reset on a split.
    for (const [childId, group] of [[childAId, groupA], [childBId, groupB]] as const) {
      const childAdminId = selectChildAdmin(group, selectionContext);
      await client.query('UPDATE communities.communities SET creator_id = $2 WHERE id = $1', [childId, childAdminId]);
      if (decay.hasConfig) await writeDecaySettings(childId, decay, q);
      await client.query(
        `INSERT INTO communities.members (community_id, user_id, role, status)
         VALUES ($1, $2, 'admin', 'active')
         ON CONFLICT (community_id, user_id)
         DO UPDATE SET role = 'admin', status = 'active'`,
        [childId, childAdminId]
      );
      await client.query(
        `UPDATE communities.communities c
         SET current_members = (
           SELECT count(*) FROM communities.members m
           WHERE m.community_id = c.id AND m.status = 'active'
         )
         WHERE c.id = $1`,
        [childId]
      );

      if (group.length > 0) {
        // Within-group trust edges → child, full weight (both endpoints stayed together).
        await client.query(
          `INSERT INTO social_graph.trust_edges
             (user_id_a, user_id_b, community_id, match_completed_count, endorsement_count,
              karma_given_count, event_count, raw_weight, carried_weight, stability, last_interaction_at)
           SELECT user_id_a, user_id_b, $1, match_completed_count, endorsement_count,
                  karma_given_count, event_count, raw_weight, carried_weight, stability, last_interaction_at
           FROM social_graph.trust_edges
           WHERE community_id = $2 AND user_id_a = ANY($3::uuid[]) AND user_id_b = ANY($3::uuid[])
           ON CONFLICT (user_id_a, user_id_b, community_id) DO NOTHING`,
          [childId, communityId, group]
        );
        // Karma records → child, so members don't restart at 0.
        await client.query(
          // ON CONFLICT DO NOTHING: a re-executed split can re-copy an identity the child already
          // holds, which uq_karma_match_projection rejects. Without this guard the retry aborts.
          `INSERT INTO reputation.karma_records (user_id, community_id, points, reason, related_entity_id, created_at)
           SELECT user_id, $1, points, reason, related_entity_id, created_at
           FROM reputation.karma_records
           WHERE community_id = $2 AND user_id = ANY($3::uuid[])
           ON CONFLICT DO NOTHING`,
          [childId, communityId, group]
        );
      }
    }

    // 7. Create split_origin community link between siblings
    await client.query(
      `INSERT INTO communities.community_links
         (community_a_id, community_b_id, link_type, trust_carry_factor, created_by_admin_a, created_by_admin_b, status)
       VALUES ($1, $2, 'split_origin', 0.40, $3, $3, 'active')`,
      [childAId, childBId, adminId]
    );

    // 8. Mark proposal as executed
    await client.query(
      `UPDATE communities.split_proposals
       SET status = 'executed', executed_at = NOW(), child_community_a_id = $1, child_community_b_id = $2
       WHERE id = $3`,
      [childAId, childBId, splitId]
    );

    // 9. Mark parent as split (not deleted — history stays)
    await client.query(
      `UPDATE communities.communities SET status = 'split' WHERE id = $1`,
      [communityId]
    );

    await client.query('COMMIT');
    return { childAId, childBId };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
