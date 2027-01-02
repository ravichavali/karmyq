/**
 * What a queued job may carry (Sprint 164). Redis keeps a job for weeks, out of reach of retention and of anyone who
 * leaves, so a job holds ids, numbers, times and words from a fixed set, and never a person's words, name or address.
 * The consumer looks those up when it runs.
 *
 * Every routed and every dedicated event is listed, held equal to routes.ts by
 * tests/regression/sprint-164-ids-only-jobs.test.ts.
 */
const REQUEST_TYPES = ['generic', 'ride', 'service', 'event', 'borrow'] as const;
const URGENCIES = ['low', 'medium', 'high', 'urgent'] as const;

const splitVote = { community_id: 'id', proposal_id: 'id', voting_ends_at: 'time' } as const;
const fusionVote = { proposal_id: 'id', community_a_id: 'id', community_b_id: 'id', voting_ends_at: 'time' } as const;
const dibs = { dibsId: 'id', requestId: 'id', providerUserId: 'id' } as const;
const exchange = { match_id: 'id', request_id: 'id', offer_id: 'id', requester_id: 'id', responder_id: 'id' } as const;

export const EVENT_PAYLOADS = {
  dibs_accepted: dibs,
  dibs_declined: dibs,
  // cleanup-service and request-service spell these differently, and the consumer reads both.
  dibs_expired: { ...dibs, dibs_id: 'id', request_id: 'id', provider_user_id: 'id' },
  dibs_submitted: { ...dibs, expiresAt: 'time' },
  directed_request_created: { request_id: 'id', requester_id: 'id', inventory_item_id: 'id' },
  fusion_vote_closed: fusionVote,
  fusion_vote_started: fusionVote,
  join_request_created: { community_id: 'id', user_id: 'id' },
  match_accepted: { ...exchange, accepted_by: 'id' },
  match_cancelled: { ...exchange, cancelled_by: 'id' },
  match_completed: exchange,
  match_created: exchange,
  match_reminder: {
    match_id: 'id', request_id: 'id', requester_id: 'id', responder_id: 'id', request_type: REQUEST_TYPES,
    scheduled_at: 'time', travel_time_minutes: 'number',
  },
  offer_accepted: { offer_id: 'id', request_id: 'id' },
  offer_declined: { offer_id: 'id', request_id: 'id' },
  offer_submitted: { offer_id: 'id', request_id: 'id' },
  preferred_provider_selected: {
    request_id: 'id', requester_id: 'id', provider_id: 'id', provider_user_id: 'id', request_type: REQUEST_TYPES,
  },
  provider_review_received: { review_id: 'id', provider_id: 'id', provider_user_id: 'id' },
  provider_went_on_duty: { providerId: 'id', providerUserId: 'id', communityIds: 'ids' },
  request_created: {
    request_id: 'id', community_id: 'id', requester_id: 'id',
    request_type: REQUEST_TYPES, service_type: REQUEST_TYPES, urgency: URGENCIES,
  },
  skill_endorsement_changed: { endorser_id: 'id', endorsee_id: 'id', job_id: 'job' },
  split_vote_closed: splitVote,
  split_vote_started: splitVote,
} as const;

type Fields = typeof EVENT_PAYLOADS;
export type QueuedEvent = keyof Fields;
type Value<Kind> = Kind extends 'number' ? number
  : Kind extends 'time' ? string | Date
  : Kind extends 'ids' ? string[]
  : Kind extends readonly (infer Word)[] ? Word
  : string;
/** An event that is queued takes its listed fields only. An event that nobody consumes is never stored, so it is free. */
export type EventPayload<Name extends string> = Name extends QueuedEvent
  ? { -readonly [Field in keyof Fields[Name]]?: Value<Fields[Name][Field]> | null }
  : Record<string, unknown>;

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME = /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/;
const JOB = /^endorsement-[0-9a-f-]{36}-(r\d+|deleted)$/i;

function fits(kind: unknown, value: unknown): boolean {
  if (value === null) return true;
  if (Array.isArray(kind)) return kind.includes(value);
  switch (kind) {
    case 'id': return typeof value === 'string' && ID.test(value);
    case 'ids': return Array.isArray(value) && value.every((one) => typeof one === 'string' && ID.test(one));
    case 'number': return typeof value === 'number' && Number.isFinite(value);
    case 'time': return value instanceof Date ? !Number.isNaN(value.getTime()) : typeof value === 'string' && TIME.test(value);
    case 'job': return typeof value === 'string' && JOB.test(value);
    default: return false;
  }
}

const own = (object: object, key: string): unknown =>
  (Object.prototype.hasOwnProperty.call(object, key) ? (object as Record<string, unknown>)[key] : undefined);

/** The names of the fields that a job must not carry: unlisted ones, and listed ones with the wrong kind of value. */
export function unlistedFields(event: string, payload: unknown): string[] {
  const fields = own(EVENT_PAYLOADS, event) as object | undefined;
  if (!payload || typeof payload !== 'object') return [];
  return Object.entries(payload)
    .filter(([name, value]) => value !== undefined && !(fields && fits(own(fields, name), value)))
    .map(([name]) => name);
}

/**
 * The payload as it may be queued. A field that isn't listed is a programming error, so it throws, except in
 * production: there the field is left out and its name (never its value) is logged, and the rest still goes.
 */
export function queuedPayload(event: string, payload: unknown): Record<string, unknown> {
  const refused = unlistedFields(event, payload);
  if (refused.length) {
    const message = `Event ${event} may not carry: ${refused.join(', ')} (packages/shared/events/payloads.ts)`;
    if (process.env.NODE_ENV !== 'production') throw new Error(message);
    console.error(message);
  }
  return Object.fromEntries(Object.entries(payload ?? {})
    .filter(([name, value]) => value !== undefined && !refused.includes(name)));
}
