import React, { useCallback, useEffect, useRef, useState } from 'react'
import { PROVIDER_SERVICE_TYPES, PROVIDER_SERVICE_TYPE_LABELS } from '@karmyq/shared/schemas/providers'
import { communityService, reputationService } from '@/lib/api'
import dynamic from 'next/dynamic'
import CommunityLinks from '@/components/community/CommunityLinks'
import CollectiveCardRich from '@/components/providers/CollectiveCardRich'
import CollectiveDiscoveryPanel from '@/components/providers/CollectiveDiscoveryPanel'
import JoinRuleFields from '@/components/community/JoinRuleFields'
import CommunityTrustQuestionnaire from '@/components/CommunityTrustQuestionnaire'
import TrustModelDiff from '@/components/TrustModelDiff'
import { REQUEST_TYPES } from '@/components/requests/RequestTypeSelector'
import type { Community, CommunitySettings } from '@/hooks/useCommunityData'
import type { CommunityConfig } from '@/types/community-config'
import { DEFAULT_KARMA_DECAY_DAYS } from '@/lib/decay-settings'
import { readStoredUser } from '@/lib/session'
import { useExclusiveWrite } from '@/lib/exclusiveWrites'
import { useLatestRead } from '@/hooks/useLatestRead'
import { CAP_ERROR, isSupportedCap, joinRuleOf, type JoinRule } from '@/lib/admission'

const CommunityConfigEditor = dynamic(() => import('@/components/CommunityConfigEditor'), {
  loading: () => <div className="card p-6 text-center text-text-muted animate-pulse">Loading editor...</div>,
  ssr: false,
})

interface Props {
  section: 'overview' | 'settings' | 'providers'
  community: Community
  config: CommunityConfig | null
  settings: CommunitySettings | null
  stats: any
  communityCollectives: any[]
  currentUser: any
  isAdmin: boolean
  communityId: string
  refetchCommunityCollectives: () => Promise<void>
  /** Reads the community again; it stays on screen, marked as outdated, when that fails. */
  refetchCommunity?: () => Promise<void>
  /** The last read of the community failed, so its join rule and cap may be old. */
  communityOutdated?: boolean
  refetchConfig?: () => Promise<void>
  refetchSettings?: () => Promise<void>
  /** False once the page has moved to another community or account (see useCommunityData). */
  isCurrentVisit: () => boolean
}

/** Saved values that are not in hand: what is on screen may be old or a guess, so nothing is written from it. */
function NotLoaded({ role, children, onRetry }: { role: 'alert' | 'status'; children: React.ReactNode; onRetry: () => unknown }) {
  return (
    <div role={role} className="border border-gray-200 rounded-lg p-4 text-sm text-text-muted flex items-center justify-between gap-4">
      <span>{children}</span>
      <button type="button" onClick={() => onRetry()} className="font-medium underline shrink-0">Try again</button>
    </div>
  )
}

function TrustEvolutionSection({ communityId, saving, finished, save }: {
  communityId: string
  /** Grows with every save that ends, this section's or another panel's: what was read before it may be old. */
  finished: number
  /** A save of any of this community's settings is under way. */
  saving: boolean
  save: (change: { write: () => Promise<unknown>; reload: () => unknown; failed: string }) => Promise<void>
}) {
  const [evolutionSummary, setEvolutionSummary] = useState<any>(null)

  // What the server says, or null until it has said it: a failed read is not "off", so there is nothing to switch.
  const { value: status, fresh, failed: loadFailed, reload: loadStatus, amend } = useLatestRead<any>(
    useCallback(async () => {
      const { data } = await reputationService.getCommunityEvolutionStatus(communityId)
      if (typeof data?.community_evolution_enabled !== 'boolean') throw new Error('No status in the answer')
      return data
    }, [communityId]),
    finished,
  )

  useEffect(() => {
    reputationService.getCommunityEvolutionSummary(communityId)
      .then((res: any) => setEvolutionSummary(res))
      .catch(() => {})
  }, [communityId])

  const notLoaded = loadFailed && (
    <div className="mt-4">
      <NotLoaded role="alert" onRetry={loadStatus}>Whether trust evolution is on for this community could not be loaded.</NotLoaded>
    </div>
  )
  if (!status) return notLoaded || <div className="text-sm text-gray-400">Loading evolution settings…</div>

  const handleToggle = () => {
    const community_evolution_enabled = !status.community_evolution_enabled
    return save({
      write: () => reputationService.updateCommunityEvolution(communityId, { community_evolution_enabled }),
      reload: () => amend((prev) => ({ ...prev, community_evolution_enabled })),
      failed: 'Failed to save trust evolution',
    })
  }

  const { community_evolution_enabled, cross_community_prior, opted_in_rate } = status

  return (
    <>
    {notLoaded}
    <div className="border border-gray-200 rounded-lg p-4 mt-4">
      <h3 className="font-semibold mb-2">Trust Model Evolution</h3>
      <p className="text-sm text-gray-500 mb-3">
        When enabled, members who opt in have their trust parameters calibrate automatically based on experience.
      </p>
      <div className="flex justify-between items-center mb-3">
        <span className="text-sm">Community Trust Evolution</span>
        <button
          onClick={handleToggle}
          disabled={saving || !fresh}
          className={`px-3 py-1 rounded text-sm font-medium disabled:opacity-50 ${
            community_evolution_enabled ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-600'
          }`}
        >
          {community_evolution_enabled ? 'Enabled' : 'Disabled'}
        </button>
      </div>
      {opted_in_rate && (
        <div className="text-xs text-gray-500">
          {opted_in_rate.opted_in} of {opted_in_rate.total} members have enabled personal evolution
        </div>
      )}
      {cross_community_prior !== undefined && (
        <div className="text-xs text-gray-500 mt-1">
          Community cross-community trust calibration: {(cross_community_prior * 100).toFixed(0)}
        </div>
      )}
      {evolutionSummary?.first_evolution_at && (
        <div className="mt-3 border-t pt-3 space-y-1">
          <p className="text-xs text-gray-600">
            {evolutionSummary.evolved_parameter_count} parameter{evolutionSummary.evolved_parameter_count !== 1 ? 's' : ''} evolved
            since {new Date(evolutionSummary.first_evolution_at).toLocaleDateString()}
          </p>
          <p className="text-xs text-gray-400">
            Last cycle: {evolutionSummary.last_contributing_member_count} contributing members
          </p>
        </div>
      )}
      {!community_evolution_enabled && (
        <p className="text-xs text-amber-600 mt-2">Community evolution is paused. Existing config is unchanged.</p>
      )}
    </div>
    </>
  )
}

/**
 * A form's values after a reload: what the server has now, plus the fields edited since `base` (what the form was
 * last filled from) and not yet saved. Both forms on the Settings page reload after either saves (Sprint 162).
 */
function keepEdits<T extends { community_id?: string }>(edited: T | null, base: T | null, loaded: T): T {
  if (!edited || !base || base.community_id !== loaded.community_id) return loaded
  return { ...loaded, ...unsavedFields(edited, base) }
}

/** The fields someone changed since the form was filled: all that a save sends, so it can't put back an old value. */
function unsavedFields<T extends object>(edited: T, base: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(edited).filter(([k, value]) => JSON.stringify(value) !== JSON.stringify(base[k as keyof T])),
  ) as Partial<T>
}

type ProviderConfig = Required<Pick<CommunityConfig,
  'provider_services_enabled' | 'provider_min_personal_trust_score' | 'provider_services_list'>> & { community_id?: string }

/** `??` (not `||`) on the floor: 0 is a meaningful value and must not fall through to a default. */
const providerConfigOf = (config: CommunityConfig): ProviderConfig => ({
  community_id: config.community_id,
  provider_services_enabled: config.provider_services_enabled ?? false,
  provider_min_personal_trust_score: config.provider_min_personal_trust_score ?? 0,
  provider_services_list: config.provider_services_list ?? [],
})

/** The founder's join rule and cap, which belong to the community: they are here with or without a configuration. */
type JoinForm = JoinRule & { community_id?: string }
const joinFormOf = (community: Community): JoinForm => ({ community_id: community.id, ...joinRuleOf(community) })

export default function ProfileTab({
  section, community, config, settings, stats, communityCollectives,
  currentUser, isAdmin, communityId,
  refetchCommunityCollectives, refetchCommunity, communityOutdated = false, refetchConfig, refetchSettings, isCurrentVisit,
}: Props) {
  const [joinForm, setJoinForm] = useState<JoinForm>(() => joinFormOf(community))
  const [editedConfig, setEditedConfig] = useState<CommunityConfig | null>(null)
  const [configErrors, setConfigErrors] = useState<Record<string, string>>({})
  const [editedSettings, setEditedSettings] = useState<CommunitySettings | null>(null)
  const [showAdvancedSettings, setShowAdvancedSettings] = useState(false)
  const [showQuestionnaire, setShowQuestionnaire] = useState(false)
  const [showDiff, setShowDiff] = useState(false)
  const [proposedConfig, setProposedConfig] = useState<Partial<CommunityConfig> | null>(null)
  const [providerConfig, setProviderConfig] = useState<ProviderConfig | null>(null)

  // One lock for every save here, from the write to the end of its reload: the forms share the decay values, and all
  // but the lifetimes share one row.
  const { busy: saving, finished, run } = useExclusiveWrite('settings', currentUser?.id ?? '', communityId, isCurrentVisit)

  // Did the page's last read of each succeed? After one that failed, a draft stays on screen but can't be changed or
  // saved: it was filled from values that may be old by now.
  const configRead = config !== null
  const settingsRead = settings?.community_id === communityId

  // What each form was last filled from, or last saved: a field that differs from it is an unsaved edit.
  const joinBase = useRef<JoinForm>(joinForm)
  const configBase = useRef<CommunityConfig | null>(null)
  const settingsBase = useRef<CommunitySettings | null>(null)
  const providerBase = useRef<ProviderConfig | null>(null)

  // Sync form state when server data arrives
  useEffect(() => {
    const base = joinBase.current
    const loaded = joinFormOf(community)
    joinBase.current = loaded
    setJoinForm((edited) => keepEdits(edited, base, loaded))
  }, [community])
  useEffect(() => {
    if (!config) return
    const base = configBase.current
    configBase.current = config
    setEditedConfig((edited) => keepEdits(edited, base, config))
  }, [config])
  /*
   * Sprint 125: providerConfig had NO such sync. It started as {enabled: false, floor: 0, list: []} and stayed there,
   * so the provider form always showed "off" no matter what was saved, and pressing Save wrote those defaults back,
   * silently switching off a community's provider layer just for opening the tab. Sprint 162: there is no draft at all
   * until the saved values have arrived to fill it, so there is nothing to change or to save before then.
   */
  useEffect(() => {
    if (!config) return
    const base = providerBase.current
    const loaded = providerConfigOf(config)
    providerBase.current = loaded
    setProviderConfig((edited) => keepEdits(edited, base, loaded))
  }, [config])
  useEffect(() => {
    if (!settings) return
    const base = settingsBase.current
    if (base?.community_id && !settings.community_id) return // a failed reload: the draft outlasts the defaults
    settingsBase.current = settings
    setEditedSettings((edited) => keepEdits(edited, base, settings))
  }, [settings])

  const validateConfig = (cfg: CommunityConfig): Record<string, string> => {
    const errors: Record<string, string> = {}
    const weightSum = cfg.trust_depth_weight + cfg.trust_breadth_weight
    if (Math.abs(weightSum - 1.0) > 0.01) errors.trust_weights = `Weights sum to ${weightSum.toFixed(2)}, must equal 1.0`
    const names = cfg.enabled_request_types.map(t => t.name)
    if (new Set(names).size !== names.length) errors.request_types = 'Request type names must be unique'
    return errors
  }

  /**
   * The one way this tab writes (Sprint 162). `loadedFor` is the community the edited values came from: values
   * loaded for another community, or defaults shown because the real ones could not be read, are never written.
   * By the time the write answers, this section may be closed or the page may show another community or account: then
   * a success is silent (the page reads the values again), and a failure is still reported to the same account, by
   * community name.
   */
  const save = async (
    { loadedFor, write, reload, saved, failed }: {
      loadedFor: string | undefined
      write: () => Promise<unknown>
      reload: () => unknown
      saved?: string
      failed: string
    },
  ) => {
    if (loadedFor !== communityId || !isCurrentVisit()) {
      alert("This community's saved values couldn't be read, or it has none yet, so nothing was saved. Reload the page and try again.")
      return
    }
    await run({
      write,
      done: async (onScreen) => {
        await reload()
        if (saved && onScreen()) alert(saved)
      },
      failed: (err, onScreen) => {
        const reason = err.response?.data?.message || failed
        if (onScreen) alert(reason)
        else if (readStoredUser()?.id === currentUser?.id) alert(`${community.name}: ${reason}`)
      },
    })
  }

  /** Save what changed in one form since it was filled. With nothing changed there is nothing to send. */
  const saveForm = async <T extends { community_id?: string }>(
    { edited, base, rebase, read, write, ...rest }: {
      edited: T
      /** The page's last read of these values succeeded. */
      read: boolean
      /** What the form was last filled from, and how to make what was just saved its new base. */
      base: T | null
      rebase: () => void
      write: (changes: Partial<T>) => Promise<unknown>
      reload: () => unknown
      saved: string
      failed: string
    },
  ) => {
    const changes = read && base && unsavedFields(edited, base)
    if (changes && edited.community_id === communityId && Object.keys(changes).length === 0) {
      alert('Nothing has changed since this was last saved.')
      return
    }
    await save({
      ...rest,
      loadedFor: changes ? edited.community_id : undefined,
      write: () => write(changes as Partial<T>),
      reload: () => {
        rebase()
        return rest.reload()
      },
    })
  }
  // Both decay values are in both forms, so either save refreshes both.
  const reloadBoth = () => Promise.all([refetchConfig?.(), refetchSettings?.()])

  /**
   * The founder's one Save, in one request, so that all of it is stored or none (Sprint 163). A community may have no
   * configuration, and then its join rule and cap are all there is to change.
   */
  const handleSaveConfig = async () => {
    if (!currentUser) return
    const draft = configRead ? editedConfig : null
    const errors = draft ? validateConfig(draft) : {}
    // A limit from before the 1 to 150 range stays until someone changes it.
    if (joinForm.member_cap !== joinBase.current.member_cap && !isSupportedCap(joinForm.member_cap)) errors.member_cap = CAP_ERROR
    if (Object.keys(errors).length > 0) { setConfigErrors(errors); alert('Please fix validation errors before saving'); return }
    // The configuration carries copies of the join rule and cap: the community's own win. Both forms have to be this
    // community's.
    const community_id = draft ? draft.community_id : joinForm.community_id
    await saveForm<{ community_id?: string }>({
      edited: { ...draft, ...joinForm, community_id },
      base: { ...(draft && configBase.current), ...joinBase.current, community_id },
      rebase: () => {
        joinBase.current = joinForm
        if (draft) configBase.current = draft
      },
      read: !communityOutdated,
      write: (changes) => communityService.updateConfig(communityId, changes),
      reload: () => { setConfigErrors({}); return Promise.all([refetchCommunity?.(), reloadBoth()]) },
      saved: 'Configuration saved successfully!',
      failed: 'Failed to save configuration',
    })
  }

  const handleSaveSettings = async () => {
    if (!currentUser || !isAdmin || !editedSettings) return
    await saveForm({
      edited: editedSettings,
      base: settingsBase.current,
      rebase: () => { settingsBase.current = editedSettings },
      read: settingsRead,
      write: (changes) => communityService.updateSettings(communityId, changes),
      reload: reloadBoth,
      saved: 'Settings saved successfully!',
      failed: 'Failed to save settings',
    })
  }

  // Re-read the config so the member-facing Providers section on Home appears (or disappears) immediately.
  // Without this the page keeps the config it fetched on mount, and an admin who just enabled provider services
  // sees no change until a full reload — which reads as "the switch does nothing".
  const handleSaveProviderConfig = async () => {
    if (!providerConfig) return
    await saveForm({
      edited: providerConfig,
      base: providerBase.current,
      rebase: () => { providerBase.current = providerConfig },
      read: configRead,
      write: (changes) => communityService.updateConfig(communityId, changes),
      reload: () => refetchConfig?.(),
      saved: 'Provider settings saved',
      failed: 'Failed to save',
    })
  }

  const joinRule = joinRuleOf(community)

  // ---- Overview Section ----
  if (section === 'overview') {
    return (
      <div>
        <h3 className="text-xl font-semibold mb-4">About this Community</h3>
        <p className="text-text-muted mb-6">{community.description || 'No description provided.'}</p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
          <div className="bg-primary-light rounded-lg p-4">
            <div className="text-3xl font-bold text-primary">{community.current_members}</div>
            <div className="text-sm text-text-muted">Members</div>
          </div>
          <div className="bg-accent-light rounded-lg p-4">
            <div className="text-3xl font-bold text-accent">{stats?.requests?.open_requests ?? '—'}</div>
            <div className="text-sm text-text-muted">Active Requests</div>
          </div>
          <div className="bg-success-light rounded-lg p-4">
            <div className="text-3xl font-bold text-success">{stats?.matches?.completed_matches ?? '—'}</div>
            <div className="text-sm text-text-muted">Total Exchanges</div>
          </div>
          <div className="bg-surface-raised rounded-lg p-4 border border-border">
            <div className="text-3xl font-bold">{stats?.matches?.matches_completed_this_week ?? '—'}</div>
            <div className="text-sm text-text-muted">This Week</div>
          </div>
        </div>

        {stats && (() => {
          const completionsWeek = stats.matches?.matches_completed_this_week || 0
          const openRequests = stats.requests?.open_requests || 0
          const totalCompletions = stats.matches?.completed_matches || 0
          let label: string, color: string, bg: string, description: string
          if (completionsWeek >= 3 || openRequests >= 5) {
            label = 'Thriving'; color = 'text-success'; bg = 'bg-success-light border-success/30'
            description = 'This community is highly active with regular exchanges.'
          } else if (completionsWeek >= 1 || openRequests >= 2) {
            label = 'Active'; color = 'text-primary'; bg = 'bg-primary-light border-primary/20'
            description = 'Members are helping each other regularly.'
          } else if (totalCompletions >= 1) {
            label = 'Growing'; color = 'text-accent'; bg = 'bg-accent-light border-accent/20'
            description = 'This community has completed exchanges and is building momentum.'
          } else {
            label = 'Getting Started'; color = 'text-text-muted'; bg = 'bg-surface-raised border-border'
            description = 'New community — be one of the first to post a request.'
          }
          return (
            <div className={`rounded-lg border p-3 mb-6 flex items-center gap-3 ${bg}`}>
              <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border border-current whitespace-nowrap ${color}`}>{label}</span>
              <p className="text-sm text-text-muted">{description}</p>
            </div>
          )
        })()}

        {config && (
          <div className="mt-8">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-semibold">How This Community Works</h3>
            </div>
            <div className="grid md:grid-cols-2 gap-6">
              <div className="bg-gradient-to-br from-yellow-50 to-amber-50 border border-yellow-200 rounded-lg p-5">
                <h4 className="font-semibold text-text mb-3 flex items-center gap-2">
                  <span className="text-xl">💎</span> Karma Mechanics
                </h4>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-text-muted">Karma Split:</span>
                    <span className="font-medium text-text">{config.karma_split_helper}% helper / {config.karma_split_requestor}% requestor</span>
                  </div>
                  {config.karma_decay_half_life_days > 0 && (
                    <div className="flex justify-between">
                      <span className="text-text-muted">Karma Decay:</span>
                      <span className="font-medium text-text">{config.karma_decay_half_life_days} day half-life</span>
                    </div>
                  )}
                  {config.karma_decay_half_life_days === 0 && (
                    <div className="text-xs text-text-muted mt-1">✓ Karma is bankable (no decay)</div>
                  )}
                </div>
              </div>
              <div className="bg-gradient-to-br from-primary-light to-accent-light border border-primary-medium rounded-lg p-5">
                <h4 className="font-semibold text-text mb-3 flex items-center gap-2">
                  <span className="text-xl">🤝</span> Trust Mechanics
                </h4>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-text-muted">Trust Model:</span>
                    <span className="font-medium text-text">
                      {config.trust_depth_weight > 0.6 ? 'Depth-focused' : config.trust_breadth_weight > 0.6 ? 'Breadth-focused' : 'Balanced'}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs text-text-muted">
                    <span>{Math.round(config.trust_depth_weight * 100)}% depth</span>
                    <span>{Math.round(config.trust_breadth_weight * 100)}% breadth</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-text-muted">Bond fade time:</span>
                    <span className="font-medium text-text">{config.trust_decay_half_life_days} days</span>
                  </div>
                </div>
              </div>
              <div className="bg-gradient-to-br from-accent-light to-karmyq-brown-50 border border-accent rounded-lg p-5">
                <h4 className="font-semibold text-text mb-3 flex items-center gap-2">
                  <span className="text-xl">📋</span> Request Types
                </h4>
                {(() => {
                  const validNames = new Set<string>(REQUEST_TYPES.map((t) => t.value as string))
                  const filtered = config.enabled_request_types.filter((rt) => validNames.has(rt.name as string))
                  const normalizedEnabled = filtered.length > 0 ? filtered : REQUEST_TYPES.map((t) => ({ name: t.value as string, karma_multiplier: 1.0 }))
                  return (
                    <div className="grid grid-cols-2 gap-2">
                      {REQUEST_TYPES.map((type) => {
                        const match = normalizedEnabled.find((rt) => rt.name === (type.value as string))
                        const enabled = !!match
                        return (
                          <div key={type.value} className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-colors ${enabled ? 'border-primary bg-primary-light text-text' : 'border-border bg-surface text-text-subtle opacity-50'}`}>
                            <span>{type.icon}</span>
                            <span className="font-medium">{type.label}</span>
                            {enabled && match!.karma_multiplier !== 1.0 && <span className="ml-auto text-xs text-primary font-semibold">×{match!.karma_multiplier}</span>}
                            {!enabled && <span className="ml-auto text-xs text-text-subtle">off</span>}
                          </div>
                        )
                      })}
                    </div>
                  )
                })()}
              </div>
              <div className="bg-gradient-to-br from-karmyq-green-50 to-karmyq-green-100 border border-success rounded-lg p-5">
                <h4 className="font-semibold text-text mb-3 flex items-center gap-2">
                  <span className="text-xl">📜</span> Community Rules
                </h4>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-text-muted">Size Limit:</span>
                    <span className="font-medium text-text">{community.current_members} / {community.max_members ?? 'none set'} members</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-text-muted">Visibility:</span>
                    <span className="font-medium text-text">
                      {config.visibility_mode === 'public' ? '👁️ Public' : config.visibility_mode === 'members_only' ? '🔒 Members Only' : '🔓 Hybrid'}
                    </span>
                  </div>
                  {joinRule.join_approval_required && <div className="text-xs text-text-muted">✓ Join approval required</div>}
                </div>
              </div>
            </div>
            {config.template_source && (
              <div className="mt-4 bg-primary-light border border-primary-medium rounded-lg p-4">
                <p className="text-sm text-primary-dark"><strong>Based on Template:</strong> {config.template_source}</p>
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  const configNotLoaded = (
    <NotLoaded role="status" onRetry={() => refetchConfig?.()}>
      This community&rsquo;s configuration hasn&rsquo;t loaded, or it has none yet, so it can&rsquo;t be changed here.
    </NotLoaded>
  )
  const isFounder = !!currentUser && community.creator_id === currentUser.id

  /** Put a proposal into the forms, each setting where it lives. Nothing is stored until the founder saves. */
  const applyProposal = ({ join_approval_required, member_cap, ...rest }: Partial<CommunityConfig>) => {
    setJoinForm((form) => ({
      ...form,
      join_approval_required: join_approval_required ?? form.join_approval_required,
      member_cap: member_cap ?? form.member_cap,
    }))
    setEditedConfig((prev) => prev && { ...prev, ...rest })
    setShowDiff(false)
    setProposedConfig(null)
  }
  const editProvider = (change: Partial<ProviderConfig>) => setProviderConfig((draft) => draft && { ...draft, ...change })

  // ---- Providers Section ----
  if (section === 'providers') {
    return (
      <div className="space-y-6">
        <h3 className="text-xl font-semibold mb-2">Service Provider Settings</h3>
        {!providerConfig ? (
          configNotLoaded
        ) : (
        <>
        {!configRead && configNotLoaded}
        <fieldset disabled={!configRead} className="bg-surface rounded-lg p-5 space-y-4 border border-border">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-text">Enable provider services</p>
              <p className="text-xs text-text-muted mt-0.5">
                Adds a Providers section to this community&rsquo;s Home for every member. It lists
                members who registered a provider profile and meet the two conditions below.
                Turning this off hides the section entirely; it does not delete anyone&rsquo;s
                profile, and they stay listed in the platform-wide directory.
              </p>
            </div>
            <button
              type="button"
              onClick={() => editProvider({ provider_services_enabled: !providerConfig.provider_services_enabled })}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${providerConfig.provider_services_enabled ? 'bg-primary' : 'bg-gray-300'}`}
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${providerConfig.provider_services_enabled ? 'translate-x-6' : 'translate-x-1'}`} />
            </button>
          </div>
          {providerConfig.provider_services_enabled && (
            <div>
              <label className="block text-sm font-medium text-text mb-1">
                Minimum personal trust score to appear ({providerConfig.provider_min_personal_trust_score})
              </label>
              <input
                type="range" min={0} max={100}
                value={providerConfig.provider_min_personal_trust_score}
                onChange={e => editProvider({ provider_min_personal_trust_score: parseInt(e.target.value, 10) })}
                className="w-full"
              />
              <div className="flex justify-between text-xs text-text-subtle mt-1">
                <span>0 (all providers)</span>
                <span>100 (highly trusted only)</span>
              </div>
              <p className="text-xs text-text-muted mt-1">
                This is a member&rsquo;s <strong>personal standing in this community</strong>, not
                their provider rating. Someone with no standing here yet counts as 0, so any value
                above 0 hides brand-new members until they build a track record.
              </p>
            </div>
          )}
          {providerConfig.provider_services_enabled && (
            <div>
              <label className="block text-sm font-medium text-text mb-1">Service types allowed</label>
              <p className="text-xs text-text-muted mb-2">
                {providerConfig.provider_services_list.length === 0
                  ? 'No restriction — every service type is allowed here.'
                  : `Only these ${providerConfig.provider_services_list.length} type(s) appear in this community.`}
              </p>
              <div className="flex flex-wrap gap-2">
                {PROVIDER_SERVICE_TYPES.map(type => {
                  const selected = providerConfig.provider_services_list.includes(type)
                  return (
                    <button
                      key={type}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => editProvider({
                        provider_services_list: selected
                          ? providerConfig.provider_services_list.filter(t => t !== type)
                          : [...providerConfig.provider_services_list, type],
                      })}
                      className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
                        selected
                          ? 'bg-primary text-white border-primary'
                          : 'bg-surface text-text border-border'
                      }`}
                    >
                      {PROVIDER_SERVICE_TYPE_LABELS[type] ?? type}
                    </button>
                  )
                })}
              </div>
              {providerConfig.provider_services_list.length > 0 && (
                <button
                  type="button"
                  className="text-xs text-text-muted underline mt-2"
                  onClick={() => editProvider({ provider_services_list: [] })}
                >
                  Clear restriction (allow all types)
                </button>
              )}
            </div>
          )}
          {isAdmin && (
            <button
              disabled={saving}
              onClick={handleSaveProviderConfig}
              className="bg-primary text-white rounded-lg px-4 py-2 text-sm font-medium hover:bg-primary-dark transition disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save provider settings'}
            </button>
          )}
        </fieldset>
        </>
        )}
        <div>
          <h4 className="text-base font-semibold text-text mb-3">Collectives serving this community</h4>
          {communityCollectives.length === 0 ? (
            <p className="text-sm text-text-muted">No collectives linked yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {communityCollectives.map((c: any) => <CollectiveCardRich key={c.id} collective={c} />)}
            </div>
          )}
          {isAdmin && (
            <div className="mt-4">
              <CollectiveDiscoveryPanel communityId={communityId} onLinked={refetchCommunityCollectives} />
            </div>
          )}
        </div>
      </div>
    )
  }

  // ---- Settings Section ----
  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-semibold text-text mb-4">Community Settings</h2>
        <div className="bg-surface border border-border rounded-lg p-4 mb-4 grid grid-cols-2 gap-4 text-sm">
          <div><span className="font-medium text-text-muted">Join approval:</span>{' '}<span className="text-text">{joinRule.join_approval_required ? 'Required' : 'Open'}</span></div>
          <div><span className="font-medium text-text-muted">Member cap:</span>{' '}<span className="text-text">{joinRule.member_cap ?? 'None set'}</span></div>
          {config && (
            <>
              <div><span className="font-medium text-text-muted">Karma split (helper):</span>{' '}<span className="text-text">{config.karma_split_helper ?? 'default'}%</span></div>
              <div><span className="font-medium text-text-muted">Visibility:</span>{' '}<span className="text-text">{config.visibility_mode ?? 'default'}</span></div>
            </>
          )}
        </div>
        {isFounder && (
          <div className="border border-border rounded-lg p-4 mb-6">
            <h3 className="text-lg font-semibold text-text mb-4">Who can join</h3>
            <JoinRuleFields
              value={joinForm}
              onChange={(change) => { setJoinForm((form) => ({ ...form, ...change })); setConfigErrors({}) }}
              disabled={communityOutdated}
              savedCap={joinRule.member_cap}
              capError={configErrors.member_cap}
            />
          </div>
        )}
        {!configRead && configNotLoaded}
        {config && (
          <div>
            <p className="text-text-muted mb-6">
              {isFounder
                ? 'Configure trust, karma, and coordination mechanics for your community.'
                : 'View the configuration that defines how trust, karma, and coordination work in this community.'}
            </p>
            {isFounder && !showQuestionnaire && !showDiff && (
              <div className="mb-6 flex items-center justify-between rounded-lg border border-border bg-surface p-4">
                <div>
                  <p className="font-medium text-text text-sm">Revisit your trust model</p>
                  <p className="text-xs text-text-muted mt-0.5">Answer a few questions and see what the system would propose based on how your community has evolved.</p>
                </div>
                <button
                  onClick={() => { setShowQuestionnaire(true); setShowDiff(false); setProposedConfig(null) }}
                  className="ml-4 flex-shrink-0 px-4 py-2 text-sm bg-primary text-white rounded hover:bg-primary-dark font-medium"
                >
                  Revisit
                </button>
              </div>
            )}
            {isFounder && showQuestionnaire && (
              <div className="mb-6 rounded-lg border border-border bg-surface p-6">
                <CommunityTrustQuestionnaire
                  mode="revisit"
                  onComplete={(inferred) => { setProposedConfig(inferred); setShowQuestionnaire(false); setShowDiff(true) }}
                  onBack={() => setShowQuestionnaire(false)}
                />
              </div>
            )}
            {isFounder && showDiff && proposedConfig && editedConfig && (
              <div className="mb-6">
                <TrustModelDiff
                  current={{ ...editedConfig, ...joinForm, member_cap: joinForm.member_cap ?? 0 }}
                  proposed={proposedConfig}
                  onApplyAll={() => applyProposal(proposedConfig)}
                  onApplySelective={(fields) => applyProposal(Object.fromEntries(fields.map((f) => [f, proposedConfig[f]])))}
                  onDiscard={() => { setShowDiff(false); setProposedConfig(null) }}
                />
              </div>
            )}
            {isFounder && editedConfig ? (
              <>
                <CommunityConfigEditor
                  config={editedConfig}
                  onChange={(changed) => { setEditedConfig((form) => form && { ...form, ...changed }); setConfigErrors({}) }}
                  errors={configErrors}
                />
                <div className="mt-8 space-y-4">
                  <h3 className="text-base font-semibold text-text">Feed Signal Weights</h3>
                  <p className="text-sm text-text-muted">These weights shape which requests appear first in members&apos; feeds. Values are normalized automatically.</p>
                  {([
                    { field: 'feed_weight_skill_match', label: 'Skill Match' },
                    { field: 'feed_weight_trust_distance', label: 'Trust Distance' },
                    { field: 'feed_weight_community_relevance', label: 'Community Relevance' },
                    { field: 'feed_weight_urgency', label: 'Urgency' },
                    { field: 'feed_weight_requester_trust', label: 'Requester Trust' },
                    { field: 'feed_weight_prior_interaction', label: 'Prior Interaction' },
                    { field: 'feed_weight_recency', label: 'Recency' },
                  ] as Array<{ field: keyof CommunityConfig; label: string }>).map(({ field, label }) => (
                    <div key={field}>
                      <label className="text-sm font-medium text-text">{label}</label>
                      <div className="flex items-center gap-3 mt-1">
                        <input
                          type="range" min="0" max="1" step="0.05"
                          value={(editedConfig as any)[field] ?? 0}
                          onChange={e => setEditedConfig(prev => prev ? { ...prev, [field]: parseFloat(e.target.value) } : prev)}
                          className="flex-1"
                        />
                        <span className="text-sm text-text-muted w-10 text-right">{((editedConfig as any)[field] ?? 0).toFixed(2)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <CommunityConfigEditor config={config} onChange={() => {}} readOnly={true} errors={{}} />
            )}
            {config.template_source && (
              <div className="mt-6 mb-6 bg-primary-light border border-primary-medium rounded-lg p-4">
                <p className="text-sm text-primary-dark"><strong>Template:</strong> This community was created using the &quot;{config.template_source}&quot; template.</p>
              </div>
            )}
          </div>
        )}
      </div>

      {isFounder && (
        <div className="flex justify-end gap-3 pt-6 border-t">
          <button
            onClick={() => { setJoinForm(joinFormOf(community)); setEditedConfig(config); setConfigErrors({}) }}
            className="px-6 py-2 bg-gray-200 text-text-muted rounded hover:bg-gray-300"
          >
            Reset
          </button>
          <button
            onClick={handleSaveConfig}
            disabled={saving || communityOutdated}
            className="px-6 py-2 bg-primary text-white rounded hover:bg-primary-dark disabled:bg-primary-medium"
          >
            {saving ? 'Saving...' : 'Save Configuration'}
          </button>
        </div>
      )}

      <hr className="border-border" />

      <div>
        <h2 className="text-xl font-semibold text-text mb-4">Linked Communities</h2>
        <CommunityLinks communityId={community.id} isAdmin={isAdmin} />
      </div>

      <hr className="border-border" />

      <div>
        <h2 className="text-xl font-semibold text-text mb-2">Trust Configuration</h2>
        {isAdmin && <TrustEvolutionSection key={communityId} communityId={communityId} saving={saving} finished={finished} save={(change) => save({ loadedFor: communityId, ...change })} />}
      </div>

      <hr className="border-border" />

      {isAdmin && <div>
        <button
          onClick={() => setShowAdvancedSettings(v => !v)}
          className="flex items-center gap-2 text-sm font-medium text-text-muted hover:text-text"
        >
          <span>{showAdvancedSettings ? '▾' : '▸'}</span>
          <span>Advanced</span>
        </button>
        {showAdvancedSettings && editedSettings && (
          <div className="mt-4 space-y-4">
            <fieldset disabled={!settingsRead} className="space-y-4">
              <div className="bg-surface rounded-lg p-6">
                <h4 className="font-semibold text-lg mb-4">Data Retention (TTL)</h4>
                <div className="grid md:grid-cols-2 gap-4">
                  {([
                    ['request_ttl_days', 'Help Requests (days)'],
                    ['offer_ttl_days', 'Help Offers (days)'],
                    ['notification_ttl_days', 'Notifications (days)'],
                    ['message_ttl_days', 'Messages (days)'],
                  ] as const).map(([field, label]) => (
                    <div key={field}>
                      <label htmlFor={field} className="block text-sm font-medium text-text-muted mb-1">{label}</label>
                      <input
                        id={field}
                        type="number"
                        value={editedSettings[field]}
                        onChange={(e) => setEditedSettings({ ...editedSettings, [field]: parseInt(e.target.value) || 60 })}
                        className="w-full px-4 py-2 border border-border rounded"
                        min="1" max="365"
                      />
                    </div>
                  ))}
                </div>
              </div>
              <div className="bg-surface rounded-lg p-6">
                <h4 className="font-semibold text-lg mb-4">Reputation Decay</h4>
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox" id="karma_decay"
                      checked={editedSettings.karma_decay_half_life_days > 0}
                      onChange={(e) => setEditedSettings({
                        ...editedSettings, karma_decay_half_life_days: e.target.checked ? DEFAULT_KARMA_DECAY_DAYS : 0,
                      })}
                      className="w-5 h-5 rounded"
                    />
                    <label htmlFor="karma_decay" className="font-medium">Enable karma decay</label>
                  </div>
                  {editedSettings.karma_decay_half_life_days > 0 ? (
                    <div className="ml-8">
                      <label htmlFor="karma_decay_days" className="block text-sm font-medium text-text-muted mb-1">Karma half-life (days)</label>
                      <input
                        id="karma_decay_days"
                        type="number"
                        value={editedSettings.karma_decay_half_life_days}
                        onChange={(e) => setEditedSettings({ ...editedSettings, karma_decay_half_life_days: Number(e.target.value) || 1 })}
                        className="w-32 px-4 py-2 border border-border rounded"
                        min="1" max="365"
                      />
                    </div>
                  ) : <p>No decay</p>}
                  <div>
                    <label htmlFor="bond_fade_days" className="block text-sm font-medium text-text-muted mb-1">Bond fade time (days)</label>
                    <input id="bond_fade_days" type="number" min="30" max="365"
                      className="w-32 px-4 py-2 border border-border rounded"
                      value={editedSettings.trust_decay_half_life_days}
                      onChange={(e) => setEditedSettings({ ...editedSettings, trust_decay_half_life_days: Number(e.target.value) })}
                    />
                  </div>
                </div>
              </div>
            </fieldset>
            {!settingsRead && (
              <NotLoaded role="status" onRetry={() => refetchSettings?.()}>
                This community&rsquo;s saved values could not be loaded{editedSettings.community_id ? '' : ', so these are the platform defaults'}. They can&rsquo;t be changed until they are.
              </NotLoaded>
            )}
            <div className="flex justify-end gap-3">
              <button onClick={() => setEditedSettings(settings)} disabled={!settingsRead} className="px-6 py-2 bg-gray-200 text-text-muted rounded hover:bg-gray-300">Reset</button>
              <button onClick={handleSaveSettings} disabled={saving || !settingsRead} className="px-6 py-2 bg-primary text-white rounded hover:bg-primary-dark disabled:bg-primary-medium">
                {saving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </div>
        )}
      </div>}
    </div>
  )
}
