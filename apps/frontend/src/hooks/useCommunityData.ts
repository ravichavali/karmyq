import { useEffect, useState } from 'react'
import { communityService, requestService, reputationService, collectiveService } from '@/lib/api'
import type { CommunityConfig } from '@/types/community-config'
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
  request_ttl_days: number
  offer_ttl_days: number
  match_ttl_days: number
  notification_ttl_days: number
  message_ttl_days: number
  session_ttl_days: number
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

export function useCommunityData(communityId: string | undefined) {
  const [community, setCommunity] = useState<Community | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [currentUser, setCurrentUser] = useState<any>(null)
  const [norms, setNorms] = useState<any[]>([])
  const [config, setConfig] = useState<CommunityConfig | null>(null)
  const [settings, setSettings] = useState<CommunitySettings | null>(null)
  const [stats, setStats] = useState<any>(null)
  const [loadingStats, setLoadingStats] = useState(false)
  const [communityTrust, setCommunityTrust] = useState<any>(null)
  const [loadingTrust, setLoadingTrust] = useState(false)
  const [networkMetrics, setNetworkMetrics] = useState<any>(null)
  const [communityRequests, setCommunityRequests] = useState<any[]>([])
  const [loadingRequests, setLoadingRequests] = useState(false)
  const [communityCollectives, setCommunityCollectives] = useState<any[]>([])

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const userData = localStorage.getItem('user')
      if (userData) setCurrentUser(JSON.parse(userData))
    }
  }, [])

  useEffect(() => {
    if (communityId) {
      fetchCommunity()
      fetchNorms()
      fetchConfig()
      fetchSettings()
      // S99-001: do NOT eager-load stats here — GET /communities/:id/stats is admin-only (403 for
      // members → console spam on page load). The Stewardship tab effect in communities/[id].tsx
      // fetches it gated behind canViewCommunityStats({ isAdmin }), so only admins request it.
    }
  }, [communityId]) // eslint-disable-line react-hooks/exhaustive-deps

  const fetchCommunity = async () => {
    if (!communityId) return
    try {
      setLoading(true)
      const response = await communityService.getCommunity(communityId)
      setCommunity(response.data)
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load community')
    } finally {
      setLoading(false)
    }
  }

  const fetchNorms = async () => {
    if (!communityId) return
    try {
      const response = await communityService.getNorms(communityId)
      setNorms(response.data.norms || response.data)
    } catch (err: any) {
      console.error('Failed to load norms', { error: err instanceof Error ? err.message : String(err) })
    }
  }

  const fetchConfig = async () => {
    if (!communityId) return
    try {
      const response = await communityService.getConfig(communityId)
      setConfig(response.data.config)
    } catch (err: any) {
      // BUG-045: the route answers 404 when communities.community_configs holds no row for this
      // community (routes/config.ts:69). That is an expected empty state, not a failure — the page
      // renders its defaults — so it must not log. The 404 contract itself is unchanged.
      if (err?.response?.status === 404) {
        setConfig(null)
        return
      }
      console.error('Failed to load configuration', { error: err instanceof Error ? err.message : String(err) })
    }
  }

  const fetchSettings = async () => {
    if (!communityId) return
    try {
      const response = await communityService.getSettings(communityId)
      setSettings(response.data)
    } catch {
      setSettings({
        request_ttl_days: 60, offer_ttl_days: 60, match_ttl_days: 90,
        notification_ttl_days: 30, message_ttl_days: 90, session_ttl_days: 30,
        karma_decay_half_life_days: DEFAULT_KARMA_DECAY_DAYS, trust_decay_half_life_days: DEFAULT_BOND_FADE_DAYS,
      })
    }
  }

  const fetchStats = async () => {
    if (!communityId) return
    try {
      setLoadingStats(true)
      const response = await communityService.getStats(communityId)
      setStats(response.data)
    } catch (err: any) {
      console.error('Failed to load statistics', { error: err instanceof Error ? err.message : String(err) })
    } finally {
      setLoadingStats(false)
    }
  }

  const fetchCommunityTrust = async () => {
    if (!communityId) return
    try {
      setLoadingTrust(true)
      const response = await reputationService.getCommunityTrust(communityId)
      setCommunityTrust(response.data ?? null)
    } catch { /* non-fatal */ } finally {
      setLoadingTrust(false)
    }
  }

  const fetchNetworkMetrics = async () => {
    if (!communityId) return
    try {
      const response = await reputationService.getNetworkMetrics(communityId)
      setNetworkMetrics(response.data ?? null)
    } catch { /* non-fatal */ }
  }

  const fetchCommunityRequests = async (status?: string) => {
    if (!communityId) return
    try {
      setLoadingRequests(true)
      const response = await requestService.getRequests({
        community_id: communityId,
        status: status || undefined,
        limit: 50,
        include_admin_notes: true,
      })
      const data = response.data
      setCommunityRequests(Array.isArray(data) ? data : (data?.requests ?? []))
    } catch (err: any) {
      console.error('Failed to load community requests', { error: err instanceof Error ? err.message : String(err) })
      setCommunityRequests([])
    } finally {
      setLoadingRequests(false)
    }
  }

  const fetchCommunityCollectives = async () => {
    if (!communityId) return
    try {
      const response = await collectiveService.listCollectivesByCommunity(communityId)
      setCommunityCollectives(response.data.data ?? response.data ?? [])
    } catch { /* ignore */ }
  }

  return {
    community, loading, error, currentUser,
    norms, config, settings,
    // Sprint 125: exposed so the provider-services switch can refresh the config it just wrote.
    // Without it, an admin enabling provider services saw no Providers section until a full page
    // reload — the config is fetched once on mount and the Home gate reads it.
    refetchConfig: fetchConfig,
    refetchSettings: fetchSettings,
    stats, loadingStats,
    communityTrust, loadingTrust,
    networkMetrics,
    communityRequests, loadingRequests,
    // Sprint 130 (BUG-042): no per-member trust scores. They are self-only under ADR-082, so the
    // People tab's fan-out could only be denied for every other member.
    communityCollectives,
    refetchCommunity: fetchCommunity,
    refetchNorms: fetchNorms,
    refetchStats: fetchStats,
    refetchCommunityTrust: fetchCommunityTrust,
    refetchNetworkMetrics: fetchNetworkMetrics,
    refetchCommunityRequests: fetchCommunityRequests,
    refetchCommunityCollectives: fetchCommunityCollectives,
  }
}
