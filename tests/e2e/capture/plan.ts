/**
 * Sprint 161: every screen the capture plans, as data, so the spec and the manifest writer read one list.
 *
 * The spec (tests/e2e/tests/13-sprint-161-capture.spec.ts) adds to each entry what it needs a browser for: the
 * `shows` marker and any `ready` step. The manifest writer (write-manifest.ts) lists every planned view that has
 * no manifest line as missing, including the views of a phase that never started because a step before it
 * failed (round 2 review of PR 371). Kept free of browser types so the regression guard can import it.
 */
import type { Theme } from './manifest-rules';

export type Phase = 'journey' | 'graphs' | 'fading';
export type Fixture = 'journey' | 'curatedDemo' | 'curatedDemo-fading';

export interface PlanEntry {
  id: string;
  /** The route with ids replaced by :placeholders, so the manifest carries no identifiers. */
  routePattern: string;
  role: string;
  /** Text the page content must show for the capture to count as the expected community. */
  communityName?: string;
  themes?: Theme[];
  fullPage?: boolean;
  /**
   * A graph screen: it counts only when a graph with at least one person is drawn (shoot.ts, mustRenderGraph).
   * A string is a CSS selector the drawn graph must sit inside, for a small graph in a panel.
   */
  graph?: true | string;
  /** What the address must read once the page settles: an old link has to end on the tab and section it named. */
  landsOn?: Readonly<Record<string, string>>;
  note?: string;
}

export const COMMUNITY = 'Alder Street Neighbors';
export const CURATED = {
  maria: { name: 'Maria Reyes', email: 'maria.reyes@test.karmyq.com' },
  // Portland Mutual Aid Network's organizer, who opens the split proposal for the split tool's trust graph.
  steward: { name: 'David Rodriguez', email: 'david.rodriguez@test.karmyq.com' },
  dense: 'Portland Mutual Aid Network',
  sparse: 'Southeast PDX Helpers',
};
const BOTH: Theme[] = ['light', 'dark'];

/** The relationship panel's own wrapper once its lens has data (RelationshipContextPanel). */
export const RELATIONSHIP_LENS = '[data-relationship-context="ready"]';

/** Old links Sprint 162 repaired (graph-review finding 7). The capture opens them as written and clicks nothing. */
const OLD_SETTINGS_LINK = { routePattern: '/communities/:id?tab=settings', landsOn: { tab: 'stewardship', section: 'settings' } };
const OLD_SPLIT_LINK = { routePattern: '/communities/:id?tab=fission', landsOn: { tab: 'stewardship', section: 'split' } };

export const JOURNEY_PLAN = {
  j01: {
    id: 'j01-invite', routePattern: '/invite/:code', role: 'visitor (Sam, before signing up)', communityName: COMMUNITY,
    note: 'The invitation code exists only in the job database and is masked.',
  },
  j02: { id: 'j02-welcome', routePattern: '/welcome', role: 'Sam, new member', communityName: COMMUNITY, graph: true },
  j03: { id: 'j03-community-people', routePattern: '/communities/:id?tab=people', role: 'Maya, organizer', communityName: COMMUNITY, fullPage: true },
  j04b: { id: 'j04b-request-posted', routePattern: '/requests/:id', role: 'Maya, organizer (her own request)' },
  j05: { id: 'j05-dashboard-feed', routePattern: '/dashboard', role: 'Sam, new member' },
  j06: {
    id: 'j06-request-offer', routePattern: '/requests/:id', role: 'Sam, new member (before offering)',
    graph: RELATIONSHIP_LENS, note: 'Shows the relationship panel Sam sees before deciding to offer.',
  },
  j07: { id: 'j07-coordination', routePattern: '/dashboard?tab=helping (conversation open)', role: 'Sam, after Maya accepted', fullPage: true },
  j08b: { id: 'j08b-request-completed', routePattern: '/requests/:id', role: 'Maya, after completion' },
  j09: { id: 'j09-profile-karma', routePattern: '/profile', role: 'Sam, own profile, karma view on', fullPage: true },
  j10: { id: 'j10-connected', routePattern: '/communities/:id?tab=connected', role: 'Maya, organizer', communityName: COMMUNITY, fullPage: true, graph: true },
  j10b: { id: 'j10b-network', routePattern: '/network', role: 'Maya, organizer', graph: true },
  j11: { id: 'j11-admin-decay', ...OLD_SETTINGS_LINK, role: 'Maya, organizer', communityName: COMMUNITY, fullPage: true },
  j12: { id: 'j12-memory', routePattern: '/about/memory', role: 'Maya, any member', fullPage: true },
} satisfies Record<string, PlanEntry>;

/** The gallery's screens; graph shots default to full page, and ids get "-fading" in the fading phase. */
export const GRAPH_PLAN = {
  g01: { id: 'g01-ego-orbit', routePattern: '/network?mode=ego', role: 'Maria', themes: BOTH, graph: true },
  g01b: {
    id: 'g01b-ego-orbit-depth-3', routePattern: '/network?mode=ego (depth 3)', role: 'Maria', graph: true,
    note: 'Depth slider set to 3, to recheck where second- and third-hop people sit (December 3 audit).',
  },
  g02: { id: 'g02-community-hub', routePattern: '/network?mode=communities', role: 'Maria (bridges two communities)', themes: BOTH, graph: true },
  g03: { id: 'g03-ring-dense', routePattern: '/communities/:id?tab=connected', role: 'Maria, member', communityName: CURATED.dense, themes: BOTH, graph: true },
  g04: { id: 'g04-ring-sparse', routePattern: '/communities/:id?tab=connected', role: 'Maria, member with no ties here', communityName: CURATED.sparse, graph: true },
  g05: { id: 'g05-ego-in-community', routePattern: '/communities/:id?tab=connected (My Network)', role: 'Maria, member', communityName: CURATED.dense, graph: true },
  g06: { id: 'g06-profile-belonging', routePattern: '/profile', role: 'Maria, own profile', graph: true },
  g07: { id: 'g07-relationship-lens', routePattern: '/requests/:id', role: "Maria, before offering on a neighbor's request", graph: RELATIONSHIP_LENS },
  g08: { id: 'g08-arrival', routePattern: '/welcome', role: 'Maria, first-run arrival screen', graph: true },
  g09: {
    id: 'g09-trust-graph-heb', ...OLD_SPLIT_LINK, role: 'David, organizer (split proposal open)',
    communityName: CURATED.dense, themes: BOTH, graph: true,
  },
  g09b: {
    id: 'g09b-trust-graph-heb-member', ...OLD_SPLIT_LINK, role: 'Maria, member (split proposal open)',
    communityName: CURATED.dense, themes: BOTH, graph: true,
  },
} satisfies Record<string, PlanEntry>;

/** Taken once, in the graphs phase: the fading fixture does not change them. */
export const GRAPHS_PHASE_ONLY: ReadonlyArray<keyof typeof GRAPH_PLAN> = ['g06', 'g07', 'g08'];

export interface PlannedShot extends PlanEntry {
  phase: Phase;
  fixture: Fixture;
}

/** One gallery entry as a given phase takes it: full page by default, "-fading" on the id in the fading phase. */
export function graphShot(entry: PlanEntry, phase: 'graphs' | 'fading'): PlannedShot {
  return {
    fullPage: true,
    ...entry,
    id: phase === 'fading' ? `${entry.id}-fading` : entry.id,
    phase,
    fixture: phase === 'fading' ? 'curatedDemo-fading' : 'curatedDemo',
  };
}

/** Every shot all three phases plan, in phase order. */
export function plannedShots(): PlannedShot[] {
  const journey = Object.values(JOURNEY_PLAN).map((e): PlannedShot => ({ ...e, phase: 'journey', fixture: 'journey' }));
  const graphs = Object.values(GRAPH_PLAN).map((e) => graphShot(e, 'graphs'));
  const fading = (Object.keys(GRAPH_PLAN) as Array<keyof typeof GRAPH_PLAN>)
    .filter((k) => !GRAPHS_PHASE_ONLY.includes(k))
    .map((k) => graphShot(GRAPH_PLAN[k], 'fading'));
  return [...journey, ...graphs, ...fading];
}
