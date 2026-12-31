/**
 * Sprint 147 — deterministic winner order for two real admission requests (TEST-ONLY; disposable test
 * databases only — never a migration, application code or a demo database).
 *
 * A last-slot race left to the database proves only the branch that happened to win. This helper makes each
 * contender win on purpose. It installs, in a fresh per-call schema, one BEFORE INSERT OR UPDATE trigger on
 * communities.members that acts only on the two (community, user) pairs in its gate table: such a row write
 * first takes a transaction advisory lock on that contender's own key. Two barrier clients hold the two keys.
 *
 * Since Sprint 163 an admission locks the community row before its member write and keeps it to the commit, so
 * two of them can no longer both reach their member write. The helper fires the designated winner, sees it parked
 * on its own key (inside its admission, holding the community), fires the loser, and requires the loser to be
 * blocked by the winner's own backend. It then releases the winner, awaits its committed response, checks it with
 * `assertWinner`, and only then releases the loser. An admission that writes without the lock reaches its own
 * gate instead of waiting for the winner, and the helper fails.
 *
 * What it proves: each designated contender can win while the other is already inside its own transaction. What it
 * does not prove: simultaneous arrival at the community lock. Keep the community-row-blocked contention tests for that.
 *
 * Every path releases both gates, settles both requests, returns or destroys both barrier clients, and drops
 * the schema (CASCADE removes the function and its trigger), including after a failed install, a timeout or a
 * failed winner assertion. Connections: two barrier clients plus short observer/DDL queries on `pool`.
 */
import type { Pool, PoolClient } from 'pg';
import { randomBytes, randomInt } from 'crypto';

/** Advisory-lock namespace (classid of the two-int form) for every gate. */
export const ADMISSION_GATE_NAMESPACE = 1470147;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The helper's own failures (bad input, a barrier expectation that did not hold). */
export class AdmissionOrderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AdmissionOrderError';
  }
}

export interface AdmissionOrderInput<T> {
  communityId: string;
  userIds: [string, string];
  winner: 0 | 1;
  fire: [() => PromiseLike<T>, () => PromiseLike<T>];
  /** How long each contender may take to reach the place it has to wait (default 15 s). */
  timeoutMs?: number;
}

interface GateWaiter { key: number; pid: number }

async function gateWaiters(pool: Pool, keys: number[]): Promise<GateWaiter[]> {
  return (await pool.query(
    `SELECT objid::bigint::int AS key, pid FROM pg_locks
     WHERE locktype = 'advisory' AND NOT granted AND objsubid = 2
       AND classid::bigint = $1 AND objid::bigint = ANY($2::bigint[])`,
    [ADMISSION_GATE_NAMESPACE, keys]
  )).rows;
}

/** Backends that can't go on until `pid` commits or rolls back. */
const blockedBy = async (pool: Pool, pid: number): Promise<number[]> => (await pool.query(
  `SELECT pid FROM pg_stat_activity WHERE datname = current_database() AND $1 = ANY(pg_blocking_pids(pid))`, [pid]
)).rows.map((r) => r.pid);

/** Objects in a schema named by the helper; used by tests to prove nothing is left behind. */
export async function leftoverGates(pool: Pool): Promise<{ schemas: string[]; triggers: string[]; locks: number }> {
  const schemas = (await pool.query(`SELECT nspname FROM pg_namespace WHERE nspname LIKE 's147\\_gate\\_%'`)).rows
    .map((r) => r.nspname);
  const triggers = (await pool.query(
    `SELECT tgname FROM pg_trigger WHERE tgrelid = 'communities.members'::regclass AND tgname LIKE 's147\\_gate\\_%'`
  )).rows.map((r) => r.tgname);
  const locks = Number((await pool.query(
    `SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND classid::bigint = $1`, [ADMISSION_GATE_NAMESPACE]
  )).rows[0].count);
  return { schemas, triggers, locks };
}

export async function withAdmissionOrder<T>(
  pool: Pool,
  input: AdmissionOrderInput<T>,
  assertWinner: (response: T) => void,
): Promise<[T, T]> {
  const { communityId, userIds, winner, fire } = input;
  if (!UUID.test(communityId) || !userIds.every((u) => UUID.test(u))) {
    throw new AdmissionOrderError(`withAdmissionOrder needs UUIDs, got ${JSON.stringify({ communityId, userIds })}`);
  }
  if (winner !== 0 && winner !== 1) throw new AdmissionOrderError(`winner must be 0 or 1, got ${String(winner)}`);

  const name = `s147_gate_${randomBytes(4).toString('hex')}`;
  const first = randomInt(1, 2 ** 30);
  const keys: [number, number] = [first, first + 1 + randomInt(0, 2 ** 20)];
  const barriers: Array<PoolClient | undefined> = [undefined, undefined];
  const held = [false, false];
  const settled = [false, false];
  const pending: Array<Promise<T> | undefined> = [undefined, undefined];
  let installed = false;

  // `held` clears only after a successful unlock: a failed unlock leaves the gate held, so cleanup destroys that client.
  const release = async (i: 0 | 1) => {
    if (!held[i]) return;
    await barriers[i]!.query('SELECT pg_advisory_unlock($1, $2)', [ADMISSION_GATE_NAMESPACE, keys[i]]);
    held[i] = false;
  };

  let primary: unknown;
  try {
    await pool.query(`CREATE SCHEMA ${name}`);
    installed = true;
    await pool.query(`CREATE TABLE ${name}.gate (community_id uuid NOT NULL, user_id uuid NOT NULL,
      gate_key integer NOT NULL, PRIMARY KEY (community_id, user_id))`);
    await pool.query(`CREATE FUNCTION ${name}.wait_gate() RETURNS trigger LANGUAGE plpgsql AS $gate$
      DECLARE k integer;
      BEGIN
        SELECT gate_key INTO k FROM ${name}.gate WHERE community_id = NEW.community_id AND user_id = NEW.user_id;
        IF FOUND THEN PERFORM pg_advisory_xact_lock(${ADMISSION_GATE_NAMESPACE}, k); END IF;
        RETURN NEW;
      END $gate$`);
    await pool.query(`GRANT USAGE ON SCHEMA ${name} TO PUBLIC`);
    await pool.query(`GRANT SELECT ON ${name}.gate TO PUBLIC`);
    await pool.query(`CREATE TRIGGER ${name} BEFORE INSERT OR UPDATE ON communities.members
      FOR EACH ROW EXECUTE FUNCTION ${name}.wait_gate()`);
    await pool.query(`INSERT INTO ${name}.gate VALUES ($1, $2, $3), ($1, $4, $5)`,
      [communityId, userIds[0], keys[0], userIds[1], keys[1]]);

    for (const i of [0, 1] as const) {
      barriers[i] = await pool.connect();
      await barriers[i]!.query('SELECT pg_advisory_lock($1, $2)', [ADMISSION_GATE_NAMESPACE, keys[i]]);
      held[i] = true;
    }
    const barrierPids = await Promise.all(barriers.map(async (b) => (await b!.query('SELECT pg_backend_pid() AS pid')).rows[0].pid));

    const start = (i: 0 | 1) => {
      // Promise.resolve: a supertest request is a thenable without `finally` that is sent only when awaited.
      const p = Promise.resolve().then(fire[i]);
      pending[i] = p;
      p.then(() => { settled[i] = true; }, () => { settled[i] = true; });
    };
    const until = async (there: () => Promise<boolean>, what: string) => {
      const deadline = Date.now() + (input.timeoutMs ?? 15000);
      let ok = await there();
      while (!ok && !settled.some(Boolean) && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 50));
        ok = await there();
      }
      if (ok) return;
      throw new AdmissionOrderError(`admission order expected ${what}; gate waiters ${JSON.stringify(await gateWaiters(pool, keys))} `
        + `(keys ${JSON.stringify(keys)}, settled ${JSON.stringify(settled)}, barrier pids ${JSON.stringify(barrierPids)})`);
    };

    const loser = (1 - winner) as 0 | 1;
    let winnerPid = 0;
    start(winner);
    await until(async () => {
      const parked = (await gateWaiters(pool, keys)).filter((w) => w.key === keys[winner] && !barrierPids.includes(w.pid));
      winnerPid = parked[0]?.pid;
      return parked.length === 1;
    }, 'the winner to be parked on its own gate');
    start(loser);
    await until(async () => (await blockedBy(pool, winnerPid)).length === 1, 'the loser to be blocked by the winner');

    await release(winner);
    const winnerResponse = await pending[winner]!;
    assertWinner(winnerResponse);
    await release(loser);
    const loserResponse = await pending[loser]!;
    return (winner === 0 ? [winnerResponse, loserResponse] : [loserResponse, winnerResponse]) as [T, T];
  } catch (error) {
    primary = error;
    throw error;
  } finally {
    const cleanupErrors: unknown[] = [];
    // Gates first, so a parked contender can finish; then settle both requests before touching the trigger. A gate
    // that cannot be unlocked is destroyed: ending its session frees the advisory lock the contender waits on.
    for (const i of [0, 1] as const) {
      try {
        await release(i);
      } catch (error) {
        cleanupErrors.push(error);
        barriers[i]?.release(error as Error);
        barriers[i] = undefined;
        held[i] = false;
      }
    }
    await Promise.allSettled(pending.filter(Boolean) as Promise<T>[]);
    for (const b of barriers) b?.release();
    if (installed) {
      try {
        await pool.query(`DROP SCHEMA ${name} CASCADE`);
      } catch (error) {
        cleanupErrors.push(error);
      }
    }
    if (cleanupErrors.length && primary === undefined) {
      // eslint-disable-next-line no-unsafe-finally
      throw new AdmissionOrderError(`withAdmissionOrder cleanup failed: ${cleanupErrors.map(String).join('; ')}`);
    }
  }
}
