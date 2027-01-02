/**
 * Sprint 164: the reminder job asked the database for a column that `requests.matches` doesn't have, caught the error and
 * logged it, so no helper was ever reminded. Its unit test answers for the database and never saw it: this one is real.
 */
import { randomUUID } from 'node:crypto';
const mockPublish = jest.fn();
jest.mock('../../services/cleanup-service/src/events/publisher', () => ({ publishEvent: (...args: unknown[]) => mockPublish(...args) }));
import { createPool } from '../fixtures';
import servicePool from '../../services/cleanup-service/src/database/db';
import { sendMatchReminders } from '../../services/cleanup-service/src/jobs/matchReminderJob';

const pool = createPool();
const [asker, helper] = [randomUUID(), randomUUID()];
beforeAll(async () => {
  for (const id of [asker, helper]) await pool.query('INSERT INTO auth.users(id,name,email,password_hash) VALUES($1,$2,$3,$4)', [id, 'Ada', `${id}@people.local`, 'x']);
});
afterAll(async () => {
  await pool.query('DELETE FROM requests.help_requests WHERE requester_id=$1', [asker]);
  await pool.query('DELETE FROM auth.users WHERE id = ANY($1)', [[asker, helper]]);
  await servicePool.end();
  await pool.end();
});

it('reminds the helper who has to leave in the next quarter of an hour, with ids only', async () => {
  const match = async (leavesIn: string) => {
    const { rows: [ask] } = await pool.query(
      `INSERT INTO requests.help_requests(requester_id,title,description,category,request_type) VALUES($1,'Carry a sofa','x','other','generic') RETURNING id`, [asker]);
    const { rows: [made] } = await pool.query(
      `INSERT INTO requests.matches(request_id,responder_id,status,travel_time_minutes,scheduled_at)
       VALUES($1,$2,'matched',20,now() + interval '20 minutes' + $3::interval) RETURNING id, scheduled_at`, [ask.id, helper, leavesIn]);
    return { ask: ask.id, ...made };
  };
  const [soon] = [await match('5 minutes'), await match('1 hour')];
  await sendMatchReminders();
  const mine = mockPublish.mock.calls.filter(([, payload]) => payload.responder_id === helper);
  expect(mine).toEqual([['match_reminder', {
    match_id: soon.id, request_id: soon.ask, requester_id: asker, responder_id: helper, request_type: 'generic',
    scheduled_at: soon.scheduled_at, travel_time_minutes: 20,
  }]]);
});
