/**
 * What a stored configuration says to the outside, and what a caller may change in it (Sprint 163, ADR-030).
 */
import { requiresJoinApproval, type AdmissionRule } from '../database/admission';

/**
 * Settings that nothing applies. Their columns and stored values stay, but no template or setup answer offers them, no
 * save writes them and the public listing leaves them out.
 */
export const WITHDRAWN_CONFIG_FIELDS = [
  'outsider_response_allowed',
  'base_karma_pool_per_request',
  'trust_path_max_hops',
  'request_approval_required',
  'new_member_karma_lockout_days',
  'joining_counts_as_interaction',
] as const;

const WITHDRAWN = new Set<string>(WITHDRAWN_CONFIG_FIELDS);

export const withdrawnFieldsIn = (config: object): string[] => Object.keys(config).filter((field) => WITHDRAWN.has(field));

export function withoutWithdrawn<T extends object>(config: T): T {
  return Object.fromEntries(Object.entries(config).filter(([field]) => !WITHDRAWN.has(field))) as T;
}

/** The settings a founder saves on the config row. Join approval and the cap are not among them: the community owns those. */
export const FOUNDER_CONFIG_FIELDS = [
  'visibility_mode',
  'enabled_request_types',
  'karma_split_helper',
  'karma_split_requestor',
  'karma_decay_half_life_days',
  'trust_depth_weight',
  'trust_breadth_weight',
  'trust_decay_half_life_days',
  'min_interactions_for_trust',
  'feed_weight_skill_match',
  'feed_weight_trust_distance',
  'feed_weight_community_relevance',
  'feed_weight_urgency',
  'feed_weight_requester_trust', // named so that a save sending it is refused (ADR-082), never quietly dropped
  'feed_weight_prior_interaction',
  'feed_weight_recency',
  'provider_services_enabled',
  'provider_min_personal_trust_score',
  'provider_services_list',
] as const;

/** The copies of the community's join rule and cap that a config row carries. Every writer derives them from here. */
export const admissionMirrors = <R extends Pick<AdmissionRule, 'access_type' | 'max_members'>>(rule: R) => ({
  join_approval_required: requiresJoinApproval(rule.access_type),
  member_cap: rule.max_members as R['max_members'],
});

const NUMERIC_FIELDS = [
  'trust_depth_weight', 'trust_breadth_weight', 'feed_weight_skill_match', 'feed_weight_trust_distance',
  'feed_weight_community_relevance', 'feed_weight_urgency', 'feed_weight_requester_trust',
  'feed_weight_prior_interaction', 'feed_weight_recency',
] as const;

/** A config row with its NUMERIC columns as numbers (pg returns them as strings) and the join rule and cap from the community. */
export function readableConfig<T extends Record<string, any>>(row: T, rule: Pick<AdmissionRule, 'access_type' | 'max_members'>): T {
  const config: Record<string, any> = { ...row, ...admissionMirrors(rule) };
  for (const field of NUMERIC_FIELDS) {
    if (config[field] != null) config[field] = parseFloat(config[field]);
  }
  return config as T;
}

/** The cap a founder may choose. Older caps outside it stay as they are until someone changes them. */
export const isSupportedCap = (cap: unknown): cap is number =>
  typeof cap === 'number' && Number.isInteger(cap) && cap >= 1 && cap <= 150;
export const CAP_MESSAGE = 'The member cap must be a whole number from 1 to 150';
