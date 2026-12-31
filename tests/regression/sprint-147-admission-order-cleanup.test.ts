/**
 * Sprint 147 (Codex review of PR #344, finding 1) — withAdmissionOrder must not hang when a gate unlock fails.
 *
 * An in-memory pool stands in for PostgreSQL. Barrier clients hold session advisory locks; each contender takes the
 * community lock (Sprint 163), parks on its own gate key and finishes once that key is free, whether unlocked or because the holding client was destroyed
 * (`release(err)`), which ends its session. The helper's real code runs unchanged. Real locks and triggers are proven
 * in tests/integration/sprint-145-admission-integrity.integration.test.ts (CI database).
 */
import type { Pool } from 'pg';
import { AdmissionOrderError, withAdmissionOrder } from '../helpers/admissionOrder';

const C = 'c1470000-0000-4000-8000-0000000000c1';
const A = 'a1470000-0000-4000-8000-0000000000a1';
const B = 'b1470000-0000-4000-8000-0000000000b1';

function fakePostgres(opts: { failUnlockFor?: 0 | 1 } = {}) {
  const holders = new Map<number, FakeClient>();
  const waiters: Array<{ key: number; pid: number; resolve: () => void }> = [];
  const gateKeys = new Map<string, number>();
  /** Contenders waiting for the community lock, and the one that holds it. */
  const queue: Array<{ pid: number; resolve: () => void }> = [];
  let admitting: number | undefined;
  const ddl: string[] = [];
  const destroyed: FakeClient[] = [];
  let connections = 0;
  let contenderPid = 100;

  const free = (key: number) => {
    holders.delete(key);
    for (const w of waiters.filter((x) => x.key === key)) {
      waiters.splice(waiters.indexOf(w), 1);
      w.resolve();
    }
  };

  class FakeClient {
    readonly index = connections++;
    readonly pid = 9000 + this.index;
    async query(sql: string, params: unknown[] = []) {
      const key = params[1] as number;
      if (/pg_advisory_lock\(/.test(sql)) {
        holders.set(key, this);
        return { rows: [] };
      }
      if (/pg_backend_pid/.test(sql)) return { rows: [{ pid: this.pid }] };
      if (/pg_advisory_unlock/.test(sql)) {
        if (opts.failUnlockFor === this.index) throw new Error('connection reset during unlock');
        if (holders.get(key) === this) free(key);
        return { rows: [{ pg_advisory_unlock: true }] };
      }
      throw new Error(`fakePostgres: unexpected client SQL: ${sql}`);
    }
    release(err?: Error) {
      if (!err) return;
      destroyed.push(this); // a destroyed client's session ends, and with it every session advisory lock it held
      for (const [k, holder] of [...holders]) if (holder === this) free(k);
    }
  }

  const pool = {
    async connect() { return new FakeClient(); },
    async query(sql: string, params: unknown[] = []) {
      if (/FROM pg_locks/.test(sql)) return { rows: waiters.map((w) => ({ key: w.key, pid: w.pid })) };
      if (/pg_blocking_pids/.test(sql)) return { rows: params[0] === admitting ? queue.map((w) => ({ pid: w.pid })) : [] };
      if (/INSERT INTO s147_gate_\w+\.gate/.test(sql)) {
        gateKeys.set(params[1] as string, params[2] as number);
        gateKeys.set(params[3] as string, params[4] as number);
      }
      ddl.push(sql.trim().split(/\s+/).slice(0, 2).join(' '));
      return { rows: [] };
    },
  };

  /** A contender: takes the community lock, parks on its user's gate key while a barrier holds it, then answers 200. */
  const contender = (userId: string) => async () => {
    const pid = ++contenderPid;
    if (admitting !== undefined) await new Promise<void>((resolve) => queue.push({ pid, resolve }));
    admitting = pid;
    const key = gateKeys.get(userId)!;
    if (holders.has(key)) await new Promise<void>((resolve) => waiters.push({ key, pid, resolve }));
    admitting = undefined;
    queue.shift()?.resolve();
    return { status: 200 };
  };

  return { pool: pool as unknown as Pool, contender, ddl, destroyed, holders, waiters };
}

/** Settle `promise` or report that it is still pending after `ms`, without leaving a timer behind. */
async function within<T>(promise: Promise<T>, ms: number) {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<{ settled: false }>((resolve) => { timer = setTimeout(() => resolve({ settled: false }), ms); });
  try {
    return await Promise.race([
      promise.then((value) => ({ settled: true as const, value, error: undefined }),
        (error: Error) => ({ settled: true as const, value: undefined, error })),
      timeout,
    ]);
  } finally {
    clearTimeout(timer);
  }
}

describe('Sprint 147 withAdmissionOrder cleanup (in-memory pool)', () => {
  it('control: a staged order releases the winner first, returns contender order and drops the schema', async () => {
    const pg = fakePostgres();
    const responses = await withAdmissionOrder(pg.pool, {
      communityId: C, userIds: [A, B], winner: 1, fire: [pg.contender(A), pg.contender(B)],
    }, (r) => expect(r.status).toBe(200));
    expect(responses).toEqual([{ status: 200 }, { status: 200 }]);
    expect(pg.ddl).toContain('DROP SCHEMA');
    expect(pg.holders.size).toBe(0);
    expect(pg.destroyed).toEqual([]);
  });

  it('refuses a loser that never waits for the winner, and still cleans up', async () => {
    const pg = fakePostgres();
    await expect(withAdmissionOrder(pg.pool, {
      communityId: C, userIds: [A, B], winner: 0, timeoutMs: 200, fire: [pg.contender(A), async () => ({ status: 200 })],
    }, () => undefined)).rejects.toBeInstanceOf(AdmissionOrderError);
    expect(pg.waiters).toEqual([]);
    expect(pg.holders.size).toBe(0);
    expect(pg.ddl).toContain('DROP SCHEMA');
  });

  it.each([
    ['the winner', 0],
    ['the loser', 1],
  ] as const)('an unlock failure on %s destroys that barrier, settles both requests and still drops the schema', async (_label, failing) => {
    const pg = fakePostgres({ failUnlockFor: failing });
    const outcome = await within(withAdmissionOrder(pg.pool, {
      communityId: C, userIds: [A, B], winner: 0, fire: [pg.contender(A), pg.contender(B)],
    }, (r) => expect(r.status).toBe(200)), 3000);

    expect(outcome.settled).toBe(true);
    expect(outcome.settled && outcome.error?.message).toBe('connection reset during unlock');
    expect(pg.waiters).toEqual([]);
    expect(pg.holders.size).toBe(0);
    expect(pg.destroyed).toHaveLength(1);
    expect(pg.ddl).toContain('DROP SCHEMA');
  });
});
