/**
 * Sprint 161: the capture manifest's pure rules, kept free of browser types so the regression guard
 * (tests/regression/sprint-161-capture-guard.test.ts) can test them directly. shoot.ts applies them.
 */
export const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  phone: { width: 390, height: 844 },
} as const;
export type ViewportName = keyof typeof VIEWPORTS;
export type Theme = 'light' | 'dark';

/** Every view a shot plans: light on desktop and phone, dark on desktop only (the web app has no dark theme). */
export function plannedViews(themes: Theme[] = ['light']): Array<[ViewportName, Theme]> {
  const views: Array<[ViewportName, Theme]> = [];
  for (const theme of themes) {
    for (const viewport of (theme === 'dark' ? ['desktop'] : ['desktop', 'phone']) as ViewportName[]) views.push([viewport, theme]);
  }
  return views;
}

export const viewKey = (id: string, viewport: ViewportName, theme: Theme): string => `${id}|${viewport}|${theme}`;

/** The planned views of `id` that have no manifest line yet. */
export function unwrittenViews(id: string, themes: Theme[] | undefined, written: ReadonlySet<string>): Array<[ViewportName, Theme]> {
  return plannedViews(themes).filter(([viewport, theme]) => !written.has(viewKey(id, viewport, theme)));
}

/** Why the address the browser ended on is not the one planned, or null when every planned value is there. */
export function wrongAddress(search: string, landsOn: Readonly<Record<string, string>> = {}): string | null {
  const query = new URLSearchParams(search);
  const wrong = Object.keys(landsOn).filter((name) => query.get(name) !== landsOn[name]);
  return wrong.length ? `The link did not end on its ${wrong.join(' and ')}` : null;
}

/**
 * Why the split tool's graph is not exactly `people`, each once, or null when it is. `graphs` is what `peopleDrawn`
 * (people-drawn.ts) read. The reasons carry no id. Before Sprint 162 the split tool drew everyone in the viewer's graph twice
 * (graph-review finding 8), and a picture of that still showed "a graph with a person in it".
 */
export function notDrawnOnce(graphs: ReadonlyArray<ReadonlyArray<string | null>>, people: readonly string[]): string | null {
  if (new Set(people).size !== SPLIT_MEMBERS) return `The proposal does not have the fixture's ${SPLIT_MEMBERS} members, so the check proves nothing`;
  if (graphs.length !== 1) return graphs.length ? 'More than one graph is drawn' : 'No graph with a person in it was drawn';
  const [drawn] = graphs;
  if (drawn.some((id) => !id)) return 'The graph draws a person without an identity';
  if (new Set(drawn).size !== drawn.length) return 'The graph draws a person more than once';
  if (people.some((id) => !drawn.includes(id))) return 'The graph leaves out an expected person';
  if (drawn.length !== SPLIT_MEMBERS) return 'The graph draws someone who is not in the proposal';
  return null;
}

/** Members of the curated dense community (CURATED.dense), all of whom a split proposal assigns. */
export const SPLIT_MEMBERS = 10;

/**
 * A failure reason that is safe to publish: the first line only, the concrete route replaced by its pattern, and
 * any remaining URL, invitation path or id removed, because an error can quote the URL it was opening.
 */
export function safeReason(err: unknown, route: string, routePattern: string): string {
  const first = (err instanceof Error ? err.message : String(err)).split('\n')[0];
  return first
    .split(route).join(routePattern)
    .replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, '<url>')
    .replace(/\/invit(e|ations)\/[^\s"'?#)]+/gi, '/invit$1/:code')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id')
    .slice(0, 300);
}
