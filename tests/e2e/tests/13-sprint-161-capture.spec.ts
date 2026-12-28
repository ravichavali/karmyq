/**
 * Sprint 161 PR A: screenshot capture for the story deck and the graph gallery (docs/design/sprint-161/).
 *
 * Opt-in only. tests/e2e/playwright.config.ts ignores this file unless KARMYQ_CAPTURE=1, and the only
 * runner is the capture job in .github/workflows/e2e-tests.yml (mode=capture, GitHub-hosted Ubuntu), which
 * runs one phase per invocation through KARMYQ_CAPTURE_PHASE:
 *   journey      one exchange between fictional accounts this suite registers (tests/e2e/capture/journey.ts)
 *   graphs       the curated demo fixture, loaded by tests/e2e/capture/load-curated-demo.ts
 *   fading       the same fixture loaded 60 days older, so some bonds have faded
 * The runbook is docs/design/sprint-161/README.md. Nothing here is a regression test: a screen that fails
 * to render is written to the manifest as missing, and the job's reviewer reads the manifest.
 *
 * Every planned shot is declared once in a table (JOURNEY_SHOTS, GRAPH_SHOTS) with the marker only its screen
 * shows; shoot() saves an image only when that marker is visible, and each phase's afterAll lists every planned
 * view it never reached as missing (shoot.ts, reconcile).
 */
import { test, type Page } from '@playwright/test';
import * as journey from '../capture/journey';
import { BROWSER_HOST_RULES, openSession, reconcile, recordMissing, shoot, signIn, type Session, type ShotMeta } from '../capture/shoot';

// The browser resolves no host but the local stack (shoot.ts), and keeps no failure screenshot, video or
// trace: those could show a page this suite masks in its own images, such as the invitation.
test.use({ launchOptions: { args: [BROWSER_HOST_RULES] }, screenshot: 'off', video: 'off', trace: 'off' });

const PHASE = process.env.KARMYQ_CAPTURE_PHASE ?? '';
const PASSWORD = process.env.KARMYQ_CAPTURE_PERSONA_PASSWORD ?? '';
const RUN_ID = (process.env.GITHUB_RUN_ID ?? `local${Date.now()}`).replace(/[^a-z0-9]/gi, '');

// Each phase builds state step by step; a retry would replay registrations against changed state.
test.describe.configure({ mode: 'serial', retries: 0, timeout: 10 * 60 * 1000 });

test.beforeAll(() => {
  if (process.env.KARMYQ_CAPTURE !== '1') throw new Error('Capture suite runs only with KARMYQ_CAPTURE=1');
  if (PASSWORD.length < 16) throw new Error('KARMYQ_CAPTURE_PERSONA_PASSWORD must be set (16+ characters)');
});

/** Click a button the caption depends on; a missing button fails that capture instead of mislabelling it. */
async function clickOrThrow(page: Page, name: string | RegExp): Promise<void> {
  const button = page.getByRole('button', { name }).first();
  if (!(await button.count())) throw new Error(`Button not found: ${String(name)}`);
  await button.click();
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined);
  await page.waitForTimeout(750);
}

const COUCH = 'Need a hand moving a couch on Saturday';
const COMMUNITY = 'Alder Street Neighbors';
type Planned = Omit<ShotMeta, 'fixture'>;

/** The journey's screens, in order. `shows` is what only that screen renders (source text, checked against run 51836123691). */
const JOURNEY_SHOTS = {
  j01: {
    id: 'j01-invite', routePattern: '/invite/:code', role: 'visitor (Sam, before signing up)', communityName: COMMUNITY,
    shows: (page) => page.getByText('Your invitation is where your story'),
    note: 'The invitation code exists only in the job database and is masked.',
  },
  j02: { id: 'j02-welcome', routePattern: '/welcome', role: 'Sam, new member', communityName: COMMUNITY, shows: (page) => page.getByText('These are your new neighbours') },
  j03: {
    id: 'j03-community-people', routePattern: '/communities/:id?tab=people', role: 'Maya, organizer', communityName: COMMUNITY, fullPage: true,
    shows: (page) => page.getByRole('heading', { name: /^Members \(/ }),
  },
  j04b: { id: 'j04b-request-posted', routePattern: '/requests/:id', role: 'Maya, organizer (her own request)', shows: (page) => page.getByText(COUCH) },
  j05: { id: 'j05-dashboard-feed', routePattern: '/dashboard', role: 'Sam, new member', shows: (page) => page.getByText(COUCH) },
  j06: {
    id: 'j06-request-offer', routePattern: '/requests/:id', role: 'Sam, new member (before offering)',
    shows: (page) => page.locator('[data-relationship-context="ready"]'),
    note: 'Shows the relationship panel Sam sees before deciding to offer.',
  },
  j07: {
    id: 'j07-coordination', routePattern: '/dashboard?tab=helping (conversation open)', role: 'Sam, after Maya accepted', fullPage: true,
    shows: (page) => page.getByText('Happy to help. Does 10am Saturday work?'),
    ready: (page) => clickOrThrow(page, /^Expand conversation with/),
  },
  j08b: { id: 'j08b-request-completed', routePattern: '/requests/:id', role: 'Maya, after completion', shows: (page) => page.getByText('Rate this exchange') },
  j09: {
    id: 'j09-profile-karma', routePattern: '/profile', role: 'Sam, own profile, karma view on', fullPage: true,
    shows: (page) => page.getByText('Private view - only you can see this'),
  },
  j10: {
    id: 'j10-connected', routePattern: '/communities/:id?tab=connected', role: 'Maya, organizer', communityName: COMMUNITY, fullPage: true,
    shows: (page) => page.getByText('Scale 2 · This Community'),
  },
  j10b: { id: 'j10b-network', routePattern: '/network', role: 'Maya, organizer', shows: (page) => page.getByText('Scale 1 · My Network', { exact: true }) },
  // /communities/:id/admin only redirects to the community page; settings live under Stewardship. The
  // ?tab=settings deep link loses its sub-section when the page rewrites the URL to ?tab=stewardship before
  // the community loads (graph-review finding 7), so open Settings with its own button.
  j11: {
    id: 'j11-admin-decay', routePattern: '/communities/:id?tab=stewardship → Settings', role: 'Maya, organizer', communityName: COMMUNITY, fullPage: true,
    shows: (page) => page.getByRole('heading', { name: 'Community Settings' }),
    ready: (page) => openStewardshipSection(page, 'Settings', 'Community Settings'),
  },
  j12: { id: 'j12-memory', routePattern: '/about/memory', role: 'Maya, any member', fullPage: true, shows: (page) => page.getByText('Completed exchanges') },
} satisfies Record<string, Planned>;

// ---------------------------------------------------------------------------------------------------
// Phase 1: one exchange, captured between the steps that make it happen.
// ---------------------------------------------------------------------------------------------------
test.describe('journey', () => {
  // Each job step runs one phase; the other phases' data is not loaded yet, or already replaced.
  test.skip(PHASE !== 'journey', 'journey phase only');

  const state = journey.newJourney(RUN_ID, PASSWORD);
  const shots: Array<{ id: string; captured: number }> = [];
  const take = async (session: Session, route: string, meta: Planned) => {
    shots.push({ id: meta.id, captured: await shoot(session, route, { ...meta, fixture: 'journey' }) });
  };

  test('a neighbor invites Sam, and Sam arrives', async ({ browser }) => {
    await journey.startCommunity(state);
    const code = await journey.createInvite(state);

    const visitor = await openSession(browser, { name: 'visitor', email: '' });
    await take(visitor, `/invite/${code}`, { ...JOURNEY_SHOTS.j01, mask: (page) => [page.getByText(code)] });
    await visitor.context.close();

    await journey.samJoins(state);
    const sam = await openSession(browser, state.accounts.sam);
    await signIn(sam, PASSWORD, { markOnboarded: false });
    await take(sam, '/welcome', JOURNEY_SHOTS.j02);
    await sam.context.close();
  });

  test('Maya looks at the community and asks for help', async ({ browser }) => {
    const maya = await openSession(browser, state.accounts.maya);
    await signIn(maya, PASSWORD);
    await take(maya, `/communities/${state.communityId}?tab=people`, JOURNEY_SHOTS.j03);
    // No j04-requests: /requests only redirects to /dashboard (pages/requests/index.tsx). Maya's posted request is j04b.
    await journey.mayaAsks(state);
    await take(maya, `/requests/${state.requestId}`, JOURNEY_SHOTS.j04b);
    await maya.context.close();
  });

  test('Sam sees the request and offers', async ({ browser }) => {
    const sam = await openSession(browser, state.accounts.sam);
    await signIn(sam, PASSWORD);
    await take(sam, '/dashboard', JOURNEY_SHOTS.j05);
    await take(sam, `/requests/${state.requestId}`, JOURNEY_SHOTS.j06);
    await journey.samOffers(state);
    await sam.context.close();
  });

  test('Maya accepts and they agree a time', async ({ browser }) => {
    await journey.mayaAccepts(state);
    await journey.coordinate(state);
    // The conversation lives on the helper's Helping tab, not on the request page (first capture run).
    const sam = await openSession(browser, state.accounts.sam);
    await signIn(sam, PASSWORD);
    await take(sam, '/dashboard?tab=helping', JOURNEY_SHOTS.j07);
    await sam.context.close();
    // No j07b or j08 dashboard shots: Maya's home showed "You're caught up" both times (runs 51719933003 and
    // 51836123691), not the commitment or the completion, so neither screen serves the deck.
  });

  test('the exchange is completed and Maya rates it', async ({ browser }) => {
    await journey.complete(state);
    const maya = await openSession(browser, state.accounts.maya);
    await signIn(maya, PASSWORD);
    await take(maya, `/requests/${state.requestId}`, JOURNEY_SHOTS.j08b);
    await journey.mayaRates(state);
    await maya.context.close();
  });

  test('Sam turns on his private karma view', async ({ browser }) => {
    await journey.samShowsOwnKarma(state);
    const sam = await openSession(browser, state.accounts.sam);
    await signIn(sam, PASSWORD);
    await take(sam, '/profile', JOURNEY_SHOTS.j09);
    await sam.context.close();
  });

  test('Maya sees how she is connected, the fade setting, and what is kept', async ({ browser }) => {
    const maya = await openSession(browser, state.accounts.maya);
    await signIn(maya, PASSWORD);
    await take(maya, `/communities/${state.communityId}?tab=connected`, JOURNEY_SHOTS.j10);
    await take(maya, '/network', JOURNEY_SHOTS.j10b);
    await take(maya, `/communities/${state.communityId}?tab=stewardship`, JOURNEY_SHOTS.j11);
    await take(maya, '/about/memory', JOURNEY_SHOTS.j12);
    await maya.context.close();
  });

  test.afterAll(() => {
    // Every planned view with no manifest line was never reached (an earlier step failed): list it as missing.
    reconcile(Object.values(JOURNEY_SHOTS).map((meta) => ({ ...meta, fixture: 'journey' as const })));
    // The job log names every scene and how many images it produced; the manifest has the reasons.
    console.log(JSON.stringify({ phase: 'journey', shots }));
  });
});

// ---------------------------------------------------------------------------------------------------
// Phases 2 and 3: the graph gallery, on the curated fixture as loaded now and 60 days older.
// ---------------------------------------------------------------------------------------------------
const CURATED = {
  maria: { name: 'Maria Reyes', email: 'maria.reyes@test.karmyq.com' },
  // Portland Mutual Aid Network's organizer, who opens the split proposal for the split tool's trust graph.
  steward: { name: 'David Rodriguez', email: 'david.rodriguez@test.karmyq.com' },
  dense: 'Portland Mutual Aid Network',
  sparse: 'Southeast PDX Helpers',
};

/** The signed-in page's token, for the suite's direct API reads (journey.call: loopback only, no redirects). */
async function tokenOf(session: Session): Promise<string> {
  const token = await session.page.evaluate(() => localStorage.getItem('token'));
  if (!token) throw new Error(`No token for ${session.account.name}`);
  return token;
}

async function communityIdByName(session: Session, name: string): Promise<string> {
  const data = await journey.call('GET', `${journey.API.community}/communities/my/communities?user_id=${encodeURIComponent(session.account.id ?? '')}`, {
    token: await tokenOf(session),
  });
  const list = data?.communities ?? data ?? [];
  const match = (Array.isArray(list) ? list : []).find((c: { name?: string }) => c.name === name);
  if (!match?.id) throw new Error(`Curated community not found for ${session.account.name}: ${name}`);
  return match.id;
}

/** An open request in `communityId` that the viewer did not write, for the relationship panel. */
async function offerableRequestId(session: Session, communityId: string): Promise<string | null> {
  const token = await tokenOf(session);
  const data = await journey.call('GET', `${journey.API.request}/requests?community_id=${encodeURIComponent(communityId)}&status=open`, {
    token, communityId,
  });
  const list: Array<{ id: string }> = data?.requests ?? [];
  for (const candidate of list) {
    const detail = await journey.call('GET', `${journey.API.request}/requests/${encodeURIComponent(candidate.id)}`, { token });
    if (detail?.viewer_relation === 'can_offer') return candidate.id;
  }
  return null;
}

/**
 * Open one Stewardship sub-section with its own button and wait for that section's content. Throws when the
 * button or the content is missing, so the manifest records the screen as missing rather than keeping a
 * picture of the wrong section (runs 51680528001 and 51709754157 kept Decisions for Settings and Split).
 */
async function openStewardshipSection(page: Page, label: 'Settings' | 'Split', content: string): Promise<void> {
  const nav = page.getByRole('navigation', { name: 'Stewardship sections' });
  await nav.waitFor({ state: 'visible', timeout: 15_000 });
  const button = nav.getByRole('button', { name: new RegExp(`^${label}\\b`) }).first();
  if (!(await button.count())) throw new Error(`Stewardship has no ${label} section for this viewer`);
  await button.click();
  await page.getByText(content, { exact: true }).first().waitFor({ state: 'visible', timeout: 15_000 });
}

/** As the organizer, open a split proposal through the API the split tool uses (POST /communities/:id/splits). */
async function openSplitProposal(session: Session, communityId: string): Promise<void> {
  await journey.call('POST', `${journey.API.community}/communities/${encodeURIComponent(communityId)}/splits`, {
    token: await tokenOf(session),
    body: { group_a_name: 'North side', group_b_name: 'South side', rationale: 'Fictional proposal for the graph gallery.' },
  });
}

/** The viewer's bond counts in one community, logged so the fading variant's state is on record. */
async function memoryCounts(session: Session, communityId: string): Promise<Record<string, number>> {
  // journey.call throws on a failed read, so a failure is never logged as zero bonds.
  const data = (await journey.call('GET', `${journey.API.socialGraph}/trust/me/memory?communityId=${encodeURIComponent(communityId)}`, {
    token: await tokenOf(session),
  })) ?? {};
  return {
    active: Number(data.activeCount ?? 0),
    fading: (data.fading ?? []).length,
    nearlyForgotten: (data.nearlyForgotten ?? []).length,
  };
}

// The split tool draws its graph only after the Split section opens and the graph loads (FissionTab). The Split
// button's name carries the open-proposal dot ("Split ●"), so it is matched by prefix, and the ?tab=fission deep
// link loses its sub-section the same way ?tab=settings does (graph-review finding 7).
async function splitReady(page: Page): Promise<void> {
  await openStewardshipSection(page, 'Split', 'Member assignments');
  await page.getByText('Loading trust graph…').first().waitFor({ state: 'detached', timeout: 15_000 });
  await page.waitForTimeout(750);
}

const BOTH: ShotMeta['themes'] = ['light', 'dark'];
const MY_NETWORK_PAGE = (page: Page) => page.getByText('Scale 1 · My Network', { exact: true });

/** The gallery's screens; ids get "-fading" in the fading phase. g06 to g08 are taken once, in the graphs phase. */
const GRAPH_SHOTS = {
  g01: { id: 'g01-ego-orbit', routePattern: '/network?mode=ego', role: 'Maria', themes: BOTH, shows: MY_NETWORK_PAGE },
  g01b: {
    id: 'g01b-ego-orbit-depth-3', routePattern: '/network?mode=ego (depth 3)', role: 'Maria', shows: MY_NETWORK_PAGE,
    ready: async (page) => {
      // Keyboard steps fire the slider's real input events (React ignores a value set from outside).
      const slider = page.getByTestId('depth-slider');
      await slider.focus();
      await slider.press('End');
      if ((await slider.inputValue()) !== '3') throw new Error('Depth slider did not reach 3');
      await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined);
      await page.waitForTimeout(750);
    },
    note: 'Depth slider set to 3, to recheck where second- and third-hop people sit (December 3 audit).',
  },
  g02: {
    id: 'g02-community-hub', routePattern: '/network?mode=communities', role: 'Maria (bridges two communities)', themes: BOTH,
    shows: (page) => page.getByText('Scale 3 · Across Communities', { exact: true }),
  },
  g03: {
    id: 'g03-ring-dense', routePattern: '/communities/:id?tab=connected', role: 'Maria, member', communityName: CURATED.dense, themes: BOTH,
    shows: (page) => page.getByText('Scale 2 · This Community'),
  },
  g04: {
    id: 'g04-ring-sparse', routePattern: '/communities/:id?tab=connected', role: 'Maria, member with no ties here', communityName: CURATED.sparse,
    shows: (page) => page.getByText('Scale 2 · This Community'),
  },
  g05: {
    id: 'g05-ego-in-community', routePattern: '/communities/:id?tab=connected (My Network)', role: 'Maria, member', communityName: CURATED.dense,
    shows: (page) => page.getByText(/Scale 1 · My Network — you at the center/),
    ready: (page) => clickOrThrow(page, 'My Network'),
  },
  g06: {
    id: 'g06-profile-belonging', routePattern: '/profile', role: 'Maria, own profile',
    shows: (page) => page.getByRole('heading', { name: "How you're woven into Karmyq" }),
  },
  g07: {
    id: 'g07-relationship-lens', routePattern: '/requests/:id', role: "Maria, before offering on a neighbor's request",
    shows: (page) => page.locator('[data-relationship-context="ready"]'),
  },
  g08: { id: 'g08-arrival', routePattern: '/welcome', role: 'Maria, first-run arrival screen', shows: (page) => page.getByText('These are your new neighbours') },
  g09: {
    id: 'g09-trust-graph-heb', routePattern: '/communities/:id?tab=stewardship → Split (open split proposal)', role: 'David, organizer',
    communityName: CURATED.dense, themes: BOTH, ready: splitReady, shows: (page) => page.getByText('Member assignments', { exact: true }),
  },
  // FissionTab draws the viewer's own trust ties (GET /trust/graph/:communityId), not the community's, and the
  // curated organizer has none, so a member with ties is captured too (graph-review finding 6).
  g09b: {
    id: 'g09b-trust-graph-heb-member', routePattern: '/communities/:id?tab=stewardship → Split (open split proposal)', role: 'Maria, member',
    communityName: CURATED.dense, themes: BOTH, ready: splitReady, shows: (page) => page.getByText('Member assignments', { exact: true }),
  },
} satisfies Record<string, Planned>;
const GRAPHS_PHASE_ONLY: Array<keyof typeof GRAPH_SHOTS> = ['g06', 'g07', 'g08'];

for (const variant of ['graphs', 'fading'] as const) {
  test.describe(variant, () => {
    // Each job step runs one phase; the other phases' data is not loaded yet, or already replaced.
    test.skip(PHASE !== variant, `${variant} phase only`);
    const fixture = variant === 'graphs' ? 'curatedDemo' : 'curatedDemo-fading';
    const suffix = variant === 'graphs' ? '' : '-fading';
    const asShot = (meta: Planned): ShotMeta => ({ fullPage: true, ...meta, id: `${meta.id}${suffix}`, fixture });
    const take = (session: Session, route: string, meta: Planned) => shoot(session, route, asShot(meta));
    const G = GRAPH_SHOTS;

    test('Maria: ego orbit, ring, hub, arrival and relationship lens', async ({ browser }) => {
      const maria = await openSession(browser, CURATED.maria);
      await signIn(maria, PASSWORD);
      const dense = await communityIdByName(maria, CURATED.dense);
      const sparse = await communityIdByName(maria, CURATED.sparse);
      console.log(JSON.stringify({ phase: variant, viewer: 'Maria', community: CURATED.dense, bonds: await memoryCounts(maria, dense) }));

      await take(maria, '/network?mode=ego', G.g01);
      await take(maria, '/network?mode=ego', G.g01b);
      await take(maria, '/network?mode=communities', G.g02);
      await take(maria, `/communities/${dense}?tab=connected`, G.g03);
      await take(maria, `/communities/${sparse}?tab=connected`, G.g04);
      await take(maria, `/communities/${dense}?tab=connected`, G.g05);
      if (variant === 'graphs') {
        await take(maria, '/profile', G.g06);
        const requestId = await offerableRequestId(maria, dense);
        if (requestId) await take(maria, `/requests/${requestId}`, G.g07);
        else recordMissing(asShot(G.g07), 'no open request Maria can offer on');
        // A fresh context has not been through arrival, so /welcome shows Maria's first community.
        const fresh = await openSession(browser, CURATED.maria);
        await signIn(fresh, PASSWORD, { markOnboarded: false });
        await take(fresh, '/welcome', G.g08);
        await fresh.context.close();
      }
      await maria.context.close();
    });

    test('Steward: the split tool trust graph', async ({ browser }) => {
      const steward = await openSession(browser, CURATED.steward);
      await signIn(steward, PASSWORD);
      const dense = await communityIdByName(steward, CURATED.dense);
      // The split tool draws its trust graph only for an open proposal (FissionTab), so propose one in the job
      // database; it is the last capture of the phase, and the next phase reloads the fixture.
      await openSplitProposal(steward, dense);
      await take(steward, `/communities/${dense}?tab=stewardship`, G.g09);
      await steward.context.close();
      const member = await openSession(browser, CURATED.maria);
      await signIn(member, PASSWORD);
      await take(member, `/communities/${dense}?tab=stewardship`, G.g09b);
      await member.context.close();
    });

    test.afterAll(() => {
      // Every planned view with no manifest line was never reached (an earlier step failed): list it as missing.
      const planned = (Object.keys(G) as Array<keyof typeof G>)
        .filter((k) => variant === 'graphs' || !GRAPHS_PHASE_ONLY.includes(k))
        .map((k) => asShot(G[k]));
      reconcile(planned);
    });
  });
}
