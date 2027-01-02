const mockAdds: Record<string, jest.Mock> = {};
const mockConstructed: string[] = [];
jest.mock('bull', () => jest.fn().mockImplementation((name: string) => {
  mockConstructed.push(name);
  mockAdds[name] = jest.fn().mockResolvedValue({ id: `${name}-job` });
  return { on: jest.fn(), add: mockAdds[name] };
}));
import Queue from 'bull';
import { createPublisher } from '../../../events/publisher';

describe('createPublisher (ADR-101 routed)', () => {
  beforeEach(() => { mockConstructed.length = 0; for (const k of Object.keys(mockAdds)) delete mockAdds[k]; });

  it('exposes only initEventPublisher and publishEvent', () => {
    expect(Object.keys(createPublisher('svc')).sort()).toEqual(['initEventPublisher', 'publishEvent']);
  });

  it('throws if not initialized', async () => {
    await expect(createPublisher('svc').publishEvent('request_created', {})).rejects.toThrow('Event queue not initialized');
  });

  it('opens a consumer queue only on first use, once, and never the shared karmyq-events queue', async () => {
    const p = createPublisher('svc');
    await p.initEventPublisher();
    expect(mockConstructed).toEqual([]);
    await p.publishEvent('request_created', {});
    await p.publishEvent('dibs_expired', {});
    await p.publishEvent('user_created', {});
    expect(mockConstructed).toEqual(['karmyq-events-notification']);
  });

  it('routes a notification event to the notification queue only, in the unchanged envelope', async () => {
    const p = createPublisher('request-service');
    await p.initEventPublisher();
    const request_id = '11111111-1111-4111-8111-111111111111';
    const job = await p.publishEvent('request_created', { request_id });
    expect(job).toEqual({ id: 'karmyq-events-notification-job' });
    expect(mockAdds['karmyq-events-notification']).toHaveBeenCalledTimes(1);
    expect(mockAdds['karmyq-events-notification']).toHaveBeenCalledWith('request_created', {
      eventType: 'request_created', payload: { request_id }, timestamp: expect.any(String), source: 'request-service',
    });
    expect(mockConstructed).toEqual(['karmyq-events-notification']);
  });

  it('treats the retired interaction_feedback_submitted as unclassified (Sprint 134 PR L, BUG-068)', async () => {
    const p = createPublisher('request-service');
    await p.initEventPublisher();
    await expect(p.publishEvent('interaction_feedback_submitted', { to_user_id: 'u' }))
      .rejects.toThrow('Event interaction_feedback_submitted is not classified in packages/shared/events/routes.ts');
    expect(mockConstructed).toEqual([]);
  });

  it('skips Redis for an unconsumed event and resolves null', async () => {
    const p = createPublisher('auth-service');
    await p.initEventPublisher();
    await expect(p.publishEvent('user_created', { userId: 'u' })).resolves.toBeNull();
    expect(mockConstructed).toEqual([]);
  });

  // Sprint 164: a job holds ids, numbers, times and fixed words. What a person wrote, or is called, never gets to Redis.
  it.each([
    ['a field that is not listed', { title: 'Carry a sofa' }, 'title'],
    ['words where an id belongs', { request_id: 'Carry a sofa' }, 'request_id'],
    ['words where one of a fixed set belongs', { urgency: 'my back hurts' }, 'urgency'],
    ['an object where an id belongs', { community_id: { name: 'Ada' } }, 'community_id'],
  ])('refuses %s, and in production leaves it out and says only its name', async (_what, extra, field) => {
    const p = createPublisher('svc');
    await p.initEventPublisher();
    const request_id = '11111111-1111-4111-8111-111111111111';
    const payload = { requester_id: request_id, ...extra } as any;
    await expect(p.publishEvent('request_created', payload)).rejects.toThrow(`Event request_created may not carry: ${field}`);
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const environment = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      await p.publishEvent('request_created', payload);
    } finally {
      process.env.NODE_ENV = environment;
    }
    expect(mockAdds['karmyq-events-notification'].mock.calls[0][1].payload).toEqual({ requester_id: request_id });
    expect(error.mock.calls).toEqual([[`Event request_created may not carry: ${field} (packages/shared/events/payloads.ts)`]]);
    error.mockRestore();
  });

  it('keeps a failed job for a month, not for ever', async () => {
    const p = createPublisher('svc');
    await p.initEventPublisher();
    await p.publishEvent('request_created', {});
    expect((Queue as unknown as jest.Mock).mock.calls.pop()[2].defaultJobOptions).toMatchObject({ removeOnComplete: 100, removeOnFail: { age: 30 * 86400 } });
  });

  it('throws for a dedicated event and names its transport', async () => {
    const p = createPublisher('svc');
    await p.initEventPublisher();
    await expect(p.publishEvent('match_completed', {})).rejects.toThrow('Event match_completed has a dedicated transport: karmyq-completion-dispatch');
  });

  it.each(['constructor', 'toString', 'hasOwnProperty', '__proto__'])('treats inherited key %s as unclassified, never as a route', async (name) => {
    const p = createPublisher('svc');
    await p.initEventPublisher();
    await expect(p.publishEvent(name, {})).rejects.toThrow(`Event ${name} is not classified in packages/shared/events/routes.ts`);
    expect(mockConstructed).toEqual([]);
  });

  it('throws for an unclassified event', async () => {
    const p = createPublisher('svc');
    await p.initEventPublisher();
    await expect(p.publishEvent('not_a_real_event', {})).rejects.toThrow('Event not_a_real_event is not classified in packages/shared/events/routes.ts');
  });
});
