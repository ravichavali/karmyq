/**
 * The delivery gate (Sprint 164). Storing a notice and telling someone are two moments, and something that forbids the
 * telling can commit between them. So everything that leaves Karmyq towards a person goes through `deliver`: a live
 * notice, a phone push, an email and a chat message on a socket.
 *
 * It locks the accounts of the recipient and of the person named, reads what the message needs, and hands the message
 * over while it still holds the locks. A change that must stop a message takes the account row `FOR UPDATE`: it waits for
 * a hand-over that has begun, or it commits first and the hand-over never starts.
 *
 * tests/regression/sprint-164-delivery-gate.test.ts fails on a hand-over that is made anywhere else.
 */
export type Query = (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>;

interface Connection {
  query: (sql: string, params?: any[]) => Promise<any>;
  release: (error?: Error | boolean) => void;
}

export interface Delivery<Facts> {
  /** Email and push go over the network: one of each at a time, ten seconds each. The other two are a local write. */
  channel: 'live' | 'chat' | 'push' | 'email';
  recipient: string;
  /** The person the message names or comes from. `null` says that it names nobody, and is never a default. */
  actor: string | null;
  /**
   * Read, under the locks, what the message needs. Undefined means that it no longer holds, and nothing is sent. A row
   * whose change must stop the message, such as an offer or a switch, is read `FOR SHARE`, or it can change before the
   * message leaves.
   */
  load: (q: Query) => Promise<Facts | undefined>;
}

export const HAND_OVER_MS = 10_000;

const ACCOUNTS = 'SELECT id FROM auth.users WHERE id = ANY($1::uuid[]) ORDER BY id FOR KEY SHARE';

// One hand-over over the network at a time for each channel, so that slow providers leave connections for everyone else.
const line: Partial<Record<Delivery<unknown>['channel'], Promise<unknown>>> = {};
function takeTurns<T>(channel: Delivery<unknown>['channel'], run: () => Promise<T>): Promise<T> {
  const turn = (line[channel] ?? Promise.resolve()).then(run, run);
  line[channel] = turn.catch(() => undefined);
  return turn;
}

/**
 * Hand over, or answer false when it may not go. `handOver` gets a signal when it goes over the network: when it aborts,
 * `handOver` must destroy its connection before it settles, because the locks are released right after.
 *
 * What `load` wrote is kept even when the hand-over fails, because a message whose answer was lost may have arrived.
 */
export async function deliver<Facts>(
  db: { connect: () => Promise<Connection> },
  delivery: Delivery<Facts>,
  handOver: (facts: Facts, signal: AbortSignal) => void | Promise<void>
): Promise<boolean> {
  const overNetwork = delivery.channel === 'email' || delivery.channel === 'push';
  return overNetwork
    ? takeTurns(delivery.channel, () => withinLocks(db, delivery, (facts) => withDeadline((signal) => handOver(facts, signal))))
    : withinLocks(db, delivery, (facts) => handOver(facts, new AbortController().signal));
}

async function withinLocks<Facts>(
  db: { connect: () => Promise<Connection> },
  { recipient, actor, load }: Delivery<Facts>,
  handOver: (facts: Facts) => void | Promise<void>
): Promise<boolean> {
  const people = [...new Set(actor === null ? [recipient] : [recipient, actor])].sort();
  const client = await db.connect();
  const q: Query = (sql, params) => client.query(sql, params as any[]);
  let broken: Error | undefined;
  let failure: { error: unknown } | undefined;
  try {
    await q('BEGIN');
    const present = await q(ACCOUNTS, [people]);
    const facts = present.rows.length === people.length ? await load(q) : undefined;
    if (facts === undefined) {
      await q('ROLLBACK');
      return false;
    }
    try { await handOver(facts); } catch (error) { failure = { error }; }
    await q('COMMIT');
  } catch (error) {
    await q('ROLLBACK').catch((failed: Error) => { broken = failed; });
    throw error;
  } finally {
    client.release(broken);
  }
  if (failure) throw failure.error;
  return true;
}

async function withDeadline(handOver: (signal: AbortSignal) => void | Promise<void>): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('The hand-over took longer than ten seconds')), HAND_OVER_MS);
  try {
    await handOver(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}
