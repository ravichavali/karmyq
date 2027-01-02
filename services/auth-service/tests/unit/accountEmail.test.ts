/**
 * Sprint 164: the decisions of the account email modules that need no database. What the database decides (locks, limits,
 * one-time links) is in the root tests/integration/sprint-164-*.integration.test.ts.
 */
import bcrypt from 'bcryptjs';

const mockQuery = jest.fn();
jest.mock('../../src/database/db', () => ({ query: (...args: unknown[]) => mockQuery(...args) }));
import { findAccountByAddress, queueAccountEmail, queueReset } from '../../src/db/accountEmail';
import { useAccountToken } from '../../src/db/accountTokens';
import { hashPassword } from '../../src/utils/password';
import { hashToken } from '../../src/utils/refreshToken';

beforeEach(() => mockQuery.mockReset());

describe('who signs in with an address', () => {
  const [lower, upper, spaced] = ['ada@x.org', 'Ada@x.org', 'ada@x.org '].map((email) => ({ id: email, email }));
  it.each([
    ['one account, typed in another case', [lower], 'ADA@x.org', lower],
    ['two accounts, typed as one of them is written', [lower, upper], 'Ada@x.org', upper],
    ['two accounts, typed as neither is', [lower, upper], 'ADA@X.ORG', undefined],
    ['an old account with a space, typed with it', [lower, spaced], 'ada@x.org ', spaced],
    ['a space that the keyboard added', [lower], ' ada@x.org ', lower],
    ['nobody', [], 'ada@x.org', undefined],
  ])('%s', async (_name, rows, typed, expected) => {
    mockQuery.mockResolvedValue({ rows });
    expect(await findAccountByAddress(typed)).toBe(expected);
    expect(mockQuery.mock.calls[0][1]).toEqual([typed.trim()]);
  });
});

it('says whether a link was queued', async () => {
  const q = jest.fn().mockResolvedValueOnce({ rows: [{ queued: true }] }).mockResolvedValueOnce({ rows: [{ queued: false }] });
  expect(await queueAccountEmail(q, 'confirm_email', 'u')).toBe(true);
  expect(await queueAccountEmail(q, 'confirm_email', 'u')).toBe(false);
});

it('a reset asks the database the same for every address, also for one that is never written to', async () => {
  mockQuery.mockResolvedValue({ rows: [{ queued: true }] });
  for (const address of ['ada@people.local', 'maria.reyes@test.karmyq.com']) await queueReset(address);
  const [[first, member], [second, demo]] = mockQuery.mock.calls;
  mockQuery.mockResolvedValue({ rows: [{ queued: false }] });
  expect(await queueReset('ada@people.local')).toBe(false);
  expect(first).toBe(second);
  expect([member, demo]).toEqual([['ada@people.local', false], ['maria.reyes@test.karmyq.com', true]]);
});

describe('using a link', () => {
  it('locks nobody for a link that is unknown', async () => {
    const q = jest.fn().mockResolvedValue({ rows: [] });
    expect(await useAccountToken(q, 'reset_password', 'raw')).toBeUndefined();
    expect(q).toHaveBeenCalledTimes(1);
    expect(q.mock.calls[0][1]).toEqual([hashToken('raw')]); // the raw link never reaches the database
  });

  it('takes the account before the link, and removes the others of its purpose', async () => {
    const q = jest.fn(async (sql: string) => ({
      rows: /FOR UPDATE/.test(sql) ? [{ email: 'now@x.org' }] : /RETURNING/.test(sql) ? [{ email: 'then@x.org' }] : [{ user_id: 'u' }],
    }));
    expect(await useAccountToken(q, 'confirm_email', 'raw')).toEqual({ userId: 'u', sentTo: 'then@x.org', currentEmail: 'now@x.org' });
    const steps = q.mock.calls.map(([sql]) => sql);
    expect(steps.findIndex((sql) => /FOR UPDATE/.test(sql))).toBeLessThan(steps.findIndex((sql) => /DELETE/.test(sql)));
    expect(steps[steps.length - 1]).toMatch(/DELETE FROM auth\.account_tokens WHERE user_id = \$1 AND purpose = \$2/);
  });
});

it('a password is kept as a bcrypt hash at the usual cost', async () => {
  const hash = await hashPassword('a first password');
  expect(bcrypt.getRounds(hash)).toBe(10);
  expect(await bcrypt.compare('a first password', hash)).toBe(true);
});
