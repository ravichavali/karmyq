/**
 * Sprint 164: the order of things inside the delivery gate. That its locks really make another change wait is proven on
 * real SQL in tests/integration/sprint-164-account-email.integration.test.ts.
 */
import { deliver, HAND_OVER_MS } from '../deliver';

const [READER, WRITER] = ['22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111'];

function database(accounts: string[] = [READER, WRITER]) {
  const log: string[] = [];
  const db = {
    connect: async () => ({
      query: async (sql: string, params?: any[]) => {
        log.push(/FOR KEY SHARE/.test(sql) ? `lock ${params![0].join(' ')}` : sql);
        return { rows: /FOR KEY SHARE/.test(sql) ? accounts.filter((id) => params![0].includes(id)).map((id) => ({ id })) : [] };
      },
      release: (broken?: unknown) => { log.push(broken ? 'discard' : 'release'); },
    }),
  };
  return { db, log };
}

it('locks both people in one order, reads, hands over, and only then lets go', async () => {
  const { db, log } = database();
  const sent = await deliver(db, {
    channel: 'live', recipient: READER, actor: WRITER,
    load: async (q) => { await q('READ'); return 'hello'; },
  }, (words) => { log.push(`show ${words}`); });
  expect(sent).toBe(true);
  expect(log).toEqual(['BEGIN', `lock ${WRITER} ${READER}`, 'READ', 'show hello', 'COMMIT', 'release']);
});

it('locks one row when nobody is named, or when someone is told about themselves', async () => {
  for (const actor of [null, READER]) {
    const { db, log } = database();
    await deliver(db, { channel: 'chat', recipient: READER, actor, load: async () => 1 }, () => undefined);
    expect(log[1]).toBe(`lock ${READER}`);
  }
});

it.each([
  ['the recipient is gone', [WRITER]],
  ['the person it names is gone', [READER]],
])('hands nothing over when %s', async (_name, accounts) => {
  const { db, log } = database(accounts);
  const load = jest.fn();
  const handOver = jest.fn();
  expect(await deliver(db, { channel: 'push', recipient: READER, actor: WRITER, load }, handOver)).toBe(false);
  expect([load.mock.calls.length, handOver.mock.calls.length]).toEqual([0, 0]);
  expect(log.slice(-2)).toEqual(['ROLLBACK', 'release']);
});

it('hands nothing over when what it says no longer holds', async () => {
  const { db, log } = database();
  const handOver = jest.fn();
  expect(await deliver(db, { channel: 'email', recipient: READER, actor: null, load: async () => undefined }, handOver)).toBe(false);
  expect(handOver).not.toHaveBeenCalled();
  expect(log).not.toContain('COMMIT');
});

it('keeps what was written for a message whose hand-over failed, and says that it failed', async () => {
  const { db, log } = database();
  await expect(deliver(db, { channel: 'email', recipient: READER, actor: null, load: async () => 1 }, () => { throw new Error('refused'); }))
    .rejects.toThrow('refused');
  expect(log).toContain('COMMIT');
  expect(log[log.length - 1]).toBe('release');
});

describe('over the network', () => {
  beforeEach(() => { jest.useFakeTimers(); });
  afterEach(() => { jest.useRealTimers(); });

  it('gives a hand-over ten seconds, tells it to stop, and holds the locks until it has', async () => {
    const { db, log } = database();
    const sending = deliver(db, { channel: 'push', recipient: READER, actor: null, load: async () => 1 }, (_facts, signal) => (
      new Promise((_, reject) => { signal.addEventListener('abort', () => { log.push('cut off'); reject(signal.reason); }); })));
    const outcome = expect(sending).rejects.toThrow('longer than ten seconds');
    await jest.advanceTimersByTimeAsync(HAND_OVER_MS - 1);
    expect(log[log.length - 1]).not.toBe('cut off');
    await jest.advanceTimersByTimeAsync(1);
    await outcome;
    expect(log.slice(-3)).toEqual(['cut off', 'COMMIT', 'release']);
    expect(HAND_OVER_MS).toBe(10_000);
  });

  it('hands over one push and one email at a time, and a failed one does not hold up the next', async () => {
    const underWay: Record<string, number> = { push: 0, email: 0 };
    const most = { ...underWay };
    const send = (channel: 'push' | 'email', fails = false) => deliver(database().db, { channel, recipient: READER, actor: null, load: async () => 1 }, async () => {
      underWay[channel] += 1;
      most[channel] = Math.max(most[channel], underWay[channel]);
      await new Promise((resolve) => setTimeout(resolve, 100));
      underWay[channel] -= 1;
      if (fails) throw new Error('refused');
    });
    const all = Promise.allSettled([send('push', true), send('push'), send('email'), send('push'), send('email')]);
    await jest.advanceTimersByTimeAsync(1000);
    expect((await all).map(({ status }) => status)).toEqual(['rejected', 'fulfilled', 'fulfilled', 'fulfilled', 'fulfilled']);
    expect(most).toEqual({ push: 1, email: 1 });
  });
});
