/**
 * Sprint 133 PR Q (ADR-101, BUG-060, BUG-066): notification-service consumes its own queue and its
 * push handlers read the published envelope's payload. Sprint 134 PR L removed the legacy shared queue.
 */
const mockQueues: Record<string, Record<string, (job: any) => Promise<void>>> = {};
const mockQuery = jest.fn();
const mockPush = jest.fn();
// A plain constructor, not jest.fn(impl): the root config's resetMocks would wipe the implementation.
jest.mock('bull', () => function MockBull(name: string) {
  mockQueues[name] ??= {};
  return { process: (type: string, handler: any) => { mockQueues[name][type] = handler; }, on: () => undefined };
});
jest.mock('../../src/database/db', () => ({ query: (...a: any[]) => mockQuery(...a), getClient: async () => ({ query: (...a: any[]) => mockQuery(...a), release: jest.fn() }) }));
jest.mock('../../src/lib/expoPush', () => ({ sendPush: async (push: any) => mockPush(push) }));
import { eventsFor } from '@karmyq/shared';
import { initEventSubscriber } from '../../src/events/subscriber';

const envelope = (eventType: string, payload: Record<string, unknown>) => ({ data: { eventType, payload, timestamp: 't', source: 'request-service' } });

beforeAll(async () => { await initEventSubscriber(); });
beforeEach(() => { mockQuery.mockReset(); mockPush.mockReset(); });

describe('ADR-101: notification consumes its own queue', () => {
  it('attaches exactly the routed notification events to karmyq-events-notification', () => {
    expect(Object.keys(mockQueues['karmyq-events-notification']).sort()).toEqual(eventsFor('notification'));
  });

  it('opens no legacy karmyq-events queue (Sprint 134 PR L) and takes match_completed only from its completion queue', () => {
    expect(Object.keys(mockQueues).sort()).toEqual(['karmyq-completion-notification', 'karmyq-directed-notifications', 'karmyq-events-notification']);
    expect(Object.keys(mockQueues['karmyq-completion-notification'])).toEqual(['match_completed']);
  });
});

describe('BUG-066: push handlers read the published envelope', () => {
  const handler = (name: string) => mockQueues['karmyq-events-notification'][name];

  /** The provider's offer as the database has it: the people and the price come from there, not from the job (Sprint 164). */
  const offerRow = { id: 'o', price: 40, status: 'pending', provider_user_id: 'P', requester_id: 'R' };

  it('provider_went_on_duty pushes the open-request count to the provider', async () => {
    mockQuery.mockResolvedValue({ rows: [{ id: 'r1' }, { id: 'r2' }] });
    await handler('provider_went_on_duty')(envelope('provider_went_on_duty', { providerId: 'prov', providerUserId: 'P', communityIds: ['C'] }));
    expect(mockQuery).toHaveBeenCalledWith(expect.stringContaining('FROM requests.help_requests'), [['C']]);
    expect(mockPush).toHaveBeenCalledWith({
      recipient: 'P', actor: null, title: 'Requests waiting in your community',
      body: '2 open requests match your services. Tap to view.', data: { type: 'provider_on_duty', count: 2 },
    });
  });

  it.each([
    ['offer_submitted', 'offer_id', { recipient: 'R', actor: 'P', title: 'Someone offered to help', body: 'You received an offer for $40. Tap to review.', data: { type: 'offer_received' } }],
    ['offer_submitted', 'offerId', { recipient: 'R', actor: 'P', title: 'Someone offered to help', body: 'You received an offer for $40. Tap to review.', data: { type: 'offer_received' } }],
    ['offer_accepted', 'offer_id', { recipient: 'P', actor: 'R', title: 'Offer accepted!', body: 'Your offer was accepted. Check your commitments.', data: { type: 'offer_accepted' } }],
    ['offer_declined', 'offer_id', { recipient: 'P', actor: 'R', title: 'Offer declined', body: 'Your offer was not accepted this time.', data: { type: 'offer_declined' } }],
  ])('%s (%s) pushes the right person, and says whom it is about', async (name, field, push) => {
    mockQuery.mockImplementation(async (sql: string) => ({ rows: sql.includes('FROM provider.offers') ? [offerRow] : [] }));
    await handler(name)(envelope(name, { [field]: 'o' }));
    expect(mockQuery.mock.calls[0][1]).toEqual(['o']);
    expect(mockPush).toHaveBeenCalledWith({ ...push, stillTrue: expect.any(Function) });
  });

  it.each([
    ['provider_went_on_duty', { communityIds: ['C'] }],
    ['offer_submitted', { offer_id: 'gone' }],
    ['offer_accepted', {}],
    ['offer_declined', {}],
  ])('%s without its recipient sends nothing', async (name, payload) => {
    mockQuery.mockResolvedValue({ rows: [] });
    await handler(name)(envelope(name, payload));
    expect(mockPush).not.toHaveBeenCalled();
  });
});
