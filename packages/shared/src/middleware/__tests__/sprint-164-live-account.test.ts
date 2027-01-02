/**
 * Sprint 164: a token is only as good as the account behind it. A good signature gets nobody in when the account is gone
 * or has signed out since, and a database that doesn't answer is our failure, never the member's.
 */
import jwt from 'jsonwebtoken';
import { authMiddleware, optionalAuthMiddleware } from '../../../middleware/auth';
import {
  assertLiveAccount, installLiveAccountCheck, LIVE_RECHECK_MS, SessionEndedError, verifyLiveToken, watchLiveAccount,
} from '../../../middleware/liveAccount';

process.env.JWT_SECRET = 'test-jwt-secret';
const ID = '11111111-1111-4111-8111-111111111111';
const NOW = Math.floor(Date.now() / 1000);
const tokenFrom = (iat: number, userId = ID) => jwt.sign({ userId, email: 'a@b.c', communities: [], iat }, 'test-jwt-secret', { expiresIn: '1h' });
const read = jest.fn();
const accountFrom = (validFrom: number | null) => read.mockResolvedValue({ rows: [{ valid_from: validFrom }] });

const response = () => {
  const res: any = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};
async function ask(middleware: typeof authMiddleware, token: string, req: any = { method: 'GET', headers: { authorization: `Bearer ${token}` } }) {
  const res = response();
  const next = jest.fn();
  await middleware(req, res, next);
  return { req, next, status: res.status.mock.calls[0]?.[0] as number | undefined, body: res.json.mock.calls[0]?.[0] };
}

beforeEach(() => {
  read.mockReset();
  installLiveAccountCheck(read);
});
afterEach(() => installLiveAccountCheck(undefined));

describe('the account decides', () => {
  it.each([
    ['one that never signed out', null, NOW, true],
    ['a token from before they signed out', NOW, NOW - 1, false],
    ['a token from the second in which a new beginning starts', NOW, NOW, true],
    ['a token from after it', NOW - 10, NOW, true],
  ])('%s', async (_name, validFrom, iat, holds) => {
    accountFrom(validFrom);
    const answer = verifyLiveToken(tokenFrom(iat));
    if (holds) await expect(answer).resolves.toMatchObject({ userId: ID, iat });
    else await expect(answer).rejects.toBeInstanceOf(SessionEndedError);
  });

  it('a token with no issue time is refused once the account has signed out', async () => {
    accountFrom(NOW);
    await expect(assertLiveAccount({ userId: ID })).rejects.toBeInstanceOf(SessionEndedError);
  });

  it('an account that is gone, and an id that is none, are refused; the second costs no query', async () => {
    read.mockResolvedValue({ rows: [] });
    await expect(verifyLiveToken(tokenFrom(NOW))).rejects.toBeInstanceOf(SessionEndedError);
    read.mockClear();
    await expect(verifyLiveToken(tokenFrom(NOW, 'demo-user'))).rejects.toBeInstanceOf(SessionEndedError);
    expect(read).not.toHaveBeenCalled();
  });
});

describe('the middleware', () => {
  it('answers 401 for an ended session, and a route for everyone carries on without them', async () => {
    accountFrom(NOW);
    const closed = await ask(authMiddleware, tokenFrom(NOW - 60));
    expect([closed.status, closed.next.mock.calls.length]).toEqual([401, 0]);
    const open = await ask(optionalAuthMiddleware, tokenFrom(NOW - 60));
    expect([open.status, open.next.mock.calls.length, open.req.user]).toEqual([undefined, 1, undefined]);
  });

  it.each([['authMiddleware', authMiddleware], ['optionalAuthMiddleware', optionalAuthMiddleware]])('%s answers 500 when the database fails, not 401', async (_name, middleware) => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    read.mockRejectedValue(new Error('connection refused'));
    const { status, next } = await ask(middleware, tokenFrom(NOW));
    expect([status, next.mock.calls.length]).toEqual([500, 0]);
    error.mockRestore();
  });

  it('reads the account once for a request, however often the middleware is mounted, and again for the next one', async () => {
    accountFrom(null);
    const { req } = await ask(authMiddleware, tokenFrom(NOW));
    for (let i = 0; i < 10; i += 1) await ask(authMiddleware, '', req);
    expect(read).toHaveBeenCalledTimes(1);
    await ask(authMiddleware, tokenFrom(NOW));
    expect(read).toHaveBeenCalledTimes(2);
  });
});

it('lets nobody in where the check was never installed, except in a test run', async () => {
  installLiveAccountCheck(undefined);
  const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  const environment = process.env.NODE_ENV;
  try {
    for (const name of ['production', 'development', 'staging', undefined]) {
      if (name === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = name;
      expect((await ask(authMiddleware, tokenFrom(NOW))).status).toBe(500);
    }
  } finally {
    process.env.NODE_ENV = environment;
    error.mockRestore();
  }
  expect((await ask(authMiddleware, tokenFrom(NOW))).next).toHaveBeenCalledTimes(1);
});

describe('a connection that stays open', () => {
  beforeEach(() => { jest.useFakeTimers(); });
  afterEach(() => { jest.useRealTimers(); });

  it('is asked again every minute and ends once, when the account says so and not when the database is away', async () => {
    accountFrom(null);
    const ended = jest.fn();
    watchLiveAccount({ userId: ID, iat: NOW }, ended);
    await jest.advanceTimersByTimeAsync(LIVE_RECHECK_MS);
    read.mockRejectedValueOnce(new Error('connection refused'));
    await jest.advanceTimersByTimeAsync(LIVE_RECHECK_MS);
    expect(read).toHaveBeenCalledTimes(2);
    expect(ended).not.toHaveBeenCalled();
    accountFrom(NOW + 1);
    await jest.advanceTimersByTimeAsync(LIVE_RECHECK_MS * 3);
    expect(ended).toHaveBeenCalledTimes(1);
    expect(LIVE_RECHECK_MS).toBeLessThanOrEqual(60_000);
  });

  it('is left alone after it was closed', async () => {
    accountFrom(NOW + 1);
    const ended = jest.fn();
    watchLiveAccount({ userId: ID, iat: NOW }, ended)();
    await jest.advanceTimersByTimeAsync(LIVE_RECHECK_MS * 2);
    expect(read).not.toHaveBeenCalled();
    expect(ended).not.toHaveBeenCalled();
  });
});
