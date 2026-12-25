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
 */
import { test, type Page } from '@playwright/test';
import * as journey from '../capture/journey';
import { openSession, recordMissing, shoot, signIn, type Session, type ShotMeta } from '../capture/shoot';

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

// ---------------------------------------------------------------------------------------------------
// Phase 1: one exchange, captured between the steps that make it happen.
// ---------------------------------------------------------------------------------------------------
test.describe('journey', () => {
  // Each job step runs one phase; the other phases' data is not loaded yet, or already replaced.
  test.skip(PHASE !== 'journey', 'journey phase only');

  const state = journey.newJourney(RUN_ID, PASSWORD);
  const shots: Array<{ id: string; captured: number }> = [];
  const take = async (session: Session, route: string, meta: Omit<ShotMeta, 'fixture'>) => {
    shots.push({ id: meta.id, captured: await shoot(session, route, { ...meta, fixture: 'journey' }) });
  };
  const COMMUNITY = 'Alder Street Neighbors';

  test('a neighbor invites Sam, and Sam arrives', async ({ browser }) => {
    await journey.startCommunity(state);
    const code = await journey.createInvite(state);

    const visitor = await openSession(browser, { name: 'visitor', email: '' });
    await take(visitor, `/invite/${code}`, {
      id: 'j01-invite',
      routePattern: '/invite/:code',
      role: 'visitor (Sam, before signing up)',
      communityName: COMMUNITY,
      mask: (page) => [page.getByText(code)],
      note: 'The invitation code exists only in the job database and is masked.',
    });
    await visitor.context.close();

    await journey.samJoins(state);
    const sam = await openSession(browser, state.accounts.sam);
    await signIn(sam, PASSWORD, { markOnboarded: false });
    await take(sam, '/welcome', { id: 'j02-welcome', routePattern: '/welcome', role: 'Sam, new member', communityName: COMMUNITY });
    await sam.context.close();
  });

  test('Maya looks at the community and asks for help', async ({ browser }) => {
    const maya = await openSession(browser, state.accounts.maya);
    await signIn(maya, PASSWORD);
    await take(maya, `/communities/${state.communityId}?tab=people`, {
      id: 'j03-community-people', routePattern: '/communities/:id?tab=people', role: 'Maya, organizer', communityName: COMMUNITY,
      fullPage: true,
    });
    // No j04-requests: /requests only redirects to /dashboard (pages/requests/index.tsx), and shoot() now records a
    // redirected route as missing. Maya's posted request is j04b.
    await journey.mayaAsks(state);
    await take(maya, `/requests/${state.requestId}`, {
      id: 'j04b-request-posted', routePattern: '/requests/:id', role: 'Maya, organizer (her own request)',
    });
    await maya.context.close();
  });

  test('Sam sees the request and offers', async ({ browser }) => {
    const sam = await openSession(browser, state.accounts.sam);
    await signIn(sam, PASSWORD);
    await take(sam, '/dashboard', { id: 'j05-dashboard-feed', routePattern: '/dashboard', role: 'Sam, new member' });
    await take(sam, `/requests/${state.requestId}`, {
      id: 'j06-request-offer', routePattern: '/requests/:id', role: 'Sam, new member (before offering)',
      note: 'Shows the relationship panel Sam sees before deciding to offer.',
    });
    await journey.samOffers(state);
    await sam.context.close();
  });

  test('Maya accepts and they agree a time', async ({ browser }) => {
    await journey.mayaAccepts(state);
    await journey.coordinate(state);
    // The conversation lives on the helper's Helping tab, not on the request page (first capture run).
    const sam = await openSession(browser, state.accounts.sam);
    await signIn(sam, PASSWORD);
    await take(sam, '/dashboard?tab=helping', {
      id: 'j07-coordination', routePattern: '/dashboard?tab=helping (conversation open)', role: 'Sam, after Maya accepted', fullPage: true,
      ready: (page) => clickOrThrow(page, /^Expand conversation with/),
    });
    await sam.context.close();
    const maya = await openSession(browser, state.accounts.maya);
    await signIn(maya, PASSWORD);
    await take(maya, '/dashboard', { id: 'j07b-dashboard-commitment', routePattern: '/dashboard', role: 'Maya, after accepting Sam' });
    await maya.context.close();
  });

  test('the exchange is completed and Maya rates it', async ({ browser }) => {
    await journey.complete(state);
    const maya = await openSession(browser, state.accounts.maya);
    await signIn(maya, PASSWORD);
    await take(maya, '/dashboard', { id: 'j08-dashboard-after-completion', routePattern: '/dashboard', role: 'Maya, after completion' });
    await take(maya, `/requests/${state.requestId}`, {
      id: 'j08b-request-completed', routePattern: '/requests/:id', role: 'Maya, after completion',
    });
    await journey.mayaRates(state);
    await maya.context.close();
  });

  test('Sam turns on his private karma view', async ({ browser }) => {
    await journey.samShowsOwnKarma(state);
    const sam = await openSession(browser, state.accounts.sam);
    await signIn(sam, PASSWORD);
    await take(sam, '/profile', { id: 'j09-profile-karma', routePattern: '/profile', role: 'Sam, own profile, karma view on', fullPage: true });
    await sam.context.close();
  });

  test('Maya sees how she is connected, the fade setting, and what is kept', async ({ browser }) => {
    const maya = await openSession(browser, state.accounts.maya);
    await signIn(maya, PASSWORD);
    await take(maya, `/communities/${state.communityId}?tab=connected`, {
      id: 'j10-connected', routePattern: '/communities/:id?tab=connected', role: 'Maya, organizer', communityName: COMMUNITY,
      fullPage: true,
    });
    await take(maya, '/network', { id: 'j10b-network', routePattern: '/network', role: 'Maya, organizer' });
    // /communities/:id/admin only redirects to the community page; settings live under Stewardship. The
    // ?tab=settings deep link loses its sub-section when the page rewrites the URL to ?tab=stewardship before
    // the community loads (run 51709754157 showed Decisions), so open Settings with its own button.
    await take(maya, `/communities/${state.communityId}?tab=stewardship`, {
      id: 'j11-admin-decay', routePattern: '/communities/:id?tab=stewardship → Settings', role: 'Maya, organizer', communityName: COMMUNITY,
      fullPage: true,
      ready: (page) => openStewardshipSection(page, 'Settings', 'Community Settings'),
    });
    await take(maya, '/about/memory', { id: 'j12-memory', routePattern: '/about/memory', role: 'Maya, any member', fullPage: true });
    await maya.context.close();
  });

  test.afterAll(() => {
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

async function communityIdByName(session: Session, name: string): Promise<string> {
  const token = await session.page.evaluate(() => localStorage.getItem('token'));
  const res = await session.page.request.get(`${journey.API.community}/communities/my/communities?user_id=${session.account.id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json();
  const list = body?.data?.communities ?? body?.data ?? [];
  const match = (Array.isArray(list) ? list : []).find((c: { name?: string }) => c.name === name);
  if (!match?.id) throw new Error(`Curated community not found for ${session.account.name}: ${name}`);
  return match.id;
}

/** An open request in `communityId` that the viewer did not write, for the relationship panel. */
async function offerableRequestId(session: Session, communityId: string): Promise<string | null> {
  const token = await session.page.evaluate(() => localStorage.getItem('token'));
  const res = await session.page.request.get(`${journey.API.request}/requests?community_id=${communityId}&status=open`, {
    headers: { Authorization: `Bearer ${token}`, 'X-Community-ID': communityId },
  });
  const body = await res.json().catch(() => ({}));
  const list: Array<{ id: string }> = body?.data?.requests ?? [];
  for (const candidate of list) {
    const detail = await session.page.request.get(`${journey.API.request}/requests/${candidate.id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = (await detail.json().catch(() => ({})))?.data;
    if (data?.viewer_relation === 'can_offer') return candidate.id;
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
  const token = await session.page.evaluate(() => localStorage.getItem('token'));
  const res = await session.page.request.post(`${journey.API.community}/communities/${communityId}/splits`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { group_a_name: 'North side', group_b_name: 'South side', rationale: 'Fictional proposal for the graph gallery.' },
  });
  if (!res.ok()) throw new Error(`POST /communities/:id/splits returned ${res.status()}`);
}

/** The viewer's bond counts in one community, logged so the fading variant's state is on record. */
async function memoryCounts(session: Session, communityId: string): Promise<Record<string, number>> {
  const token = await session.page.evaluate(() => localStorage.getItem('token'));
  const res = await session.page.request.get(`${journey.API.socialGraph}/trust/me/memory?communityId=${communityId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  // A failed read must not be logged as zero bonds: these counts are the fading variant's record.
  if (!res.ok()) throw new Error(`GET /trust/me/memory returned ${res.status()}`);
  const data = (await res.json())?.data ?? {};
  return {
    active: Number(data.activeCount ?? 0),
    fading: (data.fading ?? []).length,
    nearlyForgotten: (data.nearlyForgotten ?? []).length,
  };
}

for (const variant of ['graphs', 'fading'] as const) {
  test.describe(variant, () => {
    // Each job step runs one phase; the other phases' data is not loaded yet, or already replaced.
    test.skip(PHASE !== variant, `${variant} phase only`);
    const fixture = variant === 'graphs' ? 'curatedDemo' : 'curatedDemo-fading';
    const suffix = variant === 'graphs' ? '' : '-fading';
    const both: ShotMeta['themes'] = ['light', 'dark'];
    const take = (session: Session, route: string, meta: Omit<ShotMeta, 'fixture'>) =>
      shoot(session, route, { fullPage: true, ...meta, id: `${meta.id}${suffix}`, fixture });

    test('Maria: ego orbit, ring, hub, arrival and relationship lens', async ({ browser }) => {
      const maria = await openSession(browser, CURATED.maria);
      await signIn(maria, PASSWORD);
      const dense = await communityIdByName(maria, CURATED.dense);
      const sparse = await communityIdByName(maria, CURATED.sparse);
      console.log(JSON.stringify({ phase: variant, viewer: 'Maria', community: CURATED.dense, bonds: await memoryCounts(maria, dense) }));

      await take(maria, '/network?mode=ego', { id: 'g01-ego-orbit', routePattern: '/network?mode=ego', role: 'Maria', themes: both });
      await take(maria, '/network?mode=ego', {
        id: 'g01b-ego-orbit-depth-3', routePattern: '/network?mode=ego (depth 3)', role: 'Maria',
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
      });
      await take(maria, '/network?mode=communities', {
        id: 'g02-community-hub', routePattern: '/network?mode=communities', role: 'Maria (bridges two communities)', themes: both,
      });
      await take(maria, `/communities/${dense}?tab=connected`, {
        id: 'g03-ring-dense', routePattern: '/communities/:id?tab=connected', role: 'Maria, member', communityName: CURATED.dense, themes: both,
      });
      await take(maria, `/communities/${sparse}?tab=connected`, {
        id: 'g04-ring-sparse', routePattern: '/communities/:id?tab=connected', role: 'Maria, member with no ties here', communityName: CURATED.sparse,
      });
      await take(maria, `/communities/${dense}?tab=connected`, {
        id: 'g05-ego-in-community', routePattern: '/communities/:id?tab=connected (My Network)', role: 'Maria, member', communityName: CURATED.dense,
        ready: (page) => clickOrThrow(page, 'My Network'),
      });
      if (variant === 'graphs') {
        await take(maria, '/profile', { id: 'g06-profile-belonging', routePattern: '/profile', role: 'Maria, own profile' });
        const requestId = await offerableRequestId(maria, dense);
        const lens = { id: 'g07-relationship-lens', routePattern: '/requests/:id', role: 'Maria, before offering on a neighbor\'s request' };
        if (requestId) await take(maria, `/requests/${requestId}`, lens);
        else recordMissing({ fullPage: true, ...lens, id: `${lens.id}${suffix}`, fixture }, 'no open request Maria can offer on');
        // A fresh context has not been through arrival, so /welcome shows Maria's first community.
        const fresh = await openSession(browser, CURATED.maria);
        await signIn(fresh, PASSWORD, { markOnboarded: false });
        await take(fresh, '/welcome', { id: 'g08-arrival', routePattern: '/welcome', role: 'Maria, first-run arrival screen' });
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
      // The Split button's name carries the open-proposal dot ("Split ●"), so it is matched by prefix, and
      // the ?tab=fission deep link loses its sub-section the same way ?tab=settings does.
      const splitReady = async (page: Page) => {
        await openStewardshipSection(page, 'Split', 'Member assignments');
        await page.getByText('Loading trust graph…').first().waitFor({ state: 'detached', timeout: 15_000 });
        await page.waitForTimeout(750);
      };
      await take(steward, `/communities/${dense}?tab=stewardship`, {
        id: 'g09-trust-graph-heb', routePattern: '/communities/:id?tab=stewardship → Split (open split proposal)', role: 'David, organizer',
        communityName: CURATED.dense, themes: both, ready: splitReady,
      });
      await steward.context.close();
      // FissionTab draws the viewer's own trust ties (GET /trust/graph/:communityId), not the community's, and
      // the curated organizer has none, so a member with ties is captured too. Members see an open proposal.
      const member = await openSession(browser, CURATED.maria);
      await signIn(member, PASSWORD);
      await take(member, `/communities/${dense}?tab=stewardship`, {
        id: 'g09b-trust-graph-heb-member', routePattern: '/communities/:id?tab=stewardship → Split (open split proposal)', role: 'Maria, member',
        communityName: CURATED.dense, themes: both, ready: splitReady,
      });
      await member.context.close();
    });
  });
}
