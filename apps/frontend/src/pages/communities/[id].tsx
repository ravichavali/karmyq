import { useEffect } from 'react'
import { useRouter } from 'next/router'
import Head from 'next/head'
import Layout from '@/components/Layout'
import ActivitiesTab from '@/components/ActivitiesTab'
import CommunityHero from '@/components/community/CommunityHero'
import CommunityPulse from '@/components/community/CommunityPulse'
import BrowseTab from '@/components/community/tabs/BrowseTab'
import ActiveTab from '@/components/community/tabs/ActiveTab'
import TrustGraphTab from '@/components/community/tabs/TrustGraphTab'
import StewardshipTab from '@/components/community/tabs/StewardshipTab'
import ProvidersTab from '@/components/community/tabs/ProvidersTab'
import InventoryTab from '@/components/community/tabs/InventoryTab'
import FindASkillPanel from '@/components/skills/FindASkillPanel'
import { useCommunityData } from '@/hooks/useCommunityData'
import { useCommunityPulse } from '@/hooks/useCommunityPulse'
import { communityService } from '@/lib/api'
import { isFirstEverJoin, beginArrival, changeMembership, readStoredUser } from '@/lib/session'
import { UNSEEN, useExclusiveWrite } from '@/lib/exclusiveWrites'
import {
  communityLocationQuery, isCanonicalLocation, resolveCommunityLocation, type CommunityLocation, type CommunityTab,
} from '@/lib/communityTabs'
import { joinedAs } from '@/lib/admission'
import { canViewCommunityStats } from '@/lib/community/statsVisibility'

export default function CommunityDetailPage() {
  const router = useRouter()
  const { id } = router.query
  const communityId = id as string | undefined

  const {
    community, loading, error, outdated, currentUser, norms, config, settings,
    stats, loadingStats, communityTrust, loadingTrust, networkMetrics,
    communityRequests, loadingRequests, communityCollectives,
    refetchCommunity, refetchMembership, refetchNorms, refetchConfig, refetchSettings, refetchStats, refetchCommunityTrust, refetchNetworkMetrics,
    refetchCommunityRequests, refetchCommunityCollectives,
    scope, isCurrentVisit,
  } = useCommunityData(communityId)

  // Sprint 162: the URL owns the tab and the Stewardship section. There is no copy in state, so a rewrite, a
  // refetch that remounts the page, Back or a switch of community can't leave the two disagreeing.
  const { tab: rawTab, section: rawSection, proposal: rawProposal } = router.query
  const location = resolveCommunityLocation(rawTab, rawSection, rawProposal)
  const activeTab = location.tab

  // Per community and account, so a join of one community neither disables another's button nor frees its own.
  const membership = useExclusiveWrite('membership', currentUser?.id ?? '', communityId ?? '', isCurrentVisit)

  const membershipRecord = community?.members?.find((m) => m.user_id === currentUser?.id)
  const isMember = membershipRecord?.status === 'active'
  const isPending = membershipRecord?.status === 'pending'
  const isAdmin = membershipRecord?.role === 'admin' && membershipRecord?.status === 'active'
  const isModerator = membershipRecord?.role === 'moderator' && membershipRecord?.status === 'active'
  const isAdminOrMod = isAdmin || isModerator
  const pendingCount = isAdminOrMod
    ? (community?.members ?? []).filter((m) => m.status === 'pending').length
    : 0

  // The pulse and the community feed are members-only (the server returns 403 to non-members), so
  // only fetch the pulse when an actual member is viewing Home — a visitor/pending user would just
  // get a 403 and a broken feed.
  const { pulse, loading: loadingPulse } = useCommunityPulse(communityId, activeTab === 'home' && !!isMember)

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (!localStorage.getItem('token')) router.push('/login')
  }, [router])

  // Backwards-compat: any legacy alias resolves into the warm tab model, and the URL is rewritten in place to
  // its canonical form (`?tab=stewardship&section=split`), so old deep links never dead-end (ADR-068) and a
  // reload opens the same section. What is shown never waits for the rewrite: it reads the same location.
  useEffect(() => {
    if (rawTab === undefined && rawSection === undefined && rawProposal === undefined) return
    if (isCanonicalLocation(rawTab, rawSection, location, rawProposal)) return
    router.replace(
      { pathname: router.pathname, query: communityLocationQuery(router.query, location) },
      undefined,
      { shallow: true, scroll: false }
    )
  }, [communityId, rawTab, rawSection, rawProposal]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Open a tab or section as a new history entry, unless it is already the one on screen. */
  const openLocation = (target: CommunityLocation) => {
    if (isCanonicalLocation(rawTab, rawSection, target, rawProposal)) return
    router.push(
      { pathname: router.pathname, query: communityLocationQuery(router.query, target) },
      undefined,
      { shallow: true, scroll: false }
    )
  }
  const openTab = (tab: CommunityTab) => {
    if (tab !== activeTab) openLocation({ tab })
  }

  // Trigger tab-specific data fetches.
  useEffect(() => {
    // Sprint 130 (BUG-042): the People tab fetches nothing extra — member trust scores are self-only.
    // Sprint 162: keyed on the scope too, so another community loads its own even when the tab and the viewer's
    // role are the same there; and held until the member list says this viewer may open Stewardship.
    if (activeTab === 'stewardship' && isMember) {
      refetchCommunityRequests()
      // S99-001: GET /communities/:id/stats is admin-only (403 for members). Only admins fetch it.
      if (canViewCommunityStats({ isAdmin: !!isAdmin }) && !stats) refetchStats()
      if (!communityTrust) refetchCommunityTrust()
      if (!networkMetrics) refetchNetworkMetrics()
      refetchCommunityCollectives()
    }
  }, [scope, activeTab, isMember, isAdmin]) // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Run a membership change for the community and account on screen now. By the time it answers either may have
   * changed: a success then does nothing more here (no token, message or navigation), and the page reads the community
   * again if it is back on it. A failure still says so to that account, by community name, because otherwise the
   * change would look made.
   */
  const updateMembership = (
    send: () => Promise<any>,
    { keepToken, done, failed }: {
      keepToken: boolean
      done: (onScreen: () => boolean, answer: { data?: any } | undefined) => Promise<void>
      failed: string
    },
  ) => {
    let sameSignIn = () => false
    let answer: { data?: any } | undefined
    return membership.run({
      write: async () => {
        const change = await changeMembership(currentUser.id, send, { keepToken })
        if (change.current) {
          sameSignIn = change.isCurrent
          answer = change.response
          return
        }
        if (change.failure) throw change.failure
        return UNSEEN
      },
      // The panel and the visit are not enough: the same person may have signed in again during the reload.
      done: (onScreen) => done(() => onScreen() && sameSignIn(), answer),
      failed: (err, onScreen) => {
        const reason = err.response?.data?.message || failed
        if (onScreen) alert(reason)
        else if (readStoredUser()?.id === currentUser?.id) alert(`${community?.name}: ${reason}`)
      },
    })
  }

  const handleJoinCommunity = async () => {
    if (!currentUser || !communityId || !community) return
    // Sprint 119: same first-join arrival as the communities index (S118/ADR-085) — the shared
    // helpers keep the two join surfaces from drifting.
    const isFirstJoin = isFirstEverJoin(currentUser)
    await updateMembership(() => communityService.joinCommunity(communityId, { user_id: currentUser.id }), {
      keepToken: true, // a request to join is answered without one
      failed: 'Failed to join community',
      done: async (onScreen, answer) => {
        const joined = joinedAs(answer, community) === 'active'
        if (isFirstJoin && joined) {
          beginArrival({ path: 'open', userId: currentUser.id, communityId, communityName: community.name })
          router.push('/welcome')
          return
        }
        await refetchMembership()
        if (onScreen()) alert(joined ? 'Successfully joined the community!' : 'Join request submitted! Waiting for admin approval.')
      },
    })
  }

  const handleLeaveCommunity = async () => {
    if (!currentUser || !communityId || !community) return
    if (!window.confirm('Leave this community?')) return
    await updateMembership(() => communityService.leaveCommunity(communityId, currentUser.id), {
      keepToken: true,
      failed: 'Failed to leave community',
      done: async (onScreen) => {
        await refetchMembership()
        if (onScreen()) alert('Successfully left the community!')
      },
    })
  }

  // Sprint 144: a pending applicant withdraws their own request through the existing self-DELETE
  // (pending → left). It returns no token: a pending row was never in the JWT's communities.
  const handleCancelRequest = async () => {
    if (!currentUser || !communityId || !community) return
    if (!window.confirm('Cancel your join request?')) return
    await updateMembership(() => communityService.leaveCommunity(communityId, currentUser.id), {
      keepToken: false,
      failed: 'Failed to cancel join request',
      done: refetchMembership,
    })
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-text-subtle">Loading...</div>
      </div>
    )
  }

  if (error || !community) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div role="alert" className="kq-card border-error bg-error-light text-error">
          {error || 'Community not found'}
        </div>
      </div>
    )
  }

  // The four warm tabs, plus a group-only Activities (ADR-068). Trust graph + Stewardship are
  // members-only; Home + People are open to everyone (including not-yet-members browsing the page).
  const pendingMemberLabel =
    pendingCount === 1 ? '1 pending member request' : `${pendingCount} pending member requests`
  const stewardshipAttentionLabel = 'stewardship decision needs attention'
  const tabs: { key: CommunityTab; label: string; show: boolean; dot?: boolean; indicatorLabel?: string }[] = [
    { key: 'home', label: 'Home', show: true },
    {
      key: 'people',
      label: 'People',
      show: true,
      dot: isAdminOrMod && pendingCount > 0,
      indicatorLabel: isAdminOrMod && pendingCount > 0 ? pendingMemberLabel : undefined,
    },
    { key: 'connected', label: "How we're connected", show: !!isMember },
    { key: 'inventory', label: 'Shared things', show: !!isMember },
    {
      key: 'stewardship',
      label: 'Stewardship',
      show: !!isMember,
      dot: community.active_fusion_proposal != null || community.active_split_proposal != null,
      indicatorLabel:
        community.active_fusion_proposal != null || community.active_split_proposal != null
          ? stewardshipAttentionLabel
          : undefined,
    },
    { key: 'activities', label: 'Activities', show: community.community_type === 'group' },
  ]

  const tabBtnClass = (tab: CommunityTab) =>
    `kq-tab ${activeTab === tab ? 'kq-tab-active' : 'kq-tab-inactive'}`

  return (
    <>
      <Head>
        <title>{community.name} - Karmyq</title>
      </Head>
      <Layout title={community.name}>
        <div className="kq-page py-8">
          {outdated && (
            <div role="alert" className="mb-4 border border-border rounded-lg p-4 text-sm text-text-muted flex items-center justify-between gap-4">
              <span>This page could not be refreshed, so it may be out of date.</span>
              <button onClick={() => refetchCommunity()} className="font-medium underline shrink-0">Try again</button>
            </div>
          )}
          <CommunityHero
            community={community}
            isMember={isMember ?? false}
            isPending={isPending ?? false}
            isAdmin={isAdmin ?? false}
            joiningCommunity={membership.busy}
            outdated={outdated}
            onJoin={handleJoinCommunity}
            onLeave={handleLeaveCommunity}
            onCancelRequest={handleCancelRequest}
            onShowFission={() => openLocation({ tab: 'stewardship', section: 'split' })}
          />

          <div className="border-b border-border mb-6">
            <nav className="kq-tabbar" aria-label="Tabs">
              {tabs.filter((t) => t.show).map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => openTab(tab.key)}
                  className={tabBtnClass(tab.key)}
                  aria-label={tab.indicatorLabel ? `${tab.label}, ${tab.indicatorLabel}` : tab.label}
                >
                  <span className="relative">
                    {tab.label}
                    {tab.dot && activeTab !== tab.key && (
                      <span
                        aria-hidden="true"
                        className="absolute -top-1 -right-3 h-2 w-2 rounded-full border border-surface bg-warn"
                      />
                    )}
                  </span>
                </button>
              ))}
            </nav>
          </div>

          {activeTab === 'home' && (
            isMember ? (
              <div className="space-y-2">
                <CommunityPulse pulse={pulse} loading={loadingPulse} communityId={communityId!} />
                <BrowseTab community={community} communityId={communityId!} />
                {/*
                  Sprint 125 / ADR-095. The provider layer lives INSIDE Home rather than as a new
                  top-level tab: ADR-068 deliberately collapsed ~10 tabs into four, and the
                  `providers` alias in communityTabs.ts already points at the ADMIN config surface
                  under Stewardship. This is the member-facing counterpart of that switch, so it
                  belongs on the surface every member already lands on.

                  Rendered only when the community opted in — an unconfigured or opted-out
                  community shows nothing here at all, rather than an empty section implying a
                  feature that was never turned on.
                */}
                {config?.provider_services_enabled && (
                  <ProvidersTab communityId={communityId!} />
                )}
              </div>
            ) : (
              // Visitors/pending users aren't members yet — the community feed + pulse are member-
              // only (server returns 403), so invite them in rather than render a broken feed.
              <div className="kq-finite-state">
                <div className="text-3xl mb-2">🏡</div>
                <p className="kq-headline text-[22px]">
                  {isPending ? 'Your request is pending' : 'Join to see the neighbourhood'}
                </p>
                <p className="kq-lede mt-1">
                  {isPending
                    ? 'Once a steward approves you, this is where open asks and the weekly pulse will live.'
                    : 'Open asks and this week’s pulse are shared with members. Join to see who needs a hand here.'}
                </p>
              </div>
            )
          )}
          {activeTab === 'people' && (
            <>
            <FindASkillPanel key={communityId} communityId={communityId!} isMember={!!isMember} />
            <ActiveTab
              community={community} norms={norms}
              currentUser={currentUser} isAdmin={isAdmin ?? false} isAdminOrMod={isAdminOrMod ?? false}
              isMember={isMember ?? false} communityId={communityId!}
              refetchCommunity={refetchCommunity} refetchNorms={refetchNorms}
            />
            </>
          )}
          {activeTab === 'connected' && isMember && (
            <TrustGraphTab communityId={communityId!} currentUserId={currentUser?.id ?? ''} />
          )}
          {activeTab === 'stewardship' && isMember && (
            <StewardshipTab
              key={scope}
              community={community} communityId={communityId!} currentUser={currentUser}
              isAdmin={isAdmin ?? false} isAdminOrMod={isAdminOrMod ?? false}
              config={config} settings={settings} stats={stats} loadingStats={loadingStats}
              communityCollectives={communityCollectives}
              communityTrust={communityTrust} loadingTrust={loadingTrust} networkMetrics={networkMetrics}
              communityRequests={communityRequests} loadingRequests={loadingRequests}
              refetchCommunity={refetchCommunity}
              communityOutdated={outdated}
              refetchCommunityRequests={refetchCommunityRequests}
              refetchCommunityCollectives={refetchCommunityCollectives}
              refetchConfig={refetchConfig}
              refetchSettings={refetchSettings}
              isCurrentVisit={isCurrentVisit}
              section={location.section}
              onSectionChange={(section) => openLocation({ tab: 'stewardship', section })}
              proposalId={location.proposal}
              onProposalChange={(proposal) => openLocation({ tab: 'stewardship', section: location.section, proposal })}
            />
          )}
          {activeTab === 'activities' && (
            <ActivitiesTab communityId={communityId!} isAdmin={isAdmin ?? false} />
          )}
          {activeTab === 'inventory' && isMember && (
            <InventoryTab communityId={communityId!} isAdmin={isAdmin ?? false} />
          )}
        </div>
      </Layout>
    </>
  )
}
