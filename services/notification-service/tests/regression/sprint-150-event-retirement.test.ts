const mockQueues: Record<string, Record<string, (job: any) => Promise<void>>> = {};

jest.mock('bull', () => function MockBull(name: string) {
  mockQueues[name] ??= {};
  return {
    process: (type: string, handler: any) => { mockQueues[name][type] = handler; },
    on: () => undefined,
  };
});
jest.mock('../../src/database/db', () => ({ query: jest.fn() }));
jest.mock('../../src/services/notificationService', () => ({ createNotification: jest.fn() }));
jest.mock('../../src/lib/expoPush', () => ({ sendPush: jest.fn() }));

import { eventsFor } from '@karmyq/shared';
import { initEventSubscriber } from '../../src/events/subscriber';

const remainingRoutes = [
  'dibs_accepted', 'dibs_declined', 'dibs_expired', 'dibs_submitted', 'fusion_vote_closed', 'fusion_vote_started',
  'join_request_created', 'match_accepted', 'match_cancelled', 'match_created', 'match_reminder', 'offer_accepted', 'offer_declined',
  'offer_submitted', 'preferred_provider_selected', 'provider_review_received',
  'provider_went_on_duty', 'request_created', 'split_vote_closed', 'split_vote_started',
];

beforeAll(async () => { await initEventSubscriber(); });

describe('Sprint 150 dormant karma event retirement', () => {
  it('registers exactly the twenty live routed handlers and no karma_awarded handler or route', () => {
    expect(Object.keys(mockQueues['karmyq-events-notification']).sort()).toEqual(remainingRoutes);
    expect(eventsFor('notification')).toEqual(remainingRoutes);
    expect(mockQueues['karmyq-events-notification']).not.toHaveProperty('karma_awarded');
  });

  it('preserves only the dedicated completion and directed registrations', () => {
    expect(Object.keys(mockQueues).sort()).toEqual([
      'karmyq-completion-notification', 'karmyq-directed-notifications', 'karmyq-events-notification',
    ]);
    expect(Object.keys(mockQueues['karmyq-completion-notification'])).toEqual(['match_completed']);
    expect(Object.keys(mockQueues['karmyq-directed-notifications'])).toEqual(['directed_request_created']);
  });
});
