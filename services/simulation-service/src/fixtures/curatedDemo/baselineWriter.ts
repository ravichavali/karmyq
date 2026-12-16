/**
 * Sprint 117 — Curated Demo Fixtures: transactional baseline writer.
 *
 * Runs inside one `pg.PoolClient` transaction owned by the reset coordinator. It first clears
 * the classified reset/reseed tables, then writes the compiled baseline in dependency order via
 * parameterized queries only. It never disables constraints, never reads a secret (the credential
 * hash is passed in), and never touches Bull subscribers or another service's runtime code.
 *
 * Reset uses DELETE (not TRUNCATE CASCADE) so `ON DELETE SET NULL` audit columns on preserved
 * catalogs (e.g. `requests.ui_schemas.created_by`) keep their seed rows while user-owned data
 * cascades away. Deletion order is discovered by a savepoint fixpoint rather than hand-ranked, so
 * any future FK edge is handled without editing an ordering list.
 *
 * NOTE: source-entity inserts and the global reseed live here; the completed-exchange projection
 * inserts are added in Task 6, and remaining per-community config/lifecycle tables plus the
 * DB-backed assertions are completed in Task 10 against the migrated PostgreSQL database.
 */

import type { PoolClient } from 'pg';
import {
  projectCompletedExchanges,
  DEFAULT_KARMA_POOL,
  type CommunityProjectionConfig,
  type CompletedExchangeEvent,
} from '@karmyq/shared';
import { exchangeMatchId } from './compiler';
import type { ClassifiedTableSet } from './tablePolicy';
import type { CompiledDemoBaseline, RequestLifecycle } from './types';

/**
 * Map the rich fixture lifecycle to the DB-allowed `requests.help_requests.status` set
 * (`chk_help_requests_status`: open | dibs_pending | matched | completed | cancelled). Lifecycle
 * nuance not representable in `status` is carried by other columns — expiry by the `expired`
 * boolean, forgetting by the `[forgotten]` redaction — so those lanes map to a valid status while
 * keeping their real behaviour. Exhaustive over RequestLifecycle so a new value is a compile error.
 */
export const DB_REQUEST_STATUS: Record<RequestLifecycle, string> = {
  open: 'open',
  proposed: 'matched',
  matched: 'matched',
  completed: 'completed',
  rejected: 'cancelled',
  declined: 'cancelled',
  cancelled: 'cancelled',
  expired: 'open', // expiry is carried by the `expired` boolean column
  forgotten: 'cancelled',
};

export function toDbRequestStatus(lifecycle: RequestLifecycle): string {
  return DB_REQUEST_STATUS[lifecycle];
}

// Platform defaults (config_templates seed + trust_decay_config default). The demo baseline uses
// the same values the live platform seeds, so projected trust/karma are truthful, not tuned.
const DEFAULT_MATCH_COMPLETED_WEIGHT = 10.0;
const DEFAULT_KARMA_SPLIT_HELPER = 60;
const DEFAULT_KARMA_SPLIT_REQUESTER = 40;
const DEFAULT_STABILITY_GROWTH_RATE = 0.2;

const IDENT = /^[a-z_]+\.[a-z_]+$/;

function assertIdent(table: string): string {
  if (!IDENT.test(table)) throw new Error(`Refusing reset: unsafe table identifier ${table}`);
  return table;
}

/**
 * Clear every reset/reseed table with a savepoint fixpoint: attempt each DELETE, roll back the
 * ones an FK still blocks, and repeat until the set stops shrinking. This discovers a valid
 * child→parent order without a hand-ranked list and without relying on cascades — many FKs into
 * `auth.users` (e.g. `requests.help_requests.requester_id`) are the default `NO ACTION`, so a
 * naive `DELETE FROM auth.users` first would be FK-blocked and abort the whole transaction.
 * `ON DELETE SET NULL` audit columns on preserved catalogs keep their rows (only nulled) because
 * those catalog tables are never in the managed set.
 */
export async function resetData(client: PoolClient, tables: ClassifiedTableSet): Promise<void> {
  const managed = [...tables.reset, ...tables.reseed].map(assertIdent);

  let remaining = [...managed];
  let previousCount = remaining.length + 1;
  while (remaining.length > 0 && remaining.length < previousCount) {
    previousCount = remaining.length;
    const stillBlocked: string[] = [];
    for (const table of remaining) {
      await client.query('SAVEPOINT reset_sp');
      try {
        await client.query(`DELETE FROM ${table}`);
        await client.query('RELEASE SAVEPOINT reset_sp');
      } catch (err) {
        await client.query('ROLLBACK TO SAVEPOINT reset_sp');
        if (isForeignKeyViolation(err)) {
          stillBlocked.push(table);
        } else {
          throw err;
        }
      }
    }
    remaining = stillBlocked;
  }
  if (remaining.length > 0) {
    throw new Error(`Refusing reset: could not clear tables (FK cycle?): ${remaining.join(', ')}`);
  }
}

function isForeignKeyViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23503';
}

/** Write the compiled baseline. Reset first, then source rows in FK-dependency order. */
export async function writeBaseline(
  client: PoolClient,
  baseline: CompiledDemoBaseline,
  tables: ClassifiedTableSet,
  credentialHash: string,
): Promise<void> {
  await resetData(client, tables);

  const nameByUserId = new Map(baseline.people.map(p => [p.id, p.name]));

  // 1. Users
  for (const person of baseline.people) {
    await client.query(
      `INSERT INTO auth.users (id, email, name, password_hash, bio, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $6)`,
      [person.id, person.email, person.name, credentialHash, person.bio, baseline.anchor],
    );
  }

  // 2. Communities
  for (const community of baseline.communities) {
    await client.query(
      `INSERT INTO communities.communities
         (id, name, description, category, community_type, creator_id, status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'active', $7, $7)`,
      [community.id, community.name, community.name, community.category, community.communityType, community.creatorId, baseline.anchor],
    );
    // Reseed per-community settings (TTLs/half-life) using platform defaults.
    await client.query(
      `INSERT INTO communities.settings (community_id, created_at, updated_at) VALUES ($1, $2, $2)`,
      [community.id, baseline.anchor],
    );
  }

  // 3. Memberships
  for (const membership of baseline.memberships) {
    await client.query(
      `INSERT INTO communities.members (id, community_id, user_id, role, status, joined_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [membership.id, membership.communityId, membership.userId, membership.role, membership.status, membership.joinedAt],
    );
  }

  // 4. Activities (community events)
  for (const activity of baseline.activities) {
    await client.query(
      `INSERT INTO communities.activities
         (id, community_id, created_by, title, description, activity_type, scheduled_at, status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'social', $6, 'open', $7, $7)`,
      [activity.id, activity.communityId, activity.organizerId, activity.title, activity.description, activity.scheduledAt, activity.createdAt],
    );
  }

  // 5. Help requests + community junctions + matches
  for (const request of baseline.requests) {
    await client.query(
      `INSERT INTO requests.help_requests
         (id, requester_id, title, description, category, status, expired, expires_at,
          request_type, visibility_scope, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::request_type_enum, $10::visibility_scope_enum, $11, $11)`,
      [
        request.id, request.requesterId, request.title, request.description, request.category,
        toDbRequestStatus(request.status), request.expired, request.expiresAt, request.requestType, request.visibility,
        request.createdAt,
      ],
    );
    for (const communityId of request.communityIds) {
      await client.query(
        `INSERT INTO requests.request_communities (request_id, community_id, created_at)
         VALUES ($1, $2, $3)`,
        [request.id, communityId, request.createdAt],
      );
    }
    if (request.match) {
      await client.query(
        `INSERT INTO requests.matches (id, request_id, responder_id, status, completed_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $6)`,
        [request.match.id, request.match.requestId, request.match.responderId, request.match.status, request.match.completedAt, request.match.createdAt],
      );
    }
  }

  // 6. Provider profiles
  for (const provider of baseline.providers) {
    await client.query(
      `INSERT INTO requests.provider_profiles (id, user_id, service_type, display_name, bio, is_active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, TRUE, $6, $6)`,
      [provider.id, provider.userId, provider.serviceType, nameByUserId.get(provider.userId) ?? 'Provider', provider.description, baseline.anchor],
    );
  }

  // 7. Governance proposals
  for (const proposal of baseline.governance) {
    await client.query(
      `INSERT INTO governance.proposals (id, community_id, proposed_by, type, title, description, status, proposed_at)
       VALUES ($1, $2, $3, 'norm', $4, $5, $6, $7)`,
      [proposal.id, proposal.communityId, proposal.proposerId, proposal.title, proposal.description, proposal.status, proposal.createdAt],
    );
  }

  // 7b. Skills layer (Sprint 133 PR D). Tags and the opt-out follow users; endorsements follow the
  // exchange matches (step 5) and the tags; items, shares and offers follow communities + memberships.
  for (const skill of baseline.skills) {
    await client.query(
      `INSERT INTO auth.user_tags (id, user_id, tag_type, tag_value, skill_slug, created_at)
       VALUES ($1, $2, 'skill', $3, $4, $5)`,
      [skill.id, skill.userId, skill.tagValue, skill.skillSlug, skill.createdAt],
    );
  }
  // Only the opted-out person gets a row; everyone else keeps the column default (share = true).
  for (const setting of baseline.skillSettings) {
    await client.query(
      `INSERT INTO auth.user_privacy_settings (user_id, share_skills_with_communities, created_at, updated_at)
       VALUES ($1, $2, $3, $3)`,
      [setting.userId, setting.shareSkillsWithCommunities, baseline.anchor],
    );
  }
  for (const e of baseline.endorsements) {
    await client.query(
      `INSERT INTO auth.skill_endorsements
         (id, endorser_id, endorsee_id, user_tag_id, match_id, created_at, updated_at, withdrawn_at, revision)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [e.id, e.endorserId, e.endorseeId, e.userTagId, e.matchId, e.createdAt, e.updatedAt, e.withdrawnAt, e.revision],
    );
  }
  for (const item of baseline.items) {
    await client.query(
      `INSERT INTO inventory.items
         (id, owner_user_id, owner_community_id, name, description, category, condition, status, created_by, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10)`,
      [item.id, item.ownerUserId, item.ownerCommunityId, item.name, item.description, item.category, item.condition, item.status, item.createdBy, item.createdAt],
    );
  }
  for (const share of baseline.itemShares) {
    await client.query(
      `INSERT INTO inventory.item_shares (item_id, community_id, shared_at) VALUES ($1, $2, $3)`,
      [share.itemId, share.communityId, share.sharedAt],
    );
  }
  // is_public / offerer_visibility_consent are left at their column defaults on purpose.
  for (const offer of baseline.offers) {
    await client.query(
      `INSERT INTO requests.help_offers
         (id, community_id, offerer_id, title, description, category, status, expired, expires_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [offer.id, offer.communityId, offer.offererId, offer.title, offer.description, offer.category, offer.status, offer.expired, offer.expiresAt, offer.createdAt, offer.updatedAt],
    );
  }

  // 8. Global reseed: default interaction weights and trust-decay config (community-agnostic).
  await client.query(
    `INSERT INTO social_graph.interaction_weights (community_id, interaction_type, weight) VALUES
       (NULL, 'match_completed', 10.0),
       (NULL, 'endorsement', 5.0),
       (NULL, 'karma_given', 3.0),
       (NULL, 'event', 2.0)
     ON CONFLICT DO NOTHING`,
  );
  await client.query(
    `INSERT INTO social_graph.trust_decay_config (community_id, base_half_life_days, stability_growth_rate, disappearance_threshold)
     VALUES (NULL, 30.0, 0.20, 0.5)
     ON CONFLICT DO NOTHING`,
  );

  // 9. Completed-exchange projection inserts (connections, trust edges, karma) — added in Task 6.
  await insertProjections(client, baseline);

  // 10. Derived endorsement counts + the weights that include them (Critical Note 3).
  await applyEndorsementCounts(client, baseline);
}

type InteractionWeightRow = { community_id: string | null; interaction_type: string; weight: number | string };

/**
 * Read the four interaction weights for a community inside the reset transaction, resolved like
 * `getInteractionWeightsForCommunity` (social-graph trustEdgeDb.ts): per type the community row
 * beats the global (NULL) row, and an absent type defaults to 1.0. Nothing is hard-coded here.
 */
async function readWeights(client: PoolClient, communityId: string) {
  const result = await client.query<InteractionWeightRow>(
    `SELECT community_id, interaction_type, weight FROM social_graph.interaction_weights
     WHERE community_id = $1 OR community_id IS NULL`,
    [communityId],
  );
  const weights = { match_completed: 1.0, endorsement: 1.0, karma_given: 1.0, event: 1.0 };
  const fromCommunity = new Set<string>();
  for (const row of result.rows) {
    const type = row.interaction_type as keyof typeof weights;
    if (!(type in weights)) continue;
    if (row.community_id === null && fromCommunity.has(type)) continue;
    weights[type] = Number(row.weight);
    if (row.community_id !== null) fromCommunity.add(type);
  }
  return weights;
}

/**
 * Set `endorsement_count` and `raw_weight` on the projected edges, once per derived pair with
 * n > 0, in ONE statement per edge so the weight is computed from the row's stored columns.
 * Every endorsement sits on a seeded exchange, so its edge must exist: anything other than
 * exactly one updated row is a fixture/projection bug and aborts the reset. `stability` and
 * `last_interaction_at` stay as the projection set them.
 */
export async function applyEndorsementCounts(client: PoolClient, baseline: CompiledDemoBaseline): Promise<void> {
  const weightsByCommunity = new Map<string, Awaited<ReturnType<typeof readWeights>>>();
  for (const entry of baseline.endorsementCounts) {
    if (entry.count <= 0) continue;
    let w = weightsByCommunity.get(entry.communityId);
    if (!w) {
      w = await readWeights(client, entry.communityId);
      weightsByCommunity.set(entry.communityId, w);
    }
    const result = await client.query(
      `UPDATE social_graph.trust_edges SET
         endorsement_count = $1::int,
         raw_weight = carried_weight + match_completed_count * $2::float8 + $1::int * $3::float8 + karma_given_count * $4::float8 + event_count * $5::float8
       WHERE user_id_a = $6 AND user_id_b = $7 AND community_id = $8`,
      [entry.count, w.match_completed, w.endorsement, w.karma_given, w.event, entry.userIdA, entry.userIdB, entry.communityId],
    );
    if (result.rowCount !== 1) {
      throw new Error(
        `Refusing reset: endorsement count for pair ${entry.userIdA}/${entry.userIdB} in ${entry.communityId} updated ${result.rowCount} trust edges, expected exactly 1`,
      );
    }
  }
}

/**
 * Insert the derived trust/karma projection using the fixture-only, equivalence-locked
 * `projectCompletedExchanges`. Events are grouped by community and each group is projected with
 * that community's config, so an exchange's karma stays in the community where the help happened
 * (demo exchanges are single-community and no pair spans communities). Connections are deduped by
 * the normalized-pair unique index. This never calls or mutates a live Bull subscriber.
 */
async function insertProjections(client: PoolClient, baseline: CompiledDemoBaseline): Promise<void> {
  const eventsByCommunity = new Map<string, CompletedExchangeEvent[]>();
  for (const exchange of baseline.projectionEvents) {
    const event: CompletedExchangeEvent = {
      key: exchange.key,
      requesterId: exchange.requesterId,
      helperId: exchange.helperId,
      communityId: exchange.communityId,
      completedAt: exchange.completedAt,
      requestType: 'generic',
    };
    const bucket = eventsByCommunity.get(exchange.communityId);
    if (bucket) bucket.push(event);
    else eventsByCommunity.set(exchange.communityId, [event]);
  }

  for (const [communityId, events] of eventsByCommunity) {
    const communityConfigs: CommunityProjectionConfig[] = [{
      community_id: communityId,
      matchCompletedWeight: DEFAULT_MATCH_COMPLETED_WEIGHT,
      karma_split_helper: DEFAULT_KARMA_SPLIT_HELPER,
      karma_split_requestor: DEFAULT_KARMA_SPLIT_REQUESTER,
    }];
    // Declare the exchange's actual reach explicitly. Events are grouped by their single request
    // community, so this is the same set the default would produce — stated rather than inferred,
    // so a future change to the grouping cannot silently widen who gets paid.
    const scopedEvents = events.map(event => ({
      ...event,
      eligibleCommunityIds: event.eligibleCommunityIds ?? [communityId],
    }));
    const projection = projectCompletedExchanges(scopedEvents, {
      stabilityGrowthRate: DEFAULT_STABILITY_GROWTH_RATE,
      basePool: DEFAULT_KARMA_POOL,
      communityConfigs,
    });

    for (const conn of projection.connections) {
      await client.query(
        `INSERT INTO social_graph.connections (user_a_id, user_b_id, type, first_connected_at, last_interaction_at)
         VALUES ($1, $2, 'exchange', $3, $4)
         ON CONFLICT DO NOTHING`,
        [conn.userAId, conn.userBId, conn.firstConnectedAt, conn.lastInteractionAt],
      );
    }

    for (const edge of projection.trustEdges) {
      await client.query(
        `INSERT INTO social_graph.trust_edges
           (user_id_a, user_id_b, community_id, match_completed_count, raw_weight, stability, last_interaction_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $7)
         ON CONFLICT (user_id_a, user_id_b, community_id) DO UPDATE SET
           match_completed_count = EXCLUDED.match_completed_count,
           raw_weight = social_graph.trust_edges.carried_weight + EXCLUDED.raw_weight,
           stability = EXCLUDED.stability,
           last_interaction_at = EXCLUDED.last_interaction_at`,
        [edge.userIdA, edge.userIdB, edge.communityId, edge.matchCompletedCount, edge.rawWeight, edge.stability, edge.lastInteractionAt, edge.firstInteractionAt],
      );
    }

    for (const record of projection.karmaRecords) {
      // The projection carries the exchange's semantic key in relatedEntityId; map it back to the
      // completed match's UUID so the value is valid for the UUID column.
      await client.query(
        // ON CONFLICT DO NOTHING: uq_karma_match_projection (Sprint 126) is now the authoritative
        // identity for these rows, and a reset re-seeding the same exchange must be a no-op.
        `INSERT INTO reputation.karma_records (user_id, community_id, points, reason, related_entity_id, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT DO NOTHING`,
        [record.userId, record.communityId, record.points, record.reason, exchangeMatchId(record.relatedEntityId), record.createdAt],
      );
    }
  }
}
