/** Sprint 164: the off link of an email. It needs no sign-in, changes nothing when opened, and tells nobody anything. */
import express from 'express';
import request from 'supertest';

const mockOff = jest.fn();
jest.mock('../../src/services/notificationService', () => ({ switchEmailOff: (...args: unknown[]) => mockOff(...args) }));
import emailOff from '../../src/routes/emailOff';

const app = express().use('/notifications', emailOff);
const KEY = '11111111-2222-4333-8444-555555555555';

beforeEach(() => mockOff.mockReset().mockResolvedValue(undefined));

it('a press from a mail program turns email off, whatever it sends along', async () => {
  const res = await request(app).post(`/notifications/email-off?key=${KEY}`).type('form').send('List-Unsubscribe=One-Click');
  expect([res.status, res.body.data]).toEqual([200, { email: 'off' }]);
  expect(mockOff).toHaveBeenCalledWith(KEY);
});

it('opening it changes nothing', async () => {
  expect((await request(app).get(`/notifications/email-off?key=${KEY}`)).status).toBe(404);
  expect(mockOff).not.toHaveBeenCalled();
});

it.each(['', '?key=', '?key=nonsense', `?key=${KEY}&key=${KEY}`])('a key that is no key gets the same answer: %j', async (search) => {
  const res = await request(app).post(`/notifications/email-off${search}`);
  expect([res.status, res.body.data]).toEqual([200, { email: 'off' }]);
  expect(mockOff).not.toHaveBeenCalled();
});

it('says so when it failed, since the person would go on getting emails', async () => {
  mockOff.mockRejectedValue(new Error('away'));
  const res = await request(app).post(`/notifications/email-off?key=${KEY}`);
  expect([res.status, res.body.success]).toEqual([500, false]);
});
