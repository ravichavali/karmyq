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
 *
 * A field that holds people of its own (an invitee, a path's nodes, a message's sender) names their row
 * type in `nested`. The projection then cuts each nested object, or each object in a nested array,
 * through that type's list too, so nothing inside a parent row is copied wholesale. Nested rows are
 * seen at the `member` audience when the parent is seen at any audience wider than `non_member`, and
 * at `non_member` otherwise; a nested field's value that is neither an object, an array nor null is dropped.
 */

export const PERSON_AUDIENCES = ['non_member', 'member', 'moderator', 'admin', 'self'] as const;
export type PersonAudience = (typeof PERSON_AUDIENCES)[number];

interface AllowlistSpec {
  non_member: readonly string[];
  member: readonly string[];
  moderator?: readonly string[];
  admin?: readonly string[];
  self?: readonly string[];
  /** Fields holding nested person rows, each with the row type its objects are projected through. */
  nested?: Readonly<Record<string, string>>;
}

/** The community's own fields: readable by any signed-in user (R1). */
const COMMUNITY_FIELDS = [
  'id', 'name', 'description', 'location', 'category', 'max_members', 'current_members',
  'access_type', 'status', 'created_at', 'updated_at', 'community_type', 'tags',
  'default_request_scope', 'latitude', 'longitude', 'federation_mode', 'accepts_federated_members',
  'governance_settings', 'inner_circle_count', 'active_community_count', 'extended_network_count',
  'distance_km', 'size_alert',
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
  /**
   * Community detail and list row: community fields open, creator fields members-only (R1). The detail's member
   * rows are not copied through this list: the route adds them afterwards, each projected as a `member` row.
   */
  community: {
    non_member: COMMUNITY_FIELDS,
    // A split or fusion, under way or closed on its date, is the members' business (Sprint 163).
    member: [
      'creator_id', 'creator_name',
      'active_split_proposal', 'active_fusion_proposal', 'recent_split_proposal', 'recent_fusion_proposal',
    ],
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
  /**
   * A fusion proposal between two communities: only live members of either party (Sprint 163), and who proposed and
   * accepted it only admins of either party (D7).
   */
  fusion_proposal: {
    non_member: [],
    member: [
      'id', 'community_a_id', 'community_b_id', 'merged_community_name', 'rationale', 'status', 'quorum_pct',
      'approval_pct', 'voting_ends_at', 'executed_at', 'merged_community_id', 'created_at',
    ],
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
    nested: { path: 'trust_path_node' },
  },
  /** A trust card shown in context (R3). Without a context the route sends the no-path shape. */
  trust_card: {
    non_member: [],
    member: ['targetUser', 'trustPath', 'invitationPath', 'degrees', 'path_type', 'community_name', 'scope'],
    nested: { targetUser: 'trust_path_node', trustPath: 'trust_path_node', invitationPath: 'trust_path_node' },
  },
  /** A person in a relationship-context topology (Sprint 116); communities filtered by the route. */
  relationship_context_node: {
    non_member: [],
    member: ['id', 'name', 'communities'],
    nested: { communities: 'community_ref' },
  },
  /** A community named inside a person row: id and name only. */
  community_ref: {
    non_member: [],
    member: ['id', 'name'],
  },
  /** A person named inside another row (an invitee, an inviter, a message's sender): id and name only. */
  person_ref: {
    non_member: [],
    member: ['id', 'name'],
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
    nested: { invitee: 'person_ref' },
  },
  /**
   * The caller's own inviter statistics (`/invitations/stats`): counts and their own tier, no person fields.
   * Listing them keeps the response fail-closed if the query ever selects more (ADR-082: no invitee
   * reputation aggregates).
   */
  inviter_stats: {
    non_member: [],
    member: [],
    self: [
      'total_invitations_sent', 'total_invitations_accepted', 'acceptance_rate', 'total_invitee_exchanges',
      'total_network_size', 'bridge_score', 'inviter_tier', 'tier_updated_at',
    ],
  },
  /** The invitation the caller received (P5: the invitee sees who invited them). */
  invitation_received: {
    non_member: [],
    member: [],
    self: ['id', 'invitation_code', 'invited_at', 'accepted_at', 'inviter'],
    nested: { inviter: 'person_ref' },
  },
  /**
   * A member's pending emergency radio enrollment request (Sprint 158): admins only, because approving it means wrapping
   * the community key to these public keys. Names are not included; the admin reads them from the member list.
   */
  emergency_enrollment_request: {
    non_member: [],
    member: [],
    admin: [
      'id', 'user_id', 'device_id', 'epoch', 'signing_public_key', 'encryption_public_key', 'consented_at',
      'member_consent_signature', 'state', 'created_at',
    ],
  },
  /**
   * The member view of a community's emergency radio mode (Sprint 158). It names no person: counts, the caller's own
   * readiness and public keys only. Listed so the route goes through a projection like every read under its root.
   */
  emergency_policy_view: {
    non_member: [],
    member: [
      'enabled', 'rotation_required', 'region_code', 'location_codes', 'epoch', 'credential_ttl_days', 'release_gate_open',
      'available', 'counts', 'me', 'admin_keys', 'signed_admin_key_bundle', 'release_key',
    ],
  },
  /**
   * A community's approved emergency gateways for the current key epoch (Sprint 158, Codex round 3): admins only, so the
   * admin who renews the keys can wrap the next key to every gateway. Public keys and link fingerprint; names no person.
   */
  emergency_gateway: {
    non_member: [],
    member: [],
    admin: ['id', 'gateway_device_id', 'epoch', 'signing_public_key', 'encryption_public_key', 'local_link_fingerprint', 'created_at'],
  },
  /** The caller's own emergency enrollment: their wrapped channel key, credential and the pinned admin keys. */
  emergency_own_enrollment: {
    non_member: [],
    member: [],
    self: [
      'device_id', 'epoch', 'encrypted_channel_key', 'signed_credential', 'credential_expires_at', 'signed_admin_key_bundle',
      'admin_keys', 'rotation_required',
    ],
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
      // The curated feeds' and open-asks cards (Sprint 85 / ADR-066 shape): no person fields among these.
      'updated_at', 'payload_type', 'payload', 'requirements', 'is_boosted', 'boosted_expires_at',
      'match_score', 'match_reason', 'trust_degree',
    ],
  },
  /**
   * A request row in the curated feed's original shape (`/requests/curated` with no `view`): a readable open
   * request with its requester's name (P6) and the caller's own match signals. The exact composite and its
   * reconstructing signals (feedScore, priorInteractionScore, recencyScore) are not listed (ADR-082).
   */
  curated_request: {
    non_member: [],
    member: [
      'id', 'requester_id', 'requester_name', 'title', 'description', 'category', 'urgency', 'status',
      'created_at', 'updated_at', 'request_type', 'payload', 'requirements', 'visibility_scope',
      'visibility_max_degrees', 'scheduled_for', 'is_boosted', 'boosted_expires_at', 'community_name',
      'community_ids', 'in_user_community', 'matchScore', 'matchReasons', 'trustDegrees', 'sourceTier',
      'trustCarryFactor',
    ],
  },
  /**
   * An open ask the caller offered on, or was suggested for, as a responder (the Home and Helping previews):
   * the caller is a party to the proposed match, so it carries the requester's name (P6).
   */
  responder_ask: {
    non_member: [],
    member: [
      'match_id', 'request_id', 'title', 'description', 'author_name', 'community_id', 'community_name',
      'urgency', 'request_type', 'payload_type', 'payload', 'requirements', 'status', 'offered_at',
    ],
  },
  /** A decision the caller owes on their own match, dib or provider offer: it names the other party. */
  feed_decision: {
    non_member: [],
    member: [
      'subject_id', 'subject_kind', 'request_id', 'title', 'description', 'payload', 'payload_type',
      'community_name', 'counterparty_name', 'counterparty_id', 'community_id', 'member_role', 'actions',
      'created_at',
    ],
  },
  /** A recent helper in a community's weekly pulse and feed activity: an active member, named for members (R1). */
  community_helper: {
    non_member: [],
    member: ['name', 'count'],
  },
  /** A first-time helper story's source row: an active member's first completed exchange, for members (R1). */
  community_story: {
    non_member: [],
    member: ['helper_name', 'title', 'community_name'],
  },
  /** A message in a conversation the caller is a party to (D7): its sender by id and name only. */
  conversation_message: {
    non_member: [],
    member: ['id', 'conversation_id', 'sender_id', 'content', 'status', 'created_at', 'sender'],
    nested: { sender: 'person_ref' },
  },
  /**
   * A conversation the caller is a party to (D7), with its last message cut by its own list. Participants project
   * here at `member` (id and name); the service then replaces them, each projected as a `conversation_participant`
   * with the caller's own row at `self`.
   */
  conversation: {
    non_member: [],
    // Codex PR round 2: the response names the parties too. Nested, they come out as id and name; the
    // service then adds the caller's own email (conversation_participant's self field).
    member: ['id', 'request_match_id', 'last_message_at', 'created_at', 'last_message', 'participants'],
    nested: { last_message: 'conversation_message', participants: 'conversation_participant' },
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
    nested: { trustPath: 'trust_path', relationshipContext: 'dibs_relationship_context' },
  },
  /** The requester's own history with a dibs candidate: counts and a date, no person fields (ADR-072). */
  dibs_relationship_context: {
    non_member: [],
    member: ['priorCompletedMatches', 'lastInteractionAt', 'similarCategory'],
  },
} as const satisfies Record<string, AllowlistSpec>;

export type PersonRowType = keyof typeof SPECS;
export const PERSON_ROW_TYPES = Object.keys(SPECS) as PersonRowType[];

/** Nested person fields by row type, checked at load: a nested type no spec defines is a programming error. */
export const PERSON_NESTED_TYPES: Readonly<Partial<Record<PersonRowType, Readonly<Record<string, PersonRowType>>>>> =
  Object.freeze(
    Object.fromEntries(
      PERSON_ROW_TYPES.flatMap((type) => {
        const nested = (SPECS[type] as AllowlistSpec).nested;
        if (!nested) return [];
        for (const [field, inner] of Object.entries(nested)) {
          if (!(PERSON_ROW_TYPES as string[]).includes(inner)) {
            throw new Error(`personFields: ${type}.${field} names unknown row type ${inner}`);
          }
        }
        return [[type, Object.freeze({ ...nested })]];
      }),
    ),
  );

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

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** A nested field's value cut through its row type; `undefined` means the field is dropped. */
function projectNested(type: PersonRowType, audiences: readonly PersonAudience[], value: unknown): unknown {
  if (value === null) return null;
  if (Array.isArray(value)) {
    return value.filter(isPlainObject).map((item) => projectPersonRow(type, audiences, item));
  }
  if (isPlainObject(value)) return projectPersonRow(type, audiences, value);
  return undefined;
}

/**
 * Copy only the allowlisted keys of `row`, cutting nested person fields through their own lists. An unknown
 * row type yields `{}` (fail closed).
 */
export function projectPersonRow<T extends Record<string, unknown>>(
  type: PersonRowType,
  audiences: readonly PersonAudience[],
  row: T,
): Partial<T> {
  const out: Partial<T> = {};
  if (!row || typeof row !== 'object') return out;
  const allowed = allowedPersonFields(type, audiences);
  const nested = PERSON_NESTED_TYPES[type];
  const nestedAudiences: readonly PersonAudience[] =
    audiences.some((audience) => isAudience(audience) && audience !== 'non_member') ? ['member'] : ['non_member'];
  for (const key of allowed) {
    if (!Object.prototype.hasOwnProperty.call(row, key)) continue;
    const inner = nested?.[key];
    const value = inner ? projectNested(inner, nestedAudiences, row[key]) : row[key];
    if (value !== undefined || !inner) (out as Record<string, unknown>)[key] = value;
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

/** Keys every response envelope may carry around its rows. */
const RESPONSE_ENVELOPE_KEYS = ['success', 'data', 'items', 'count', 'meta', 'timestamp', 'message', 'total', 'hasMore', 'pagination'];
/** Free-form values a row may carry under an allowlisted key; their own keys are not person fields. */
/** Response keys whose contents are not people data (request bodies); checks do not descend into them. */
export const RESPONSE_OPAQUE_KEYS = ['payload', 'requirements', 'metadata'];

/**
 * Who a response was sent to: their id and their audiences (their live role). Add `self` only for a read whose
 * every row is the viewer's own (their sent invitations, their stats).
 */
export interface ResponseViewer {
  id: string;
  audiences: readonly PersonAudience[];
}

/**
 * Every key in a response body that the viewer's allowlists of `types` (and of their nested row types) do not
 * permit, as `path.to.key` strings; [] means the response carries only fields this viewer may see. Used by each
 * people-data read's response test (Sprint 153, R4, Codex PR round 2): it checks what the handler actually sent,
 * whatever code produced it.
 *
 * Fields are checked for the viewer's own audiences (nested rows at `member` or `non_member`, as projection
 * does). A field only `self` may see passes only in an object that is the viewer's own (its `id` or `user_id` is
 * theirs), so another person's self-only field fails. The check is not positional: a field one listed type
 * permits passes in any object. `envelope` names the endpoint's own non-person wrapper keys, whose values are
 * still walked. Values under an allowlisted free-form key (a request's payload) are not walked; `opaque` names
 * further keys the endpoint sends as aggregates (counts, tallies) that are allowed and not walked.
 */
export function keysOutsideAllowlists(
  body: unknown,
  types: readonly PersonRowType[],
  options: { viewer: ResponseViewer; envelope?: readonly string[]; opaque?: readonly string[] },
): string[] {
  const shared = [...RESPONSE_ENVELOPE_KEYS, ...(options.envelope ?? []), ...(options.opaque ?? [])];
  const opaque = new Set<string>([...RESPONSE_OPAQUE_KEYS, ...(options.opaque ?? [])]);
  const viewerAudiences = options.viewer.audiences;
  const nestedAudiences: PersonAudience[] =
    viewerAudiences.some((audience) => audience !== 'non_member') ? ['member'] : ['non_member'];
  const others = new Set<string>(shared);
  const own = new Set<string>(shared);
  const seen = new Set<PersonRowType>();
  const addType = (type: PersonRowType, audiences: readonly PersonAudience[]) => {
    if (!Object.prototype.hasOwnProperty.call(SPECS, type)) throw new Error(`keysOutsideAllowlists: unknown row type ${type}`);
    for (const key of allowedPersonFields(type, audiences)) others.add(key);
    for (const key of allowedPersonFields(type, [...audiences, 'self'])) own.add(key);
    if (seen.has(type)) return;
    seen.add(type);
    for (const inner of Object.values(PERSON_NESTED_TYPES[type] ?? {})) addType(inner, nestedAudiences);
  };
  types.forEach((type) => addType(type, viewerAudiences));
  const isOwn = (row: Record<string, unknown>) => row.id === options.viewer.id || row.user_id === options.viewer.id;
  const out: string[] = [];
  const walk = (value: unknown, where: string) => {
    if (Array.isArray(value)) {
      value.forEach((item, i) => walk(item, `${where}[${i}]`));
      return;
    }
    if (value === null || typeof value !== 'object') return;
    const row = value as Record<string, unknown>;
    const allowed = isOwn(row) ? own : others;
    for (const [key, inner] of Object.entries(row)) {
      const path = where ? `${where}.${key}` : key;
      if (!allowed.has(key)) out.push(path);
      else if (!opaque.has(key)) walk(inner, path);
    }
  };
  walk(body, '');
  return out;
}
