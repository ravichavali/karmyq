import Queue from 'bull';
import { EventPayload, queuedPayload } from './payloads';
import { consumerQueueName, DEDICATED_EVENTS, EVENT_ROUTES, EventConsumer, UNCONSUMED_EVENTS } from './routes';

const hasOwn = (o: object, key: string): boolean => Object.prototype.hasOwnProperty.call(o, key);

/** A failed job is kept for a month so that an operator can look at it, and then it goes (Sprint 164). */
export const KEEP_FAILED = { age: 30 * 24 * 60 * 60 };

const JOB_OPTIONS: Queue.JobOptions = {
  removeOnComplete: 100,
  removeOnFail: KEEP_FAILED,
  attempts: 3,
  backoff: { type: 'exponential', delay: 2000 },
};

export function createPublisher(source: string) {
  let redis: string | undefined;
  // Opened on first use: most services publish to one consumer (or none), and each Bull queue holds Redis connections.
  const queues = new Map<EventConsumer, Queue.Queue>();

  function queueFor(consumer: EventConsumer): Queue.Queue {
    let queue = queues.get(consumer);
    if (!queue) {
      const name = consumerQueueName(consumer);
      queue = new Queue(name, redis!, { defaultJobOptions: JOB_OPTIONS });
      queue.on('error', (error) => console.error(`Event queue ${name} error:`, error));
      queues.set(consumer, queue);
    }
    return queue;
  }

  async function initEventPublisher() {
    redis = process.env.REDIS_URL || 'redis://localhost:6379';
    console.log('✅ Event publisher ready');
  }

  /** Enqueue on the one consumer queue that handles `eventType` (ADR-101); null for an unconsumed event. */
  async function publishEvent<Name extends string>(eventType: Name, payload: EventPayload<Name>): Promise<Queue.Job | null> {
    if (!redis) throw new Error('Event queue not initialized');
    // Own keys only: a plain-object lookup of 'constructor' or 'toString' would return an inherited function.
    const consumer = hasOwn(EVENT_ROUTES, eventType) ? EVENT_ROUTES[eventType] : undefined;
    if (!consumer) {
      if (UNCONSUMED_EVENTS.has(eventType)) return null;
      const dedicated = hasOwn(DEDICATED_EVENTS, eventType) ? DEDICATED_EVENTS[eventType] : undefined;
      if (dedicated) throw new Error(`Event ${eventType} has a dedicated transport: ${dedicated.queue}`);
      throw new Error(`Event ${eventType} is not classified in packages/shared/events/routes.ts`);
    }
    const job = await queueFor(consumer).add(eventType, {
      eventType,
      payload: queuedPayload(eventType, payload),
      timestamp: new Date().toISOString(),
      source,
    });
    // The name and the job's id, never what it carries.
    console.log(`📤 Published event: ${eventType} → ${consumerQueueName(consumer)}, job ${job.id}`);
    return job;
  }

  return { initEventPublisher, publishEvent };
}
