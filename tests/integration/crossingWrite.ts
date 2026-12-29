import type { Pool, PoolClient } from 'pg';

/**
 * Send a request into a row that another writer holds, then let that writer commit (Sprint 162): what a check that is
 * made outside the row's lock gets wrong. `hold` runs in an open transaction, `send` must come to wait for it, and the
 * answer is the request's. `meanwhile` runs while it waits, to look at what others can see by then.
 *
 * Whatever fails, the transaction is rolled back and the request is waited for before the connection goes back to the
 * pool, so a failure here can't leave a lock behind for the tests after it or for the clean-up.
 */
export async function crossing<T>(
  pool: Pool, hold: (client: PoolClient) => Promise<unknown>, send: () => PromiseLike<T>,
  { waitMs = 5000, meanwhile }: { waitMs?: number; meanwhile?: () => Promise<unknown> } = {},
): Promise<T> {
  const holder = await pool.connect();
  let sent: Promise<T> | undefined;
  try {
    const { rows: [{ pid }] } = await holder.query('SELECT pg_backend_pid() AS pid');
    await holder.query('BEGIN');
    await hold(holder);
    sent = Promise.resolve(send());
    sent.catch(() => undefined); // reported where it is awaited
    for (const until = Date.now() + waitMs; ;) {
      const { rows } = await pool.query('SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))', [pid]);
      if (rows.length) break;
      if (Date.now() > until) throw new Error('The request never waited for the writer before it');
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    await meanwhile?.();
    await holder.query('COMMIT');
  } catch (err) {
    await holder.query('ROLLBACK').catch(() => undefined);
    await sent?.catch(() => undefined);
    throw err;
  } finally {
    holder.release();
  }
  return sent;
}
