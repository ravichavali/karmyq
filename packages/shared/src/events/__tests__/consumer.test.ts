const mockQueues: Record<string, { processed: string[]; on: jest.Mock }> = {};
jest.mock('bull', () => jest.fn().mockImplementation((name: string) => {
  const q = {
    processed: mockQueues[name]?.processed ?? [] as string[], on: jest.fn(), process: (n: string) => { q.processed.push(n); },
    getJobs: async () => [],
  };
  mockQueues[name] = q;
  return q;
}));
import { forgetOldJobs, startConsumerQueue } from '../../../events/consumer';
import { eventsFor } from '../../../events/routes';

const handlerFor = (names: string[]) => Object.fromEntries(names.map((n) => [n, async () => undefined]));

describe('startConsumerQueue', () => {
  beforeEach(() => { for (const k of Object.keys(mockQueues)) delete mockQueues[k]; });

  it('attaches exactly the routed names to the consumer queue, and opens no other queue', () => {
    startConsumerQueue('notification', handlerFor(eventsFor('notification')), 'redis://x');
    expect(Object.keys(mockQueues)).toEqual(['karmyq-events-notification']);
    expect(mockQueues['karmyq-events-notification'].processed).toEqual(eventsFor('notification'));
    expect(mockQueues['karmyq-events-notification'].on).toHaveBeenCalledWith('error', expect.any(Function));
  });

  // Sprint 164: jobs from before held names and titles, and a finished one is of no use to anyone.
  it('removes finished jobs that hold more than ids, or are over a month old, and leaves the others', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const removed: string[] = [];
    const job = (name: string, payload: object, daysAgo = 1) => ({
      name, data: { payload }, finishedOn: Date.now() - daysAgo * 86400_000, remove: async () => { removed.push(`${name} ${daysAgo}`); },
    });
    await forgetOldJobs('a queue', async () => [
      job('request_created', { request_id: id, title: 'Carry a sofa' }), job('request_created', { request_id: id }, 2),
      job('offer_submitted', { offer_id: id }, 31), job('retired_event', { any: 'words' }), null,
    ] as any);
    expect(removed).toEqual(['request_created 1', 'offer_submitted 31', 'retired_event 1']);
  });

  it('starts all the same when the finished jobs cannot be read', async () => {
    const errors = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await forgetOldJobs('a queue', async () => { throw new Error('Redis is away'); });
    expect(errors).toHaveBeenCalledWith('a queue: could not look for old jobs:', expect.any(Error));
    errors.mockRestore();
  });

  it('refuses to start with a missing handler and names it', () => {
    const names = eventsFor('notification').filter((n) => n !== 'request_created');
    expect(() => startConsumerQueue('notification', handlerFor(names), 'redis://x'))
      .toThrow('karmyq-events-notification handlers do not match EVENT_ROUTES: missing [request_created], unrouted []');
  });

  it('validates before opening its queue', () => {
    expect(() => startConsumerQueue('notification', handlerFor(['typo_event']), 'redis://x')).toThrow('handlers do not match');
    expect(Object.keys(mockQueues)).toEqual([]);
  });

  it('refuses to start with an unrouted handler and names it', () => {
    const names = [...eventsFor('notification'), 'match_completed'];
    expect(() => startConsumerQueue('notification', handlerFor(names), 'redis://x'))
      .toThrow('karmyq-events-notification handlers do not match EVENT_ROUTES: missing [], unrouted [match_completed]');
  });
});
