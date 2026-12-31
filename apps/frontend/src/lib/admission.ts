/**
 * Who can join a community and how many it takes (Sprint 163). The community itself holds both. Its configuration
 * only carries copies, so no screen reads them from there.
 */
export interface JoinRule {
  join_approval_required: boolean
  /** A community from before caps ended at 150 may have another number, or none. */
  member_cap: number | null
}

export const MAX_MEMBER_CAP = 150
export const DEFAULT_JOIN_RULE: JoinRule = { join_approval_required: false, member_cap: MAX_MEMBER_CAP }

type Admits = { access_type?: string | null; max_members?: number | null }

/** Anything but 'public' asks first, as the server reads it. */
export const joinNeedsApproval = (community: Admits) => community.access_type !== 'public'

export const joinRuleOf = (community: Admits): JoinRule => ({
  join_approval_required: joinNeedsApproval(community),
  member_cap: community.max_members ?? null,
})

export const isSupportedCap = (cap: number | null) =>
  cap !== null && Number.isInteger(cap) && cap >= 1 && cap <= MAX_MEMBER_CAP

export const CAP_ERROR = `Choose a whole number from 1 to ${MAX_MEMBER_CAP}`

/**
 * How a join ended, as the server answered it: the founder may have changed the rule since this page read it. The rule
 * on the page only fills in for an answer that doesn't say.
 */
export const joinedAs = (answer: { data?: any } | undefined, community: Admits): 'active' | 'pending' =>
  answer?.data?.status ?? (joinNeedsApproval(community) ? 'pending' : 'active')
