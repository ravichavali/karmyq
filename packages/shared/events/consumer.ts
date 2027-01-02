import Queue from 'bull';
import { unlistedFields } from './payloads';
import { KEEP_FAILED } from './publisher';
import { consumerQueueName, eventsFor, EventConsumer } from './routes';

export type EventHandler = (job: Queue.Job) => Promise<void>;

/**
 * Attach a service's handlers to its own queue (ADR-101). Refuses to start unless the handler names
 * equal the routing table's events for `consumer` exactly: a missing handler would fail every routed
 * job, and an unrouted one is dead code on a queue that never receives it. Validation runs before any
 * worker attaches.
 */
export function startConsumerQueue(
  consumer: EventConsumer,
  handlers: Readonly<Record<string, EventHandler>>,
  redisUrl: string,
): Queue.Queue {
  const name = consumerQueueName(consumer);
  const expected = eventsFor(consumer);
  const actual = Object.keys(handlers).sort();
  const missing = expected.filter((n) => !actual.includes(n));
  const unrouted = actual.filter((n) => !expected.includes(n));
  if (missing.length || unrouted.length) {
    throw new Error(`${name} handlers do not match EVENT_ROUTES: missing [${missing.join(', ')}], unrouted [${unrouted.join(', ')}]`);
  }
  const queue = new Queue(name, redisUrl);
  queue.on('error', (error) => console.error(`${name} queue error:`, error));
  for (const event of expected) queue.process(event, handlers[event]);
  void forgetOldJobs(name, () => queue.getJobs(['completed', 'failed']));
  return queue;
}

/**
 * Jobs that were queued before jobs held ids only (Sprint 164) still hold names, titles and messages. Once they are done
 * nobody needs them, so a consumer removes them when it starts, with failed jobs over a month old. A waiting job is left:
 * it runs from its ids. Best effort: a failure here is logged and the next start tries again.
 */
export async function forgetOldJobs(name: string, finished: () => Promise<Array<Queue.Job | null>>): Promise<void> {
  try {
    const monthAgo = Date.now() - KEEP_FAILED.age * 1000;
    let removed = 0;
    for (const job of await finished()) {
      const old = (job?.finishedOn ?? Infinity) < monthAgo;
      if (job && (old || unlistedFields(job.name, job.data?.payload).length)) { await job.remove(); removed += 1; }
    }
    if (removed) console.log(`${name}: removed ${removed} finished job(s) that held more than ids, or were over a month old`);
  } catch (error) {
    console.error(`${name}: could not look for old jobs:`, error);
  }
}
