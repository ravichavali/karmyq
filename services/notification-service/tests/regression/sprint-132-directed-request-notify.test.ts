const handlers: Record<string, (job: any) => Promise<void>> = {};
const mockQuery = jest.fn();
// A plain constructor, not jest.fn(impl): the root config's resetMocks would wipe the implementation.
jest.mock('bull', () => function MockBull() { return { process: (name: string, handler: any) => { handlers[name] = handler; }, on: () => undefined }; });
jest.mock('../../src/database/db', () => ({ query: (...args: any[]) => mockQuery(...args), getClient: async () => ({ query: (...args: any[]) => mockQuery(...args), release: () => undefined }) }));
jest.mock('../../src/lib/expoPush', () => ({ sendPush: jest.fn() }));
import { initEventSubscriber } from '../../src/events/subscriber';
beforeEach(() => {
  mockQuery.mockReset().mockImplementation(async (sql: string) => {
    if (sql.includes('FROM requests.help_requests r')) return { rows: ['O', 'A'].map(user_id => ({ user_id, requester_id: 'R', requester_name: 'Riley', title: 'Ask to borrow Ladder', inventory_item_id: 'item' })) };
    if (sql.includes('FROM auth.users')) return { rows: [{ name: 'Riley' }] };
    if (sql.includes('INSERT INTO notifications.notifications')) return { rows: [{ id: 'notification' }] };
    return { rows: [] };
  });
});
it('creates notifications for exactly the current target recipients using the real template/service, without community fan-out', async () => {
  await initEventSubscriber(); expect(typeof handlers.directed_request_created).toBe('function');
  await handlers.directed_request_created({ data: { payload: { request_id: 'ask', requester_id: 'R', inventory_item_id: 'item' } } });
  const inserts = mockQuery.mock.calls.filter(([sql]) => sql.includes('INSERT INTO notifications.notifications'));
  expect(inserts.map(([, p]) => p[0])).toEqual(['O', 'A']);
  for (const [, params] of inserts) {
    expect(params[1]).toBe('directed_request_created'); expect(params[2]).toContain('Riley asked to borrow');
    expect(params[5]).toBe('/requests/ask');
  }
  expect(mockQuery.mock.calls[0][0]).toContain("cm.role='admin'");
});
