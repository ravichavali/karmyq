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
