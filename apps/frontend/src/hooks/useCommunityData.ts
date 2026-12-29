import { useCallback, useEffect, useRef, useState } from 'react'
import { communityService, requestService, reputationService, collectiveService } from '@/lib/api'
import type { CommunityConfig } from '@/types/community-config'
import { readStoredUser } from '@/lib/session'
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

export interface Community {
  id: string
  name: string
  description: string
  current_members: number
  max_members: number
  access_type: 'public' | 'private'
  // Sprint 153 (R1): who created the community and who is in it go to active members only, so a
  // non-member's payload has neither.
  creator_id?: string
  creator_name?: string
  status: string
  members?: Member[]
  community_type?: string
  size_alert?: 'approaching' | 'recommend_split' | 'urgent_split' | null
  active_split_proposal?: SplitProposalSummary | null
  active_fusion_proposal?: any | null
}

/** Everything the page loads for one community as one account. */
interface CommunityData {
  community: Community | null
  loading: boolean
  error: string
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
  community: null, loading: true, error: '',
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
 * The page component survives a switch from one community to another, so state is stored with the scope it was
 * fetched for and read back only while that scope is the current one: a switch renders as loading in the same
 * pass, before any effect runs. Every fetch notes its scope and its turn when it is sent and commits its answer,
 * failure or loading flag only if both still hold. A new fetch belongs in `load`, never in a `useState` of its own.
 */
export function useCommunityData(communityId: string | undefined) {
  const [account, setAccount] = useState<{ ready: boolean; user: any }>({ ready: false, user: null })
  const accountId: string = account.user?.id ?? ''
  const scope = account.ready && communityId ? JSON.stringify([accountId, communityId]) : null

  const [stored, setStored] = useState<{ scope: string | null; data: CommunityData }>({ scope: null, data: NOTHING_LOADED })
  const data = scope !== null && stored.scope === scope ? stored.data : NOTHING_LOADED

  const activeScope = useRef<string | null>(null)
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
    activeScope.current = scope
    return () => { activeScope.current = null }
  }, [scope])

  /**
   * Is the community and account this was rendered for still the one on screen and signed in? Callers that await a
   * write keep the function from the render that started it, so it answers for that scope, not the latest one.
   */
  const isCurrentScope = useCallback(
    () => scope !== null && activeScope.current === scope && (readStoredUser()?.id ?? '') === accountId,
    [scope, accountId],
  )

  const load = async <T>(resource: Resource, request: () => Promise<T>, handlers: {
    pending?: Partial<CommunityData>
    success: (response: T) => Partial<CommunityData>
    failure: (err: any) => Partial<CommunityData>
    settled?: Partial<CommunityData>
  }): Promise<void> => {
    if (!isCurrentScope()) return
    const turn = (turns.current[resource] ?? 0) + 1
    turns.current[resource] = turn
    const isLatest = () => isCurrentScope() && turns.current[resource] === turn
    const commit = (patch: Partial<CommunityData>) => setStored((prev) => ({
      scope,
      data: { ...(prev.scope === scope ? prev.data : NOTHING_LOADED), ...patch },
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

  useEffect(() => {
    if (scope === null) return
    fetchCommunity()
    fetchNorms()
    fetchConfig()
    fetchSettings()
    // S99-001: do NOT eager-load stats here — GET /communities/:id/stats is admin-only (403 for
    // members → console spam on page load). The Stewardship tab effect in communities/[id].tsx
    // fetches it gated behind canViewCommunityStats({ isAdmin }), so only admins request it.
  }, [scope]) // eslint-disable-line react-hooks/exhaustive-deps

  const fetchCommunity = () => load('community', () => communityService.getCommunity(communityId!), {
    pending: { loading: true, error: '' },
    success: (response) => ({ community: response.data }),
    failure: (err) => ({ error: err.response?.data?.message || 'Failed to load community' }),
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
      // BUG-045: the route answers 404 when communities.community_configs holds no row for this
      // community (routes/config.ts:69). That is an expected empty state, not a failure — the page
      // renders its defaults — so it must not log. The 404 contract itself is unchanged.
      if (err?.response?.status !== 404) console.error('Failed to load configuration', { error: messageOf(err) })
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

  return {
    ...data,
    currentUser: account.user,
    /** Changes with the community or the account. Key anything that must not outlive either on it. */
    scope,
    isCurrentScope,
    // Sprint 125: exposed so the provider-services switch can refresh the config it just wrote.
    // Without it, an admin enabling provider services saw no Providers section until a full page
    // reload — the config is fetched once on mount and the Home gate reads it.
    refetchConfig: fetchConfig,
    refetchSettings: fetchSettings,
    // Sprint 130 (BUG-042): no per-member trust scores. They are self-only under ADR-082, so the
    // People tab's fan-out could only be denied for every other member.
    refetchCommunity: fetchCommunity,
    refetchNorms: fetchNorms,
    refetchStats: fetchStats,
    refetchCommunityTrust: fetchCommunityTrust,
    refetchNetworkMetrics: fetchNetworkMetrics,
    refetchCommunityRequests: fetchCommunityRequests,
    refetchCommunityCollectives: fetchCommunityCollectives,
  }
}
