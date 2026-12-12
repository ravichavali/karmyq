/**
 * Sprint 153 — Member data disclosure (ADR-111, rule R4).
 *
 * Every response that carries people-level community data projects each person row through the
 * allowlist for the caller's audience. A field no list names is dropped, never sent, so a column
 * added to a query stays hidden until someone allows it here.
 *
 * Audiences:
 * - `non_member`: signed in (or not), but not an active member of the community the row belongs to.
 *   Also the answer for any missing or unknown role (fail closed).
 * - `member`: an active member, read live from `communities.members`. For rows that are shown only
 *   inside a context (a connection path, a trust card), `member` means "the caller has that context".
 * - `moderator`, `admin`: the caller's live role in that community. Each inherits the narrower list.
 * - `self`: the row is about the caller. Combined with the caller's role audience.
 *
 * The route decides which audiences apply (it reads the live role); this module only decides which
 * fields each audience may see. Several audiences combine as the union of their lists.
 */

export const PERSON_AUDIENCES = ['non_member', 'member', 'moderator', 'admin', 'self'] as const;
export type PersonAudience = (typeof PERSON_AUDIENCES)[number];

interface AllowlistSpec {
  non_member: readonly string[];
  member: readonly string[];
  moderator?: readonly string[];
  admin?: readonly string[];
  self?: readonly string[];
}

/** The community's own fields: readable by any signed-in user (R1). */
const COMMUNITY_FIELDS = [
  'id', 'name', 'description', 'location', 'category', 'max_members', 'current_members',
  'access_type', 'status', 'created_at', 'updated_at', 'community_type', 'tags',
  'default_request_scope', 'latitude', 'longitude', 'federation_mode', 'accepts_federated_members',
  'governance_settings', 'inner_circle_count', 'active_community_count', 'extended_network_count',
  'distance_km', 'size_alert', 'active_split_proposal', 'active_fusion_proposal',
  // A member's own listing (`GET /communities/my/communities`) adds the caller's role and join date.
  'role', 'joined_at',
] as const;

const SPECS = {
  /** `communities.members` row as the member list and community detail return it (R1, R2). */
  member: {
    non_member: [],
    member: ['id', 'user_id', 'role', 'status', 'joined_at', 'user_name', 'layer'],
    // Moderators approve joins, so they read the applicant's message (BUG-062); never the inviter (R2).
    moderator: ['join_request_message'],
    admin: ['user_email', 'invited_by', 'invited_by_name', 'join_request_message'],
    self: ['user_email', 'invited_by', 'invited_by_name', 'join_request_message'],
  },
  /** Community detail and list row: community fields open, creator fields members-only (R1). */
  community: {
    non_member: COMMUNITY_FIELDS,
    member: ['creator_id', 'creator_name', 'members'],
  },
  /** A norm: its text is open (D3); who proposed it is members-only (R1). */
  norm: {
    non_member: ['id', 'community_id', 'description', 'rationale', 'status', 'created_at', 'updated_at', 'approval_count', 'approvals'],
    member: ['created_by', 'creator_name'],
  },
  /** One approval of a norm: only members see who approved. */
  norm_approval: {
    non_member: [],
    member: ['id', 'approved_by', 'approver_name', 'approved_at'],
  },
  /** A link between two communities: partner admins' ids only to admins of either party (D7). */
  community_link: {
    non_member: [
      'id', 'community_a_id', 'community_b_id', 'link_type', 'trust_carry_factor', 'show_in_sister_feeds',
      'status', 'created_at', 'updated_at', 'community_a_name', 'community_b_name', 'partner_community_id',
      'partner_community_name',
    ],
    member: [],
    admin: ['created_by_admin_a', 'created_by_admin_b'],
  },
  /** A fusion proposal between two communities: who proposed and accepted only to admins of either party (D7). */
  fusion_proposal: {
    non_member: [
      'id', 'community_a_id', 'community_b_id', 'merged_community_name', 'rationale', 'status', 'quorum_pct',
      'approval_pct', 'voting_ends_at', 'executed_at', 'merged_community_id', 'created_at',
    ],
    member: [],
    admin: ['proposed_by', 'accepted_by'],
  },
  /** Belonging-graph node (ADR-081/082): members of the community only. */
  trust_graph_node: {
    non_member: [],
    member: ['user_id', 'name', 'is_current_user', 'degrees_of_separation'],
  },
  /** Belonging-graph link (ADR-082): structure and a qualitative state only. */
  trust_graph_link: {
    non_member: [],
    member: ['source', 'target', 'relationship_state', 'formed_recently', 'type'],
  },
  /** A peer in the caller's own relationship memory. */
  relationship_memory_peer: {
    non_member: [],
    member: ['peerId', 'peerName', 'decayTier', 'lastInteractionAt', 'matchCompletedCount'],
  },
  /** A node on a connection path shown in context (R3). */
  trust_path_node: {
    non_member: [],
    member: ['id', 'name', 'exchanged_at', 'invited_at'],
  },
  /** A connection path shown in context (R3). Without a context the route sends the no-path shape (P3). */
  trust_path: {
    non_member: [],
    member: ['degrees_of_separation', 'path', 'connection_type', 'community_name', 'scope'],
  },
  /** A trust card shown in context (R3). Without a context the route sends the no-path shape. */
  trust_card: {
    non_member: [],
    member: ['targetUser', 'trustPath', 'invitationPath', 'degrees', 'path_type', 'community_name', 'scope'],
  },
  /** A person in a relationship-context topology (Sprint 116); communities filtered by the route. */
  relationship_context_node: {
    non_member: [],
    member: ['id', 'name', 'communities'],
  },
  /** The invitation preview a valid code holder sees (P5): the inviter's name and the community's fields. */
  invitation_preview: {
    non_member: [],
    member: ['inviter_name', 'community_id', 'community_name', 'community_description', 'member_count'],
  },
  /** An invitation the caller sent (P5: the inviter sees whom they invited). */
  invitation_sent: {
    non_member: [],
    member: [],
    self: ['id', 'invitation_code', 'invited_at', 'accepted_at', 'invitee'],
  },
  /** The invitation the caller received (P5: the invitee sees who invited them). */
  invitation_received: {
    non_member: [],
    member: [],
    self: ['id', 'invitation_code', 'invited_at', 'accepted_at', 'inviter'],
  },
  /** A participant in a conversation the caller takes part in (messaging; D7). */
  conversation_participant: {
    non_member: [],
    member: ['id', 'name'],
    self: ['email'],
  },
  /**
   * A request the viewer may read by requestReadableSql (the feed's card). P6: it carries its requester's name and
   * the names of the communities it was posted to, because the requester chose that audience.
   */
  request_card: {
    non_member: [],
    member: [
      'request_id', 'title', 'description', 'author_id', 'author_name', 'requester_id', 'requester_name',
      'community_id', 'community_name', 'urgency', 'status', 'request_type', 'category', 'created_at',
      'offers_count', 'social_proximity',
    ],
  },
  /**
   * The dibs suggestion shown to a request's requester. No trust or ranking score, and trustPath is always null (P4).
   */
  dibs_candidate: {
    non_member: [],
    member: [
      'providerId', 'providerUserId', 'displayName', 'priorInteractions', 'similarPriorInteractions',
      'trustGraphConnection', 'isAvailable', 'kind', 'trustPath', 'reason', 'relationshipContext',
    ],
  },
} as const satisfies Record<string, AllowlistSpec>;

export type PersonRowType = keyof typeof SPECS;
export const PERSON_ROW_TYPES = Object.keys(SPECS) as PersonRowType[];

function resolve(spec: AllowlistSpec): Record<PersonAudience, readonly string[]> {
  const nonMember = spec.non_member;
  const member = [...nonMember, ...spec.member];
  const moderator = [...member, ...(spec.moderator ?? [])];
  const admin = [...moderator, ...(spec.admin ?? [])];
  const self = [...member, ...(spec.self ?? [])];
  const unique = (keys: readonly string[]) => Array.from(new Set(keys));
  return {
    non_member: unique(nonMember),
    member: unique(member),
    moderator: unique(moderator),
    admin: unique(admin),
    self: unique(self),
  };
}

/** Resolved allowlists: each audience's full list, wider roles including the narrower ones. */
export const PERSON_FIELD_ALLOWLISTS: Readonly<Record<PersonRowType, Readonly<Record<PersonAudience, readonly string[]>>>> =
  Object.freeze(
    Object.fromEntries(
      PERSON_ROW_TYPES.map((type) => [type, Object.freeze(resolve(SPECS[type]))]),
    ) as Record<PersonRowType, Record<PersonAudience, readonly string[]>>,
  );

const isAudience = (value: unknown): value is PersonAudience =>
  typeof value === 'string' && (PERSON_AUDIENCES as readonly string[]).includes(value);

/** Unions already computed, by row type and audience list (a few dozen at most: the specs are fixed). */
const unionCache = new Map<string, readonly string[]>();

/** The union of the fields the given audiences may see. No valid audience means `non_member`. */
export function allowedPersonFields(type: PersonRowType, audiences: readonly PersonAudience[]): readonly string[] {
  const lists = Object.prototype.hasOwnProperty.call(PERSON_FIELD_ALLOWLISTS, type)
    ? PERSON_FIELD_ALLOWLISTS[type]
    : undefined;
  if (!lists) return [];
  const valid = audiences.filter(isAudience);
  const chosen = valid.length > 0 ? valid : (['non_member'] as const);
  const key = `${type}|${chosen.join(',')}`;
  let union = unionCache.get(key);
  if (!union) {
    union = Object.freeze(Array.from(new Set(chosen.flatMap((audience) => lists[audience]))));
    unionCache.set(key, union);
  }
  return union;
}

/** Copy only the allowlisted keys of `row`. An unknown row type yields `{}` (fail closed). */
export function projectPersonRow<T extends Record<string, unknown>>(
  type: PersonRowType,
  audiences: readonly PersonAudience[],
  row: T,
): Partial<T> {
  const out: Partial<T> = {};
  if (!row || typeof row !== 'object') return out;
  for (const key of allowedPersonFields(type, audiences)) {
    if (Object.prototype.hasOwnProperty.call(row, key)) {
      (out as Record<string, unknown>)[key] = row[key];
    }
  }
  return out;
}

/** Project each row with the audiences `audiencesOf(row)` returns for it. */
export function projectPersonRows<T extends Record<string, unknown>>(
  type: PersonRowType,
  rows: readonly T[],
  audiencesOf: (row: T) => readonly PersonAudience[],
): Partial<T>[] {
  return rows.map((row) => projectPersonRow(type, audiencesOf(row), row));
}

/** The caller's live role in a community → audiences. Any other value is `non_member`. */
export function audiencesFor(liveRole: string | null | undefined, isSelf: boolean): PersonAudience[] {
  const role: PersonAudience =
    liveRole === 'admin' || liveRole === 'moderator' || liveRole === 'member' ? liveRole : 'non_member';
  return isSelf ? [role, 'self'] : [role];
}
