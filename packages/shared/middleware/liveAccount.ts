import { JWTPayload, verifyTokenWithRotation } from './tokens';

/**
 * The live account check (Sprint 164). A signature proves that a token was issued, not that it still holds: its account
 * may be gone, or may have signed out everywhere since. Every token reader goes through `verifyLiveToken`, so
 * "signed out" takes effect on the next request, in every service.
 *
 * Each service installs the check with its own database client at start-up. Without it nobody is let in: only a test
 * run may go without, so a service that forgets refuses its requests instead of trusting old tokens.
 */
interface AccountReader {
  (sql: string, params: unknown[]): Promise<{ rows: any[] }>;
}

/** The token is well signed, but its account is gone or has signed out since. Answer 401; anything else is our fault. */
export class SessionEndedError extends Error {
  constructor() {
    super('Session ended');
    this.name = 'SessionEndedError';
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let read: AccountReader | undefined;

export function installLiveAccountCheck(reader: AccountReader | undefined): void {
  read = reader;
}

/** Throws SessionEndedError when refused. A failed lookup throws whatever the database threw: an outage is not a sign-out. */
export async function assertLiveAccount(session: Pick<JWTPayload, 'userId' | 'iat'>): Promise<void> {
  if (!read) {
    if (process.env.NODE_ENV === 'test') return;
    throw new Error('The live account check is not installed in this service');
  }
  if (!UUID.test(String(session.userId))) throw new SessionEndedError();
  const { rows } = await read(
    'SELECT extract(epoch FROM sessions_valid_from)::float8 AS valid_from FROM auth.users WHERE id = $1',
    [session.userId]
  );
  if (!rows.length) throw new SessionEndedError();
  const validFrom = rows[0].valid_from;
  if (validFrom !== null && !(typeof session.iat === 'number' && session.iat >= validFrom)) throw new SessionEndedError();
}

export async function verifyLiveToken(token: string): Promise<JWTPayload> {
  const session = verifyTokenWithRotation(token);
  await assertLiveAccount(session);
  return session;
}

/**
 * One lookup per request. A service may mount the middleware router by router, so one request can pass it many times,
 * and each pool is small. Kept for this request only: a longer cache would bring back the delay this check removes.
 */
const answered = new WeakMap<object, { token: string; session: Promise<JWTPayload> }>();

export function verifyRequestToken(req: object, token: string): Promise<JWTPayload> {
  const known = answered.get(req);
  if (known?.token === token) return known.session;
  const session = verifyLiveToken(token);
  answered.set(req, { token, session });
  return session;
}

/**
 * For a connection that outlasts its check at the door (the notice stream, the chat socket): ask again every minute,
 * and call `onEnded` once when it is refused. A failed lookup changes nothing and is asked again. Returns the stop.
 */
export const LIVE_RECHECK_MS = 60_000;

export function watchLiveAccount(session: Pick<JWTPayload, 'userId' | 'iat'>, onEnded: () => void): () => void {
  let stopped = false;
  const stop = () => { stopped = true; clearInterval(timer); };
  const timer = setInterval(() => {
    assertLiveAccount(session).catch((error) => {
      if (stopped || !(error instanceof SessionEndedError)) return;
      stop();
      onEnded();
    });
  }, LIVE_RECHECK_MS);
  timer.unref?.();
  return stop;
}
