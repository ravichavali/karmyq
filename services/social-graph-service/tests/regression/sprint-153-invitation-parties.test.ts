/**
 * Sprint 153 (R2, P5, R4): the invitation list shows each invitation only to its parties: the caller's sent
 * invitations (with whom they invited) and the one they received (with who invited them). Rows pass the
 * shared allowlist, so a column the query adds never reaches the response.
 */
import express from 'express';
import request from 'supertest';

const mockQuery = jest.fn();
jest.mock('../../src/config/database', () => ({ pool: { query: (...a: unknown[]) => mockQuery(...a) } }));
jest.mock('../../src/config/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() } }));
process.env.RATE_LIMIT_DISABLED = 'true';
const invitationsRouter = require('../../src/routes/invitations').default;

const C = 'c1530000-0000-4000-8000-00000000000c';
const ME = 'a1530000-0000-4000-8000-00000000000a';

function app() {
  const server = express();
  server.use((req: any, _res, next) => { req.user = { userId: ME }; next(); });
  server.use('/invitations', invitationsRouter);
  return server;
}

beforeEach(() => {
  mockQuery.mockReset();
  mockQuery.mockImplementation(async (sql: string) => {
    if (/WHERE ui\.inviter_id = \$1/.test(sql)) {
      return { rows: [{ id: 'i1', invitation_code: 'K1', invited_at: 't', invitation_accepted_at: null,
        invitee_id: 'u2', invitee_name: 'Invitee', invitee_email: 'leak@example.test' }] };
    }
    if (/WHERE ui\.invitee_id = \$1/.test(sql)) {
      return { rows: [{ id: 'i0', invitation_code: 'K0', invited_at: 't', invitation_accepted_at: 't',
        inviter_id: 'u0', inviter_name: 'Inviter', inviter_email: 'leak@example.test' }] };
    }
    return { rows: [] };
  });
});

describe('GET /invitations (R2, P5)', () => {
  it('reads only invitations the caller is a party to', async () => {
    const res = await request(app()).get('/invitations').set('x-community-id', C);
    expect(res.status).toBe(200);
    const calls = mockQuery.mock.calls.map(([sql, params]) => ({ sql: String(sql), params }));
    expect(calls.find((c) => /WHERE ui\.inviter_id = \$1/.test(c.sql))!.params).toEqual([ME, C]);
    expect(calls.find((c) => /WHERE ui\.invitee_id = \$1/.test(c.sql))!.params).toEqual([ME, C]);
  });

  it('returns exactly the allowlisted fields for each party', async () => {
    const res = await request(app()).get('/invitations').set('x-community-id', C);
    expect(Object.keys(res.body.data.sent[0]).sort()).toEqual(['accepted_at', 'id', 'invitation_code', 'invited_at', 'invitee']);
    expect(res.body.data.sent[0].invitee).toEqual({ id: 'u2', name: 'Invitee' });
    expect(Object.keys(res.body.data.received).sort()).toEqual(['accepted_at', 'id', 'invitation_code', 'invited_at', 'inviter']);
    expect(res.body.data.received.inviter).toEqual({ id: 'u0', name: 'Inviter' });
  });
});
