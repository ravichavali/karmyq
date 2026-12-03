/** Real invitation routes/acceptance; fake SQL proves wiring/rollback, not PostgreSQL locks or entropy. */
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createFakeDb, DB_NOW, pgError, type FakeDb, type FakeState } from '../helpers/fakeInvitationDb';

const mockDb: { current?: FakeDb } = {};
const mockPreview = { status: 'active', inviterStatus: 'active', missing: false, used: false };
const mockQueries: Array<{ sql: string; params: unknown[] }> = [];
const mockLogger = { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() };
jest.mock('../../src/config/logger', () => ({ logger: mockLogger }));
jest.mock('../../src/events/subscriber', () => ({ initEventSubscriber: jest.fn() }));
jest.mock('../../src/config/database', () => ({ pool: {
  connect: (...args: any[]) => (mockDb.current!.pool.connect as any)(...args),
  query: (sql: string, params: unknown[] = []) => {
    mockQueries.push({ sql, params });
    if (/FROM auth\.user_invitations ui/i.test(sql)) {
      // Model only this SQL boundary. Real predicates are also exercised by root DB integration.
      const eligibleOnly = /c\.status\s*=\s*'active'/i.test(sql) && /EXISTS[\s\S]*status\s*=\s*'active'/i.test(sql);
      const absent = mockPreview.missing || params[0] !== 'KARMYQ-S148-2026-Z9QX'
        || (eligibleOnly && (mockPreview.status !== 'active' || mockPreview.inviterStatus !== 'active'));
      return Promise.resolve({ rows: absent ? [] : [{ id: 'preview', inviter_id: 'a1480000-0000-4000-8000-00000000000a',
        community_id: 'c1480000-0000-4000-8000-00000000000c', inviter_name: '李明', community_name: 'Neighbours',
        invitation_accepted_at: mockPreview.used ? DB_NOW : null }] });
    }
    return (mockDb.current!.pool.query as any)(sql, params);
  },
} }));

process.env.RATE_LIMIT_DISABLED = 'true';
const app = require('../../src/index').default;
const { acceptInvitation } = require('../../src/services/invitationAcceptance');
const { InvitationAcceptanceError } = require('../../src/services/invitationAcceptance');
const { normalizeInvitationCode } = require('../../src/services/invitationCode');
const { presentInvitationAcceptanceError } = require('../../src/services/invitationErrors');
const C = 'c1480000-0000-4000-8000-00000000000c';
const A = 'a1480000-0000-4000-8000-00000000000a';
const B = 'b1480000-0000-4000-8000-00000000000b';
const CODE = 'KARMYQ-S148-2026-Z9QX';
const UNAVAILABLE = { success: false, error: 'INVITATION_UNAVAILABLE',
  message: 'This invitation cannot be used. Ask the person who invited you for a new link.' };
function contract(body: any) {
  const { meta, ...fields } = body;
  expect(meta).toEqual({ timestamp: expect.any(String) });
  return fields;
}
const auth = (userId = B) => `Bearer ${jwt.sign({ userId, email: 'invitee@test.invalid', communities: [] }, process.env.JWT_SECRET!)}`;
function state(): FakeState {
  return { invitations: [{ id: 'e1480000-0000-4000-8000-00000000000e', invitation_code: CODE,
    inviter_id: A, invitee_id: null, community_id: C, invitation_accepted_at: null }],
  communities: [{ id: C, status: 'active', access_type: 'private', current_members: 1, max_members: 150 }],
  members: [{ community_id: C, user_id: A, status: 'active', role: null, joined_at: DB_NOW, join_request_message: null }],
  users: { [B]: { invited_by: null, invitation_accepted_at: null } }, acceptedStats: {} };
}
const accept = (code: unknown = CODE, caller = B) => request(app).post('/invitations/accept')
  .set('Authorization', auth(caller)).send({ invitation_code: code });
const preview = (code = CODE) => request(app).get(`/invitations/validate/${encodeURIComponent(code)}`);
beforeEach(() => {
  jest.clearAllMocks(); mockQueries.length = 0;
  Object.assign(mockPreview, { status: 'active', inviterStatus: 'active', missing: false, used: false });
  mockDb.current = createFakeDb(state());
});

describe('copied codes and admission invariants', () => {
  it.each([' ', '\t\r\n', '\u00a0'])('trims surrounding %j at both real lookup boundaries', async (space) => {
    expect((await preview(`${space}${CODE}${space}`)).status).toBe(200);
    expect(mockQueries[mockQueries.length - 1]?.params).toEqual([CODE]);
    const result = await accept(`${space}${CODE}${space}`);
    expect(result.status).toBe(200);
    expect(result.body.data).toEqual({ inviter_id: A, community_id: C, accepted_at: DB_NOW.toISOString() });
    expect(mockDb.current!.state().communities[0].current_members).toBe(2);
    expect(mockDb.current!.state().acceptedStats[`${A}:${C}`]).toBe(1);
  });
  it.each([CODE.toLowerCase(), CODE.replace('S148', 'S 148')])('preserves case/interior text: %s', async (code) => {
    const before = mockDb.current!.state();
    expect(contract((await accept(code)).body)).toEqual(UNAVAILABLE);
    const lookup = mockDb.current!.calls.find(call => /WHERE invitation_code = \$1/.test(call.sql));
    expect(lookup?.params).toEqual([code]);
    expect(mockDb.current!.state()).toEqual(before);
  });
  it.each([null, 42, {}, [], '', ' \t\u00a0'])('rejects malformed input %j before connecting', async (value) => {
    const result = await accept(value);
    expect(result.status).toBe(400);
    expect(contract(result.body)).toEqual({ success: false, error: 'VALIDATION_ERROR', message: 'Invitation code must be a non-empty string' });
    expect(mockDb.current!.pool.connect).not.toHaveBeenCalled();
  });
  it('distinguishes direct invalid operation input from self-invitation internally', async () => {
    await expect(acceptInvitation({ userId: B, invitationCode: ' \t ' })).rejects.toMatchObject({ code: 'INVITATION_INPUT_INVALID' });
    expect(mockDb.current!.pool.connect).not.toHaveBeenCalled();
  });
  it('keeps a valid NULL-role inviter and commits exactly one admission', async () => {
    const result = await accept();
    expect(result.status).toBe(200);
    expect(mockDb.current!.state().users[B].invited_by).toBe(A);
    expect(mockDb.current!.state().invitations[0].invitee_id).toBe(B);
  });
  it('D1 leaves the invitation, attribution and count unchanged', async () => {
    const initial = state();
    initial.members.push({ ...initial.members[0], user_id: B });
    initial.communities[0].current_members = 2;
    mockDb.current = createFakeDb(initial);
    const result = await accept();
    expect(result.body.data).toEqual({ inviter_id: A, community_id: C, accepted_at: null, already_member: true });
    expect(mockDb.current.state()).toEqual(initial);
    expect(mockDb.current.writes()).toEqual([]);
  });
});

describe('public refusal presentation', () => {
  it.each(['missing', 'used', 'self', 'bound', 'community-missing', 'community-inactive', 'inviter-left'])(
    'groups %s without persisting anything', async (kind) => {
      const initial = state(); let caller = B;
      if (kind === 'missing') initial.invitations = [];
      if (kind === 'used') initial.invitations[0].invitation_accepted_at = DB_NOW;
      if (kind === 'self') caller = A;
      if (kind === 'bound') initial.invitations[0].invitee_id = 'd1480000-0000-4000-8000-00000000000d';
      if (kind === 'community-missing') initial.communities = [];
      if (kind === 'community-inactive') initial.communities[0].status = 'archived';
      if (kind === 'inviter-left') initial.members[0].status = 'left';
      mockDb.current = createFakeDb(initial);
      const result = await accept(CODE, caller);
      expect(result.status).toBe(400); expect(contract(result.body)).toEqual(UNAVAILABLE);
      expect(mockDb.current.state()).toEqual(initial);
      const diagnostics = JSON.stringify([mockLogger.info.mock.calls, mockLogger.warn.mock.calls, mockLogger.error.mock.calls]);
      expect(diagnostics).not.toContain(CODE);
      expect(diagnostics).toMatch(/NOT_FOUND|INVITATION_ALREADY_USED|VALIDATION_ERROR|FORBIDDEN|COMMUNITY_INACTIVE/);
    });
  it('preserves actionable capacity refusal and rolls back every write', async () => {
    const initial = state(); initial.communities[0].max_members = 1;
    mockDb.current = createFakeDb(initial);
    const result = await accept();
    expect(result.status).toBe(400); expect(result.body.error).toBe('COMMUNITY_FULL');
    expect(mockDb.current.state()).toEqual(initial);
  });
  it('preserves blocked caller restoration guidance', async () => {
    const initial = state(); initial.members.push({ ...initial.members[0], user_id: B, status: 'inactive' });
    mockDb.current = createFakeDb(initial);
    const result = await accept();
    expect(result.status).toBe(409); expect(result.body.error).toBe('MEMBERSHIP_RESTORE_REQUIRES_STAFF');
    expect(mockDb.current.state()).toEqual(initial);
  });
  it('keeps unexpected failures opaque and logs their cause', async () => {
    mockDb.current = createFakeDb(state(), { connectError: new Error('PRIVATE DATABASE FAILURE') });
    const result = await accept();
    expect(result.status).toBe(500); expect(result.body.error).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(result.body)).not.toContain('PRIVATE');
    expect(mockLogger.error).toHaveBeenCalled();
  });
  it('preserves typed transient failures', async () => {
    mockDb.current = createFakeDb(state(), { failOn: { match: /FOR UPDATE/, error: pgError('deadlock', { code: '40P01' }) } });
    const result = await accept();
    expect(result.status).toBe(503); expect(result.body.error).toBe('ADMISSION_RETRY');
    expect(mockDb.current.state()).toEqual(state());
  });
});

describe('public preview eligibility', () => {
  it('returns the existing nested preview envelope for a usable invitation', async () => {
    expect(contract((await preview()).body)).toEqual({ success: true, data: { inviter_name: '李明', community_id: C, community_name: 'Neighbours' } });
    expect(mockQueries[0].params).toEqual([CODE]);
  });
  it.each(['missing', 'used', 'community-inactive', 'inviter-left'])('refuses %s without identity', async (kind) => {
    if (kind === 'missing') mockPreview.missing = true;
    if (kind === 'used') mockPreview.used = true;
    if (kind === 'community-inactive') mockPreview.status = 'archived';
    if (kind === 'inviter-left') mockPreview.inviterStatus = 'left';
    const result = await preview();
    expect(result.status).toBe(400); expect(contract(result.body)).toEqual(UNAVAILABLE);
  });
  it('does not put the code in the explicit success diagnostic', async () => {
    await preview(); expect(JSON.stringify(mockLogger.info.mock.calls)).not.toContain(CODE);
    // Shared request logger exposure is a documented residual, not claimed redacted by this assertion.
  });
  it('rechecks inviter eligibility after a successful preview', async () => {
    expect((await preview()).status).toBe(200);
    const initial = state(); initial.members[0].status = 'left'; mockDb.current = createFakeDb(initial);
    expect(contract((await accept()).body)).toEqual(UNAVAILABLE);
    expect(mockDb.current.state()).toEqual(initial);
  });
});

describe('service-local normalization and presentation boundaries', () => {
  it.each([[` \u00a0${CODE}\t`, CODE], [CODE.toLowerCase(), CODE.toLowerCase()], ['A B', 'A B'], ['', null], [null, null]])(
    'normalizes %j without changing interior/case', (value, expected) => expect(normalizeInvitationCode(value)).toBe(expected));
  it('keeps malformed input distinct from self-invitation while preserving internal reasons', () => {
    const invalid = new InvitationAcceptanceError(400, 'INVITATION_INPUT_INVALID', 'internal input');
    const self = new InvitationAcceptanceError(400, 'VALIDATION_ERROR', 'You cannot accept your own invitation');
    expect(presentInvitationAcceptanceError(invalid)).toEqual({ status: 400, code: 'VALIDATION_ERROR', message: 'Invitation code must be a non-empty string' });
    expect(presentInvitationAcceptanceError(self)).toEqual({ status: 400, code: 'INVITATION_UNAVAILABLE', message: UNAVAILABLE.message });
    expect(self.code).toBe('VALIDATION_ERROR'); expect(self.message).toBe('You cannot accept your own invitation');
  });
});
