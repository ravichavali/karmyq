/**
 * Sprint 153 (R2, P5, R4): the invitation list shows each invitation only to its parties: the caller's sent
 * invitations (with whom they invited) and the one they received (with who invited them). Rows pass the
 * shared allowlist, so a column the query adds never reaches the response.
 */
import express from 'express';
import request from 'supertest';
import { R4_PROBE_KEY, responseOutsideAllowlists } from '../../../../tests/regression/helpers/r4-response';

const mockQuery = jest.fn();
jest.mock('../../src/config/database', () => ({ pool: { query: (...a: unknown[]) => mockQuery(...a) } }));
jest.mock('../../src/config/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() } }));
jest.mock('../../src/events/subscriber', () => ({ initEventSubscriber: jest.fn() }));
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

describe('GET /invitations/stats (R4)', () => {
  it('returns only the caller\'s own statistics through the shared allowlist', async () => {
    mockQuery.mockImplementation(async (sql: string) => (/FROM auth\.inviter_stats/.test(sql)
      ? { rows: [{ total_invitations_sent: 4, total_invitations_accepted: 2, acceptance_rate: 0.5,
        total_invitee_exchanges: 3, total_network_size: 2, bridge_score: 0.1, inviter_tier: 'silver',
        tier_updated_at: 't', user_id: ME, invitee_name: 'Leak', avg_invitee_karma: 913 }] }
      : { rows: [] }));
    const res = await request(app()).get('/invitations/stats').set('x-community-id', C);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body.data).sort()).toEqual([
      'acceptance_rate', 'bridge_score', 'inviter_tier', 'tier_updated_at', 'total_invitations_accepted',
      'total_invitations_sent', 'total_invitee_exchanges', 'total_network_size',
    ]);
  });
});

// Sprint 153 (R4, Codex PR round 2): what each invitation read really sends, with extra columns on every row.
describe('R4 response (Codex PR round 2)', () => {
  const OWN = { id: ME, audiences: ['member' as const, 'self' as const] };
  const SERVICE = 'social-graph-service';
  const leak = { email: 'leak@example.test', [R4_PROBE_KEY]: 'leak' };

  it('R4 response: GET /invitations', async () => {
    mockQuery.mockImplementation(async (sql: string) => {
      if (/WHERE ui\.inviter_id = \$1/.test(sql)) {
        return { rows: [{ id: 'i1', invitation_code: 'K1', invited_at: 't', invitation_accepted_at: null,
          invitee_id: 'u2', invitee_name: 'Invitee', invitee_email: 'leak@example.test', ...leak }] };
      }
      if (/WHERE ui\.invitee_id = \$1/.test(sql)) {
        return { rows: [{ id: 'i0', invitation_code: 'K0', invited_at: 't', invitation_accepted_at: 't',
          inviter_id: 'u0', inviter_name: 'Inviter', inviter_email: 'leak@example.test', ...leak }] };
      }
      return { rows: [] };
    });
    const res = await request(app()).get('/invitations').set('x-community-id', C);
    expect(res.status).toBe(200);
    expect(res.body.data.sent).toHaveLength(1);
    expect(res.body.data.received).not.toBeNull();
    expect(responseOutsideAllowlists(SERVICE, '/invitations', res.body, { viewer: OWN, envelope: ['sent', 'received'] })).toEqual([]);
  });

  it('R4 response: GET /invitations/stats', async () => {
    mockQuery.mockImplementation(async (sql: string) => (/FROM auth\.inviter_stats/.test(sql)
      ? { rows: [{ total_invitations_sent: 4, total_invitations_accepted: 2, acceptance_rate: 0.5,
        total_invitee_exchanges: 3, total_network_size: 2, bridge_score: 0.1, inviter_tier: 'silver',
        tier_updated_at: 't', avg_invitee_karma: 913, ...leak }] }
      : { rows: [] }));
    const res = await request(app()).get('/invitations/stats').set('x-community-id', C);
    expect(res.status).toBe(200);
    expect(res.body.data.inviter_tier).toBe('silver');
    expect(responseOutsideAllowlists(SERVICE, '/invitations/stats', res.body, { viewer: OWN })).toEqual([]);
  });

  it('R4 response: GET /invitations/validate/:code', async () => {
    mockQuery.mockImplementation(async (sql: string) => (/FROM auth\.user_invitations ui/.test(sql)
      ? { rows: [{ id: 'i9', inviter_id: 'u0', community_id: C, invitation_accepted_at: null,
        inviter_name: 'Inviter', community_name: 'Neighbours', ...leak }] }
      : { rows: [] }));
    const server = require('../../src/index').default;
    const res = await request(server).get('/invitations/validate/KARMYQ-S153-2026-AB12');
    expect(res.status).toBe(200);
    expect(res.body.data.inviter_name).toBe('Inviter');
    // A valid code holder counts as the invitee, so the preview is projected at member.
    expect(responseOutsideAllowlists(SERVICE, '/invitations/validate/:code', res.body, { viewer: { id: ME, audiences: ['member'] } })).toEqual([]);
  });
});
