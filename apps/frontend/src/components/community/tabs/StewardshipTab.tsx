import GovernanceTab from '@/components/GovernanceTab'
import FissionTab from '@/components/community/tabs/FissionTab'
import FusionTab from '@/components/community/tabs/FusionTab'
import ProfileTab from '@/components/community/tabs/ProfileTab'
import StewardRequestsAdmin from '@/components/community/StewardRequestsAdmin'
import type { Community } from '@/hooks/useCommunityData'
import type { StewardshipSection } from '@/lib/communityTabs'

interface Props {
  community: Community
  communityId: string
  currentUser: any
  isAdmin: boolean
  isAdminOrMod: boolean
  config: any
  settings: any
  stats: any
  loadingStats: boolean
  communityCollectives: any[]
  communityTrust: any
  loadingTrust: boolean
  networkMetrics: any
  communityRequests: any[]
  loadingRequests: boolean
  /** With `unasked`, a failed read keeps the community on screen, marked as outdated (Sprint 163). */
  refetchCommunity: (how?: { unasked?: boolean }) => Promise<void>
  /** The last such read failed, so what is shown may be old. */
  communityOutdated?: boolean
  refetchCommunityRequests: (status?: string) => Promise<void>
  refetchCommunityCollectives: () => Promise<void>
  /** Sprint 125: lets the provider-services switch refresh the config it just wrote. */
  refetchConfig: () => Promise<void>
  refetchSettings: () => Promise<void>
  /** False once the page has moved to another community or account; a save checks it before and after. */
  isCurrentVisit: () => boolean
  /** The section in the URL (Sprint 162), if it names one. The page owns it; this tab only asks for a change. */
  section?: StewardshipSection
  onSectionChange: (section: StewardshipSection) => void
  /** The split or fusion that the URL names, from a notice (Sprint 163). The page drops it with the section. */
  proposalId?: string
  /** Show this proposal, or without one the proposal the community has now. */
  onProposalChange?: (proposalId?: string) => void
}

type Section = StewardshipSection

/**
 * Sprint 89 / ADR-068 — Stewardship: where the community's management lives, one altitude below
 * the warm Home. Decisions/Split/Fusion are open to all members; the steward-request manager,
 * settings, and providers are admin-only. This is a *relocation* — it composes the existing
 * components under a warm sub-nav, it does not re-implement any management surface.
 */
export default function StewardshipTab({
  community, communityId, currentUser, isAdmin, isAdminOrMod,
  config, settings, stats, loadingStats, communityCollectives,
  communityTrust, loadingTrust, networkMetrics,
  communityRequests, loadingRequests,
  refetchCommunity, communityOutdated, refetchCommunityRequests, refetchCommunityCollectives, refetchConfig, refetchSettings,
  isCurrentVisit, section = 'decisions', onSectionChange, proposalId, onProposalChange,
}: Props) {
  // Members also see a section to read how its last vote ended, or a proposal that a notice links to.
  const showSplit = isAdmin || community.active_split_proposal != null || community.recent_split_proposal != null
    || (section === 'split' && proposalId !== undefined)
  const showFusion = isAdmin || community.active_fusion_proposal != null || community.recent_fusion_proposal != null
    || (section === 'fusion' && proposalId !== undefined)

  // Sub-sections available to this viewer, in display order. Everyone sees Decisions first.
  const sections: { key: Section; label: string; dot?: boolean }[] = [
    { key: 'decisions', label: 'Decisions' },
    ...(showSplit ? [{ key: 'split' as Section, label: 'Split', dot: community.active_split_proposal != null }] : []),
    ...(showFusion ? [{ key: 'fusion' as Section, label: 'Fusion', dot: community.active_fusion_proposal != null }] : []),
    ...(isAdminOrMod ? [{ key: 'requests' as Section, label: 'Steward requests' }] : []),
    ...(isAdmin ? [{ key: 'settings' as Section, label: 'Settings' }] : []),
    ...(isAdmin ? [{ key: 'providers' as Section, label: 'Providers' }] : []),
  ]

  // Fall back to Decisions if the chosen sub-section isn't available to this viewer (e.g. a member
  // deep-linked to an admin-only Settings section).
  // The URL keeps what was asked for, so the section opens if the viewer's role later allows it.
  const active = sections.some((s) => s.key === section) ? section : 'decisions'

  return (
    <div className="space-y-6">
      <nav className="flex flex-wrap gap-2" aria-label="Stewardship sections">
        {sections.map((s) => (
          <button
            key={s.key}
            onClick={() => { if (s.key !== active) onSectionChange(s.key) }}
            className={`px-3 py-1.5 rounded-full text-sm font-medium border transition ${
              active === s.key
                ? 'bg-primary text-white border-primary'
                : 'bg-surface text-text-muted border-border hover:border-primary'
            }`}
          >
            {s.label}
            {s.dot && <span className="ml-1 text-xs text-amber-500">●</span>}
          </button>
        ))}
      </nav>

      <div>
        {active === 'decisions' && (
          <GovernanceTab communityId={communityId} currentUserId={currentUser?.id ?? ''} />
        )}
        {active === 'split' && (
          <FissionTab
            community={community} currentUserId={currentUser?.id ?? ''} isAdmin={isAdmin} onRefresh={refetchCommunity}
            proposalId={proposalId} onProposalChange={onProposalChange}
          />
        )}
        {active === 'fusion' && (
          <FusionTab
            community={community} currentUserId={currentUser?.id ?? ''} isAdmin={isAdmin} onRefresh={refetchCommunity}
            proposalId={proposalId} onProposalChange={onProposalChange}
          />
        )}
        {active === 'requests' && isAdminOrMod && (
          <StewardRequestsAdmin
            communityRequests={communityRequests} loadingRequests={loadingRequests}
            loadingStats={loadingStats} stats={stats} communityTrust={communityTrust}
            loadingTrust={loadingTrust} networkMetrics={networkMetrics}
            community={community} communityId={communityId}
            isAdmin={isAdmin} isAdminOrMod={isAdminOrMod}
            refetchCommunityRequests={refetchCommunityRequests}
          />
        )}
        {active === 'settings' && isAdmin && (
          <ProfileTab
            section="settings"
            refetchCommunity={() => refetchCommunity({ unasked: true })} communityOutdated={communityOutdated}
            community={community} config={config} settings={settings} stats={stats}
            communityCollectives={communityCollectives} currentUser={currentUser}
            isAdmin={isAdmin} communityId={communityId}
            refetchCommunityCollectives={refetchCommunityCollectives}
            refetchConfig={refetchConfig}
            refetchSettings={refetchSettings}
            isCurrentVisit={isCurrentVisit}
          />
        )}
        {active === 'providers' && isAdmin && (
          <ProfileTab
            section="providers"
            community={community} config={config} settings={settings} stats={stats}
            communityCollectives={communityCollectives} currentUser={currentUser}
            isAdmin={isAdmin} communityId={communityId}
            refetchCommunityCollectives={refetchCommunityCollectives}
            refetchConfig={refetchConfig}
            refetchSettings={refetchSettings}
            isCurrentVisit={isCurrentVisit}
          />
        )}
      </div>
    </div>
  )
}
