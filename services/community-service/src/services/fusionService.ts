import { Pool } from 'pg';
import { readDecaySettings, writeDecaySettings } from './decaySettings';

const TRUST_CARRY_FACTOR = 0.70;

/**
 * Karma carry into a merged community, split by whether a row has a projection identity.
 *
 * Production splits one karma pool for a single match across up to three shared communities
 * (reputation karmaService), so the SAME user can hold `(user, A, 'Provided help', match)` and
 * `(user, B, 'Provided help', match)`. Fusing A and B collapses those onto ONE identity, which
 * `uq_karma_match_projection` (Sprint 126) enforces. A bare `ON CONFLICT DO NOTHING` would keep
 * whichever row the executor happened to reach first and silently discard the other's points —
 * nondeterministic karma loss in exactly the overlap case fusion exists to serve. Summing preserves
 * the member's total, and the earliest timestamp keeps the history honest.
 *
 * Rows with a NULL related_entity_id carry no projection identity and are not constrained by the
 * index, so they are copied row-for-row. Aggregating them would collapse genuinely distinct manual
 * adjustments that share a reason.
 */
export const KARMA_CARRY_IDENTITY_SQL = `INSERT INTO reputation.karma_records (user_id, community_id, points, reason, related_entity_id, created_at)
       SELECT user_id, $1, SUM(points)::int, reason, related_entity_id, MIN(created_at)
       FROM reputation.karma_records
       WHERE community_id = ANY($2) AND related_entity_id IS NOT NULL
       GROUP BY user_id, reason, related_entity_id
       ON CONFLICT DO NOTHING`;

export const KARMA_CARRY_UNIDENTIFIED_SQL = `INSERT INTO reputation.karma_records (user_id, community_id, points, reason, related_entity_id, created_at)
       SELECT user_id, $1, points, reason, related_entity_id, created_at
       FROM reputation.karma_records
       WHERE community_id = ANY($2) AND related_entity_id IS NULL`;

export async function executeFusion(proposalId: string, adminId: string, pool: Pool) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Lock and validate proposal
    const proposalRes = await client.query(
      `SELECT * FROM communities.fusion_proposals WHERE id = $1 FOR UPDATE`,
      [proposalId]
    );
    const proposal = proposalRes.rows[0];
    if (!proposal) throw new Error('Proposal not found');
    if (proposal.status !== 'approved') throw new Error('Proposal must be in approved status');

    const { community_a_id: aId, community_b_id: bId } = proposal;

    // 2. Lock both communities, in id order, so a founder's save or a join that crosses this merge is wholly before it or
    //    after it (Sprint 163). Then get community A attributes for merged community, its join rule and cap included: one
    //    that starts over its cap keeps everyone and admits nobody until there is room.
    await client.query(
      `SELECT id FROM communities.communities WHERE id = ANY($1) ORDER BY id FOR NO KEY UPDATE`,
      [[aId, bId]]
    );
    // The route's check came before the locks: the caller must still be an admin of either community.
    const adminCheck = await client.query(
      `SELECT id FROM communities.members WHERE community_id = ANY($1) AND user_id = $2 AND role = 'admin' AND status = 'active'`,
      [[aId, bId], adminId]
    );
    if (!adminCheck.rows.length) throw new Error('Admin of either community required');
    const parentRes = await client.query(
      `SELECT description, location, category, community_type, access_type, max_members FROM communities.communities WHERE id = $1`,
      [aId]
    );
    const parent = parentRes.rows[0];

    // 3. Create merged community
    const mergedRes = await client.query(
      `INSERT INTO communities.communities
         (name, description, location, category, community_type, access_type, max_members, creator_id, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active') RETURNING id`,
      [proposal.merged_community_name, parent.description, parent.location, parent.category,
       parent.community_type, parent.access_type, parent.max_members, adminId]
    );
    const mergedId = mergedRes.rows[0].id;
    const q = (sql: string, values?: unknown[]) => client.query(sql, values);
    const firstDecay = await readDecaySettings(aId, q);
    const secondDecay = await readDecaySettings(bId, q);
    if (firstDecay.hasConfig || secondDecay.hasConfig) {
      const firstKarma = firstDecay.karma_decay_half_life_days;
      const secondKarma = secondDecay.karma_decay_half_life_days;
      await writeDecaySettings(mergedId, {
        karma_decay_half_life_days: firstKarma === 0 || secondKarma === 0 ? 0 : Math.max(firstKarma, secondKarma),
        trust_decay_half_life_days: Math.max(firstDecay.trust_decay_half_life_days, secondDecay.trust_decay_half_life_days),
      }, q);
    }

    // 4. Collect all active members from both communities
    const membersRes = await client.query(
      `SELECT DISTINCT user_id FROM communities.members
       WHERE community_id = ANY($1) AND status = 'active'`,
      [[aId, bId]]
    );
    const memberIds: string[] = membersRes.rows.map((r: any) => r.user_id);

    // 5. Add all members to merged community
    for (const uid of memberIds) {
      await client.query(
        `INSERT INTO communities.members (community_id, user_id, role, status)
         VALUES ($1, $2, 'member', 'active')
         ON CONFLICT (community_id, user_id) DO NOTHING`,
        [mergedId, uid]
      );
    }

    // 5b. Ensure the executing admin administers the merged community, and set the denormalized
    //     current_members to match the actual active membership. Without the recompute the merged
    //     community is created with current_members at the table default (0) — so the header shows
    //     "0 members" while the member list shows everyone (mirror of executeSplit, fissionService).
    await client.query(
      `INSERT INTO communities.members (community_id, user_id, role, status)
       VALUES ($1, $2, 'admin', 'active')
       ON CONFLICT (community_id, user_id)
       DO UPDATE SET role = 'admin', status = 'active'`,
      [mergedId, adminId]
    );
    await client.query(
      `UPDATE communities.communities c
       SET current_members = (
         SELECT count(*) FROM communities.members m
         WHERE m.community_id = c.id AND m.status = 'active'
       )
       WHERE c.id = $1`,
      [mergedId]
    );

    // 6. Carry present strength once per pair and start its fade clock at the merge.
    const edgesRes = await client.query(
      `SELECT user_id_a, user_id_b, current_weight, stability
       FROM social_graph.trust_edges_live
       WHERE community_id = ANY($1)`,
      [[aId, bId]]
    );
    const bonds = new Map<string, { a: string; b: string; strength: number; stability: number }>();
    for (const edge of edgesRes.rows) {
      const [a, b] = [edge.user_id_a, edge.user_id_b].sort();
      const key = `${a}:${b}`;
      const existing = bonds.get(key);
      bonds.set(key, {
        a, b,
        strength: (existing?.strength ?? 0) + Number(edge.current_weight),
        stability: Math.max(existing?.stability ?? 0, Number(edge.stability)),
      });
    }
    for (const bond of bonds.values()) {
      const carried = Math.round(bond.strength * TRUST_CARRY_FACTOR * 100) / 100;
      await client.query(
        `INSERT INTO social_graph.trust_edges
           (user_id_a, user_id_b, community_id, raw_weight, carried_weight, stability, last_interaction_at)
         VALUES ($1, $2, $3, $4, $4, $5, NOW())`,
        [bond.a, bond.b, mergedId, carried, bond.stability]
      );
    }

    // 7. Copy karma records from both communities (see the SQL constants above for why this is
    //    split in two and why the identity-bearing half sums rather than discards).
    await client.query(KARMA_CARRY_IDENTITY_SQL, [mergedId, [aId, bId]]);
    await client.query(KARMA_CARRY_UNIDENTIFIED_SQL, [mergedId, [aId, bId]]);

    // 8. Create fusion_origin community_links (merged↔A and merged↔B)
    await client.query(
      `INSERT INTO communities.community_links
         (community_a_id, community_b_id, link_type, trust_carry_factor, created_by_admin_a, created_by_admin_b, status)
       VALUES ($1, $2, 'fusion_origin', $3, $4, $4, 'active')`,
      [mergedId, aId, TRUST_CARRY_FACTOR, adminId]
    );
    await client.query(
      `INSERT INTO communities.community_links
         (community_a_id, community_b_id, link_type, trust_carry_factor, created_by_admin_a, created_by_admin_b, status)
       VALUES ($1, $2, 'fusion_origin', $3, $4, $4, 'active')`,
      [mergedId, bId, TRUST_CARRY_FACTOR, adminId]
    );

    // 9. Mark proposal executed
    await client.query(
      `UPDATE communities.fusion_proposals
       SET status = 'executed', executed_at = NOW(), merged_community_id = $1
       WHERE id = $2`,
      [mergedId, proposalId]
    );

    // 10. Archive both parent communities
    await client.query(
      `UPDATE communities.communities SET status = 'merged' WHERE id = ANY($1)`,
      [[aId, bId]]
    );

    await client.query('COMMIT');
    return { mergedId };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
