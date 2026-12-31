/**
 * Sprint 89 / ADR-068 — the community page's warm four-tab model and the single deep-link resolver.
 *
 * The page collapsed ~10 legacy tabs (overview/people/requests/providers/settings/activities/trust/
 * governance/fission/fusion + aliases) into four warm tabs (+ a group-only Activities). This is the
 * ONE place that maps any legacy `?tab=` value into the new model so that no old link 404s or dead-
 * ends. Both the page AND the redirect test import this — never copy the map.
 */

export type CommunityTab = 'home' | 'people' | 'connected' | 'stewardship' | 'activities' | 'inventory'

/** The canonical tab set, in display order (Activities is rendered group-only by the page). */
export const VALID_TABS: CommunityTab[] = ['home', 'people', 'connected', 'stewardship', 'activities', 'inventory']

/**
 * Every legacy alias → its warm-model home. Canonical tabs map to themselves. Anything unknown
 * (or undefined) falls back to Home — the default surface for every role.
 */
const TAB_ALIASES: Record<string, CommunityTab> = {
  // Home (the warm member feed — was the admin-gated `requests`/`overview`)
  home: 'home',
  overview: 'home',
  requests: 'home',
  // People (members list + norms + admin member management)
  people: 'people',
  manage: 'people',
  pending: 'people',
  members: 'people',
  norms: 'people',
  // How we're connected (community trust graph)
  connected: 'connected',
  trust: 'connected',
  // Stewardship (governance/split/fusion + admin steward requests/insights/settings/providers)
  stewardship: 'stewardship',
  governance: 'stewardship',
  fission: 'stewardship',
  fusion: 'stewardship',
  settings: 'stewardship',
  config: 'stewardship',
  links: 'stewardship',
  providers: 'stewardship',
  stats: 'stewardship',
  insights: 'stewardship',
  export: 'stewardship',
  // Activities (group-only 5th tab)
  activities: 'activities',
  inventory: 'inventory',
}

/** A URL value is untrusted text: `?tab=constructor` must not find `Object.prototype.constructor`. */
function lookUp<T>(aliases: Record<string, T>, raw: string | undefined | null): T | undefined {
  return raw && Object.prototype.hasOwnProperty.call(aliases, raw) ? aliases[raw] : undefined
}

/** Resolve any raw `?tab=` value (legacy alias, canonical, or unknown) to a warm-model tab. */
export function resolveCommunityTab(raw: string | undefined | null): CommunityTab {
  return lookUp(TAB_ALIASES, raw) ?? 'home'
}

/** Sub-sections inside the Stewardship tab (some are admin-gated by `StewardshipTab`). */
export const STEWARDSHIP_SECTIONS = ['decisions', 'split', 'fusion', 'requests', 'settings', 'providers'] as const
export type StewardshipSection = (typeof STEWARDSHIP_SECTIONS)[number]

/**
 * Several legacy aliases collapse into Stewardship but pointed at *different* sub-surfaces
 * (`?tab=settings` opened settings, `?tab=fission` opened the split tool, …). This maps the raw
 * alias to the Stewardship sub-section it used to open, so an old deep link lands where it meant to
 * — not just on Stewardship's default. Returns `undefined` when there's no specific sub-section
 * (the tab then opens on Decisions).
 */
const STEWARDSHIP_SECTION_ALIASES: Record<string, StewardshipSection> = {
  governance: 'decisions',
  fission: 'split',
  fusion: 'fusion',
  settings: 'settings',
  config: 'settings',
  links: 'settings',
  providers: 'providers',
  stats: 'requests',
  insights: 'requests',
  export: 'requests',
}

/** Map a raw `?tab=` alias to the Stewardship sub-section it historically opened (or undefined). */
export function resolveStewardshipSection(raw: string | undefined | null): StewardshipSection | undefined {
  return lookUp(STEWARDSHIP_SECTION_ALIASES, raw)
}

/** Where the community page is: its tab and, inside Stewardship only, the section. The URL owns both. */
export interface CommunityLocation {
  tab: CommunityTab
  /** Absent on `?tab=stewardship` alone, which opens Decisions. */
  section?: StewardshipSection
  /**
   * The split or fusion that a notice links to (Sprint 163), in its own section only. Without it the section shows the
   * proposal the community has now.
   */
  proposal?: string
}

type QueryValue = string | string[] | undefined
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const first = (value: QueryValue): string | undefined => (Array.isArray(value) ? value[0] : value)

/**
 * Sprint 162: read the location from `?tab=` and `?section=`. A valid `section` wins; otherwise the section that a
 * legacy tab alias used to open applies. An unknown section is dropped, as is any section outside Stewardship. So is a
 * `proposal` outside Split and Fusion, or one that isn't an id.
 */
export function resolveCommunityLocation(rawTab: QueryValue, rawSection: QueryValue, rawProposal?: QueryValue): CommunityLocation {
  const tab = resolveCommunityTab(first(rawTab))
  if (tab !== 'stewardship') return { tab }
  const named = first(rawSection)
  const section = STEWARDSHIP_SECTIONS.find((known) => known === named)
    ?? resolveStewardshipSection(named)
    ?? resolveStewardshipSection(first(rawTab))
  if (!section) return { tab }
  const proposal = first(rawProposal)
  return (section === 'split' || section === 'fusion') && proposal && UUID.test(proposal) ? { tab, section, proposal } : { tab, section }
}

/** The page's query at `location`, with every other value (the community id, a campaign tag) kept. */
export function communityLocationQuery(query: Record<string, QueryValue>, location: CommunityLocation) {
  const next: Record<string, QueryValue> = { ...query, tab: location.tab, section: location.section, proposal: location.proposal }
  if (!location.section) delete next.section
  if (!location.proposal) delete next.proposal
  return next
}

/** Is the URL already in its canonical form? No `?tab=` at all is canonical for Home. */
export function isCanonicalLocation(
  rawTab: QueryValue, rawSection: QueryValue, location: CommunityLocation, rawProposal?: QueryValue,
): boolean {
  return rawSection === location.section && rawProposal === location.proposal && (rawTab === location.tab || (rawTab === undefined && location.tab === 'home'))
}
