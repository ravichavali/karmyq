import { useCallback, useEffect, useRef, useState } from 'react'
import { communityService, requestService, reputationService, collectiveService } from '@/lib/api'
import type { CommunityConfig } from '@/types/community-config'
import { readStoredUser } from '@/lib/session'
import { onUnseenWrite, writeKey } from '@/lib/exclusiveWrites'
import { DEFAULT_KARMA_DECAY_DAYS, DEFAULT_BOND_FADE_DAYS } from '@/lib/decay-settings'

export interface Member {
  id: string
  user_id: string
  user_name: string
  user_email?: string
  role: string
  status: string
  joined_at: string
  // Sprint 153 (R2): sent only to the member themself, live admins and the two parties.
  invited_by_name?: string
  join_request_message?: string
}

export interface CommunitySettings {
  /** The community these were loaded for. Absent on the platform defaults shown when they could not be loaded. */
  community_id?: string
  request_ttl_days: number
  offer_ttl_days: number
  notification_ttl_days: number
  message_ttl_days: number
  karma_decay_half_life_days: number
  trust_decay_half_life_days: number
}

export interface SplitProposalSummary {
  id: string
  status: string
  group_a_name: string
  group_b_name: string
}

export interface FusionProposalSummary {
  id: string
  status: string
  community_a_id: string
  community_b_id: string
  merged_community_name: string
  rationale?: string
}

export interface Community {
  id: string
  name: string
  description: string
  current_members: number
  /** Older communities may have a number past 150, or none (lib/admission.ts). */
  max_members: number | null
  access_type: 'public' | 'private' | null
  // Sprint 153 (R1): who created the community and who is in it go to active members only, so a
  // non-member's payload has neither.
  creator_id?: string
  creator_name?: string
  status: string
  members?: Member[]
  community_type?: string
  size_alert?: 'approaching' | 'recommend_split' | 'urgent_split' | null
  // Sprint 163: proposals go to active members only. With none active, `recent_*` is the last one whose vote closed on
  // its date without passing.
  active_split_proposal?: SplitProposalSummary | null
  active_fusion_proposal?: FusionProposalSummary | null
  recent_split_proposal?: SplitProposalSummary | null
  recent_fusion_proposal?: FusionProposalSummary | null
}

/** Everything the page loads for one community as one account. */
interface CommunityData {
  community: Community | null
  loading: boolean
  error: string
  /** Something changed this community and the reread failed: what is shown may be from before it. */
  outdated: boolean
  norms: any[]
  config: CommunityConfig | null
  settings: CommunitySettings | null
  stats: any
  loadingStats: boolean
  communityTrust: any
  loadingTrust: boolean
  networkMetrics: any
  communityRequests: any[]
  loadingRequests: boolean
  communityCollectives: any[]
}

/** What a scope reads as until its own first answer arrives: loading, and nothing from anywhere else. */
const NOTHING_LOADED: CommunityData = {
  community: null, loading: true, error: '', outdated: false,
  norms: [], config: null, settings: null,
  stats: null, loadingStats: false,
  communityTrust: null, loadingTrust: false,
  networkMetrics: null,
  communityRequests: [], loadingRequests: false,
  communityCollectives: [],
}

const DEFAULT_SETTINGS: CommunitySettings = {
  request_ttl_days: 60, offer_ttl_days: 60, notification_ttl_days: 30, message_ttl_days: 90,
  karma_decay_half_life_days: DEFAULT_KARMA_DECAY_DAYS, trust_decay_half_life_days: DEFAULT_BOND_FADE_DAYS,
}

type Resource = 'community' | 'norms' | 'config' | 'settings' | 'stats' | 'trust' | 'network' | 'requests' | 'collectives'

const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err))

/**
 * Loads a community page's data, scoped to one community AND one account (Sprint 162).
 *
 * The page component survives a switch from one community to another, so state is stored with the visit it was
 * fetched for and read back only during that visit: a switch renders as loading in the same pass, before any effect
 * runs. A visit is one stay on one community as one account. Coming back to a community is a new visit, so an answer
 * sent for on the first one never counts on the second, though both have the same scope. Every fetch notes its visit
 * and its turn when it is sent and commits its answer, failure or loading flag only if both still hold. A new fetch
 * belongs in `load`, never in a `useState` of its own.
 */
interface Visit { scope: string | null }

export function useCommunityData(communityId: string | undefined) {
  const [account, setAccount] = useState<{ ready: boolean; user: any }>({ ready: false, user: null })
  const accountId: string = account.user?.id ?? ''
  const scope = account.ready && communityId ? JSON.stringify([accountId, communityId]) : null

  // Set while rendering, not in an effect, so no render ever pairs a new scope with the visit before it.
  const [lastVisit, setVisit] = useState<Visit>({ scope })
  let visit = lastVisit
  if (visit.scope !== scope) {
    visit = { scope }
    setVisit(visit)
  }

  const [stored, setStored] = useState<{ visit: Visit | null; data: CommunityData }>({ visit: null, data: NOTHING_LOADED })
  const data = scope !== null && stored.visit === visit ? stored.data : NOTHING_LOADED

  const activeVisit = useRef<Visit | null>(null)
  const turns = useRef<Partial<Record<Resource, number>>>({})

  const syncAccount = useCallback(() => {
    const user = readStoredUser()
    setAccount((prev) => (prev.ready && prev.user?.id === user?.id ? prev : { ready: true, user }))
  }, [])

  // Another tab can sign out or sign in as someone else while this page stays open.
  useEffect(() => {
    syncAccount()
    window.addEventListener('storage', syncAccount)
    return () => window.removeEventListener('storage', syncAccount)
  }, [syncAccount])

  useEffect(() => {
    activeVisit.current = visit
    return () => { activeVisit.current = null }
  }, [visit])

  /**
   * Is the visit this was rendered in still the one on screen, with its account signed in? Callers that await a
   * write keep the function from the render that started it, so it answers for that visit, not the latest one.
   */
  const isCurrentVisit = useCallback(
    () => visit.scope !== null && activeVisit.current === visit && (readStoredUser()?.id ?? '') === accountId,
    [visit, accountId],
  )

  const load = async <T>(resource: Resource, request: () => Promise<T>, handlers: {
    pending?: Partial<CommunityData>
    success: (response: T) => Partial<CommunityData>
    failure: (err: any) => Partial<CommunityData>
    settled?: Partial<CommunityData>
  }): Promise<void> => {
    if (!isCurrentVisit()) return
    const turn = (turns.current[resource] ?? 0) + 1
    turns.current[resource] = turn
    const isLatest = () => isCurrentVisit() && turns.current[resource] === turn
    const commit = (patch: Partial<CommunityData>) => setStored((prev) => ({
      visit,
      data: { ...(prev.visit === visit ? prev.data : NOTHING_LOADED), ...patch },
    }))
    if (handlers.pending) commit(handlers.pending)
    let patch: Partial<CommunityData>
    try {
      const response = await request()
      if (!isLatest()) return syncAccount()
      patch = handlers.success(response)
    } catch (err) {
      if (!isLatest()) return syncAccount()
      patch = handlers.failure(err)
    }
    commit({ ...patch, ...handlers.settled })
  }

  // A reload keeps the page on screen until its answer: blanking it would close the open section and drop whatever
  // was being typed there, for a refresh that some other panel asked for.
  const fetchCommunity = ({ unasked = false } = {}) => load('community', () => communityService.getCommunity(communityId!), {
    success: (response) => ({ community: response.data, error: '', outdated: false }),
    // A reload that nobody on this page asked for gives way to what is shown when the server can't be reached; the
    // page says so and offers no membership change on it. An answer such as "no access" always counts.
    failure: (err) => (unasked && data.community && !err.response
      ? { outdated: true } : { error: err.response?.data?.message || 'Failed to load community' }),
    settled: { loading: false },
  })

  const fetchNorms = () => load('norms', () => communityService.getNorms(communityId!), {
    success: (response) => ({ norms: response.data.norms || response.data }),
    failure: (err) => {
      console.error('Failed to load norms', { error: messageOf(err) })
      return {}
    },
  })

  const fetchConfig = () => load('config', () => communityService.getConfig(communityId!), {
    success: (response) => ({ config: response.data.config }),
    failure: (err) => {
      // BUG-045: the route answers 404 when communities.community_configs holds no row for this community, and
      // Sprint 163 (BUG-149) made it members-only: 401 signed out, 403 for a visitor or a pending request. These are
      // expected answers, not failures. The page shows no settings, so it must not log.
      if (![401, 403, 404].includes(err?.response?.status)) console.error('Failed to load configuration', { error: messageOf(err) })
      // Any other failure also clears it: a copy from before a save must not be offered for editing again.
      return { config: null }
    },
  })

  const fetchSettings = () => load('settings', () => communityService.getSettings(communityId!), {
    success: (response) => ({ settings: response.data }),
    failure: () => ({ settings: DEFAULT_SETTINGS }),
  })

  const fetchStats = () => load('stats', () => communityService.getStats(communityId!), {
    pending: { loadingStats: true },
    success: (response) => ({ stats: response.data }),
    failure: (err) => {
      console.error('Failed to load statistics', { error: messageOf(err) })
      return {}
    },
    settled: { loadingStats: false },
  })

  const fetchCommunityTrust = () => load('trust', () => reputationService.getCommunityTrust(communityId!), {
    pending: { loadingTrust: true },
    success: (response) => ({ communityTrust: response.data ?? null }),
    failure: () => ({}), // non-fatal
    settled: { loadingTrust: false },
  })

  const fetchNetworkMetrics = () => load('network', () => reputationService.getNetworkMetrics(communityId!), {
    success: (response) => ({ networkMetrics: response.data ?? null }),
    failure: () => ({}), // non-fatal
  })

  const fetchCommunityRequests = (status?: string) => load('requests', () => requestService.getRequests({
    community_id: communityId,
    status: status || undefined,
    limit: 50,
    include_admin_notes: true,
  }), {
    pending: { loadingRequests: true },
    success: ({ data: found }) => ({ communityRequests: Array.isArray(found) ? found : (found?.requests ?? []) }),
    failure: (err) => {
      console.error('Failed to load community requests', { error: messageOf(err) })
      return { communityRequests: [] }
    },
    settled: { loadingRequests: false },
  })

  const fetchCommunityCollectives = () => load('collectives', () => collectiveService.listCollectivesByCommunity(communityId!), {
    success: (response) => ({ communityCollectives: response.data.data ?? response.data ?? [] }),
    failure: () => ({}), // non-fatal
  })

  useEffect(() => {
    if (visit.scope === null) return
    fetchCommunity()
    fetchNorms()
    fetchConfig()
    fetchSettings()
    // S99-001: do NOT eager-load stats here — GET /communities/:id/stats is admin-only (403 for
    // members → console spam on page load). The Stewardship tab effect in communities/[id].tsx
    // fetches it gated behind canViewCommunityStats({ isAdmin }), so only admins request it.
  }, [visit]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Who may read the configuration follows membership, so a join or a leave reads both again (Sprint 163). */
  const rereadMembership = (options?: { unasked: boolean }) => Promise.all([fetchCommunity(options), fetchConfig()])

  // A join, a save or a step of a split or fusion can outlive the panel, or the visit, that began it. When it was for the community
  // and account on screen now, read again what it changed; the lock on that write opens once this has answered.
  useEffect(() => {
    if (scope === null || !communityId) return
    const isFor = (key: string, kind: Parameters<typeof writeKey>[0]) => key === writeKey(kind, accountId, communityId)
    return onUnseenWrite((key) => {
      if (isFor(key, 'membership')) return rereadMembership({ unasked: true })
      if (isFor(key, 'split') || isFor(key, 'fusion')) return fetchCommunity({ unasked: true })
      if (isFor(key, 'settings')) return Promise.all([fetchCommunity({ unasked: true }), fetchConfig(), fetchSettings()])
    })
  })

  return {
    ...data,
    currentUser: account.user,
    /** Changes with the community or the account. Key anything that must not outlive either on it. */
    scope,
    isCurrentVisit,
    // Sprint 125: exposed so the provider-services switch can refresh the config it just wrote.
    // Without it, an admin enabling provider services saw no Providers section until a full page
    // reload — the config is fetched once on mount and the Home gate reads it.
    refetchConfig: fetchConfig,
    refetchSettings: fetchSettings,
    // Sprint 130 (BUG-042): no per-member trust scores. They are self-only under ADR-082, so the
    // People tab's fan-out could only be denied for every other member.
    /** With `unasked`, a failure to reach the server keeps what is on screen and says that it may be out of date. */
    refetchCommunity: (how?: { unasked?: boolean }) => fetchCommunity(how),
    refetchMembership: async () => { await rereadMembership() },
    refetchNorms: fetchNorms,
    refetchStats: fetchStats,
    refetchCommunityTrust: fetchCommunityTrust,
    refetchNetworkMetrics: fetchNetworkMetrics,
    refetchCommunityRequests: fetchCommunityRequests,
    refetchCommunityCollectives: fetchCommunityCollectives,
  }
}
