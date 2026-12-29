/**
 * Sprint 161: build the deck's one exchange through the product's own APIs, step by step.
 *
 * The capture suite (tests/e2e/tests/13-sprint-161-capture.spec.ts) calls these steps in order and takes the
 * screenshots between them, so each screen shows the state a real member would see at that point. Every
 * account is fictional and registered at run time in the capture job's own database; nothing here reads
 * demo or member data. Each call checks the response and throws with the route and status on failure, so a
 * broken step names itself in the job log instead of producing a misleading screenshot.
 */

/**
 * The services' fixed loopback addresses in the capture job (infrastructure/docker/docker-compose.yml publishes
 * each port on 127.0.0.1). Deliberately not configurable: these helpers register accounts and post data, so they
 * only ever talk to the local stack.
 */
/**
 * A path fit for the job log: ids become :id and invitation codes :code (round 2 review of PR 371). The capture job
 * also masks its log output (LOG_MASK in e2e-tests.yml); this keeps the suite's own messages clean without it.
 */
export function pathPattern(pathname: string): string {
  return pathname
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id')
    .replace(/\/invit(e|ations)\/(?!accept$|generate$)[^/]+/gi, '/invit$1/:code');
}

export const API = {
  auth: 'http://127.0.0.1:3001',
  community: 'http://127.0.0.1:3002',
  request: 'http://127.0.0.1:3003',
  reputation: 'http://127.0.0.1:3004',
  messaging: 'http://127.0.0.1:3006',
  socialGraph: 'http://127.0.0.1:3010',
} as const;

const LOOPBACK = new Set(['127.0.0.1', 'localhost']);

/** An id taken from an API response, used as one path segment. */
function segment(id: string | undefined, what: string): string {
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) throw new Error(`Not an id for ${what}`);
  return id;
}

export interface Account {
  key: 'maya' | 'sam' | 'ana' | 'theo';
  name: string;
  email: string;
  password: string;
  id?: string;
  token?: string;
}

export interface JourneyState {
  accounts: Record<Account['key'], Account>;
  communityId?: string;
  inviteCode?: string;
  requestId?: string;
  matchId?: string;
}

/** Fictional people. The run id keeps addresses unique if a job ever retries the suite. */
export function newJourney(runId: string, password: string): JourneyState {
  const make = (key: Account['key'], name: string): Account => ({
    key,
    name,
    email: `${key}.${runId}@capture.example.org`,
    password,
  });
  return {
    accounts: {
      maya: make('maya', 'Maya Okafor'),
      sam: make('sam', 'Sam Rivera'),
      ana: make('ana', 'Ana Lindqvist'),
      theo: make('theo', 'Theo Marsh'),
    },
  };
}

/**
 * The only way this suite talks to an API: loopback hosts only, and redirects refused (`redirect: 'manual'`),
 * so a response cannot send the request anywhere else. The spec's direct API reads use it too.
 */
export async function call<T = any>(
  method: string,
  url: string,
  options: { token?: string; body?: unknown; communityId?: string; expect?: number[] } = {},
): Promise<T> {
  const target = new URL(url);
  if (target.protocol !== 'http:' || !LOOPBACK.has(target.hostname)) {
    throw new Error(`Refusing a request outside the local stack: ${target.host}`);
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.communityId) headers['X-Community-ID'] = options.communityId;
  const res = await fetch(target, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    redirect: 'manual',
  });
  if (res.status >= 300 && res.status < 400) throw new Error(`${method} ${pathPattern(target.pathname)} answered with a redirect, refused`);
  const text = await res.text();
  const okStatuses = options.expect ?? [200, 201];
  if (!okStatuses.includes(res.status)) {
    // The path only, never the body or headers: a body can echo a token.
    throw new Error(`${method} ${pathPattern(target.pathname)} returned ${res.status}`);
  }
  const json = text ? JSON.parse(text) : {};
  return (json && json.success === true && 'data' in json ? json.data : json) as T;
}

export async function register(account: Account): Promise<void> {
  const data = await call('POST', `${API.auth}/auth/register`, {
    body: { email: account.email, name: account.name, password: account.password },
  });
  account.id = data.user.id;
  account.token = data.token;
}

/** Log in again so the JWT carries the account's current communities. */
export async function login(account: Account): Promise<void> {
  const data = await call('POST', `${API.auth}/auth/login`, {
    body: { email: account.email, password: account.password },
  });
  account.id = data.user.id;
  account.token = data.token;
}

/** Maya starts the community; Ana and Theo join it, so the community page has neighbors on it. */
export async function startCommunity(state: JourneyState): Promise<void> {
  const { maya, ana, theo } = state.accounts;
  for (const a of [maya, ana, theo]) await register(a);
  const community = await call('POST', `${API.community}/communities`, {
    token: maya.token,
    body: {
      name: 'Alder Street Neighbors',
      description: 'Neighbors on and around Alder Street who lend a hand.',
      location: 'Alder Street',
      access_type: 'public',
      max_members: 150,
    },
  });
  state.communityId = community.id ?? community.community?.id;
  if (!state.communityId) throw new Error('POST /communities returned no community id');
  for (const a of [ana, theo]) {
    await login(a);
    await call('POST', `${API.community}/communities/${segment(state.communityId, 'community')}/join`, { token: a.token, body: {} });
  }
  await login(maya);
}

export async function createInvite(state: JourneyState): Promise<string> {
  const { maya } = state.accounts;
  const data = await call('POST', `${API.socialGraph}/invitations/generate`, {
    token: maya.token,
    communityId: state.communityId,
    body: {},
  });
  state.inviteCode = data.code;
  if (!state.inviteCode) throw new Error('POST /invitations/generate returned no code');
  return state.inviteCode;
}

/** Sam registers and accepts Maya's invitation, as the invite page does after its sign-up form. */
export async function samJoins(state: JourneyState): Promise<void> {
  const { sam } = state.accounts;
  await register(sam);
  await call('POST', `${API.socialGraph}/invitations/accept`, {
    token: sam.token,
    body: { invitation_code: state.inviteCode },
  });
  await login(sam);
}

export async function mayaAsks(state: JourneyState): Promise<void> {
  const { maya } = state.accounts;
  await login(maya);
  const data = await call('POST', `${API.request}/requests`, {
    token: maya.token,
    communityId: state.communityId,
    body: {
      community_id: state.communityId,
      request_type: 'generic',
      title: 'Need a hand moving a couch on Saturday',
      description: 'Moving a couch from the porch to the upstairs room. Two people, about twenty minutes.',
      urgency: 'medium',
    },
  });
  state.requestId = data.id ?? data.request?.id;
  if (!state.requestId) throw new Error('POST /requests returned no request id');
}

/** Sam offers on the request itself (the request page's Offer button creates the match). */
export async function samOffers(state: JourneyState): Promise<void> {
  const { sam } = state.accounts;
  const data = await call('POST', `${API.request}/matches`, {
    token: sam.token,
    communityId: state.communityId,
    body: { request_id: state.requestId },
  });
  state.matchId = data.id ?? data.match?.id;
  if (!state.matchId) throw new Error('POST /matches returned no match id');
}

export async function mayaAccepts(state: JourneyState): Promise<void> {
  await call('PUT', `${API.request}/matches/${segment(state.matchId, 'match')}/accept`, {
    token: state.accounts.maya.token,
    communityId: state.communityId,
    body: {},
  });
}

export async function coordinate(state: JourneyState): Promise<void> {
  const { maya, sam } = state.accounts;
  const lines: Array<[Account, string]> = [
    [sam, 'Happy to help. Does 10am Saturday work?'],
    [maya, '10am is perfect. The couch is on the porch, I will prop the door.'],
    [sam, 'See you then.'],
  ];
  for (const [who, content] of lines) {
    await call('POST', `${API.messaging}/match/${segment(state.matchId, 'match')}/messages`, { token: who.token, body: { content } });
  }
}

/** Both people confirm the exchange; Maya then leaves private feedback for Sam. */
export async function complete(state: JourneyState): Promise<void> {
  const { maya, sam } = state.accounts;
  let last: { fully_completed?: boolean } = {};
  for (const who of [maya, sam]) {
    // 409 means the match is not completable (never accepted), so it fails the journey; a repeat completion is 200.
    last = await call('PUT', `${API.request}/matches/${segment(state.matchId, 'match')}/complete`, {
      token: who.token,
      communityId: state.communityId,
      body: {},
    });
  }
  if (last.fully_completed !== true) throw new Error('The match did not complete after both people confirmed.');
}

/** Maya's private rating of the exchange (the dashboard's rating prompt posts the same body). */
export async function mayaRates(state: JourneyState): Promise<void> {
  const { maya, sam } = state.accounts;
  await call('POST', `${API.reputation}/reputation/feedback`, {
    token: maya.token,
    body: { match_id: state.matchId, to_user_id: sam.id, community_id: state.communityId, rating: 5 },
  });
}

/** Sam turns on "Show My Karma", the profile's private self-view (users/me/settings). */
export async function samShowsOwnKarma(state: JourneyState): Promise<void> {
  await call('PATCH', `${API.auth}/users/me/settings`, {
    token: state.accounts.sam.token,
    body: { show_my_karma_to_me: true },
  });
}
