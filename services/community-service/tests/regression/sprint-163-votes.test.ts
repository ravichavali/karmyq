/**
 * Sprint 163 (BUG-153): the parts of a vote's closing that need no database. What the locks and the clock decide is
 * proven on real SQL in tests/integration/sprint-163-votes-that-end.integration.test.ts.
 */
const mockQuery = jest.fn();
const mockPublish = jest.fn();
let mockInTransaction = false;
const mockSeen: Array<{ sql: string; inTransaction: boolean }> = [];
jest.mock('../../src/database/db', () => {
  const run = (...args: any[]) => { mockSeen.push({ sql: String(args[0]), inTransaction: mockInTransaction }); return mockQuery(...args); };
  return {
    __esModule: true,
    default: { query: run },
    query: run,
    withTransaction: async (fn: any) => {
      mockInTransaction = true;
      try { return await fn(run); } finally { mockInTransaction = false; }
    },
  };
});
jest.mock('../../src/events/publisher', () => ({
  publishEvent: (...args: any[]) => { expect(mockInTransaction).toBe(false); return mockPublish(...args); },
}));

import express from 'express';
import request from 'supertest';
import { closeExpiredVotes, passes, takeStep, tallyForReading, tallyOf } from '../../src/database/voting';
import { startVoteSweep, sweepExpiredVotes } from '../../src/services/voteSweep';
import splitsRouter from '../../src/routes/splits';
import { announceVoteClosed, announcementsSent } from '../../src/events/votes';
import { refuse } from '../../src/utils/stepRefusal';

const COMMUNITY = '20000000-0000-4000-8000-000000000001';
const USER = '10000000-0000-4000-8000-000000000001';
const split = (over: object = {}) => ({
  id: 's1', community_id: COMMUNITY, group_a_name: 'North', group_b_name: 'South', status: 'voting',
  voting_ends_at: new Date('2027-01-07T15:04:00Z'), quorum_pct: 60, approval_pct: 60, ...over,
});
/** Answers by the first pattern that matches the statement. */
const answer = (...answers: Array<[RegExp, unknown[] | Error]>) => mockQuery.mockImplementation(async (sql: string) => {
  const rows = answers.find(([pattern]) => pattern.test(sql))?.[1] ?? [];
  if (rows instanceof Error) throw rows;
  return { rows, rowCount: rows.length };
});

beforeEach(() => {
  mockSeen.length = 0;
  mockQuery.mockReset();
  mockPublish.mockReset().mockResolvedValue(null);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

describe('closing', () => {
  it('reads the clock in a statement of its own, after the lock', async () => {
    answer([/FOR UPDATE/, [split()]], [/AS past/, [{ past: false }]]);
    await takeStep('split', 's1', { phase: 'voting', allowed: async () => true, run: async () => 'done' });
    const locked = mockSeen.findIndex(({ sql }) => /FOR UPDATE/.test(sql));
    const clock = mockSeen.findIndex(({ sql }) => /clock_timestamp\(\) >= voting_ends_at/.test(sql));
    expect(locked).toBeGreaterThanOrEqual(0);
    expect(clock).toBeGreaterThan(locked);
    expect(mockSeen[locked].sql).not.toMatch(/clock_timestamp/);
  });

  it('refuses the step but keeps the rejection, and tells members after the commit', async () => {
    answer([/UPDATE communities\.split_proposals SET status = 'rejected'/, [split({ status: 'rejected' })]], [/FOR UPDATE/, [split()]], [/AS past/, [{ past: true }]]);
    const run = jest.fn();
    const result = await takeStep('split', 's1', { phase: 'voting', allowed: async () => true, run });
    expect(result).toMatchObject({ ok: false, reason: 'closed' });
    expect(run).not.toHaveBeenCalled();
    expect(mockPublish.mock.calls).toEqual([['split_vote_closed', { proposal_id: 's1', community_id: COMMUNITY, voting_ends_at: new Date('2027-01-07T15:04:00Z') }]]);
  });

  it('says nothing more about a proposal that is closed already, or was declined without a vote', async () => {
    const step = { phase: 'voting', allowed: async () => true, run: async () => undefined };
    answer([/FOR UPDATE/, [split({ status: 'rejected' })]]);
    expect(await takeStep('split', 's1', step)).toMatchObject({ reason: 'closed' });
    answer([/FOR UPDATE/, [split({ status: 'rejected', voting_ends_at: null })]]);
    expect(await takeStep('split', 's1', step)).toMatchObject({ reason: 'phase' });
    expect(mockPublish).not.toHaveBeenCalled();
  });

  it('locks a fusion\'s communities, in id order, before its proposal', async () => {
    const fusion = { id: 'f1', community_a_id: 'b', community_b_id: 'a', status: 'discussion' };
    answer([/fusion_proposals WHERE id/, [fusion]]);
    await takeStep('fusion', 'f1', { phase: 'discussion', allowed: async () => true, run: async () => undefined });
    const locks = mockSeen.filter(({ sql }) => /FOR (NO KEY )?UPDATE/.test(sql)).map(({ sql }) => sql.replace(/\s+/g, ' '));
    expect(locks).toEqual([
      expect.stringMatching(/FROM communities\.communities WHERE id = ANY\(\$1::uuid\[\]\) ORDER BY id FOR NO KEY UPDATE$/),
      expect.stringMatching(/fusion_proposals WHERE id = \$1 FOR UPDATE$/),
    ]);
  });

  it('tries every overdue proposal even when one fails, and still reports the failure', async () => {
    mockQuery.mockImplementation(async (sql: string, params: unknown[] = []) => {
      if (/SELECT id FROM communities\.split_proposals/.test(sql)) return { rows: [{ id: 'bad' }, { id: 'good' }] };
      if (/FOR UPDATE/.test(sql)) {
        if (params[0] === 'bad') throw new Error('bad row');
        return { rows: [split({ id: 'good' })] };
      }
      if (/AS past/.test(sql)) return { rows: [{ past: true }] };
      if (/SET status = 'rejected'/.test(sql)) return { rows: [split({ id: 'good', status: 'rejected' })] };
      return { rows: [] };
    });
    await expect(closeExpiredVotes('split', { limit: 50 })).rejects.toThrow('bad row');
    expect(mockPublish).toHaveBeenCalledTimes(1);
    expect(mockPublish.mock.calls[0][1]).toMatchObject({ proposal_id: 'good' });
  });
});

describe('a page whose expired vote could not be closed', () => {
  it('answers the committed phase with no voting time left, never a rejection', async () => {
    const app = express();
    app.use((req: any, _res, next) => { req.user = { userId: USER }; next(); });
    app.use('/communities', splitsRouter);
    answer(
      [/SELECT role FROM communities\.members/, [{ role: 'member' }]],
      [/SELECT id FROM communities\.split_proposals WHERE \(status = 'voting'/, [{ id: 's1' }]],
      [/FOR UPDATE/, new Error('lock timeout')],
      [/AS seconds_left/, [{ ...split(), seconds_left: 0 }]],
    );
    const res = await request(app).get(`/communities/${COMMUNITY}/splits/s1`);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ proposal: { status: 'voting' }, voting_seconds_left: 0 });
    expect(res.body.data.proposal).not.toHaveProperty('seconds_left');
    expect(mockPublish).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('could not close'), expect.any(Error));
  });
});

describe('the sweep', () => {
  beforeEach(() => { jest.useFakeTimers(); });
  afterEach(() => { jest.useRealTimers(); });

  it('looks for overdue votes of both kinds, at most fifty of each, longest overdue first', async () => {
    answer();
    await sweepExpiredVotes();
    expect(mockSeen.map(({ sql }) => sql)).toEqual([
      expect.stringMatching(/split_proposals WHERE .*clock_timestamp\(\) >= voting_ends_at\) ORDER BY voting_ends_at LIMIT \$1$/),
      expect.stringMatching(/fusion_proposals WHERE .*clock_timestamp\(\) >= voting_ends_at\) ORDER BY voting_ends_at LIMIT \$1$/),
    ]);
    expect(mockQuery.mock.calls.map(([, params]) => params)).toEqual([[50], [50]]);
  });

  it('goes on to fusions when splits fail', async () => {
    answer([/split_proposals/, new Error('down')]);
    await sweepExpiredVotes();
    expect(mockSeen.some(({ sql }) => /fusion_proposals/.test(sql))).toBe(true);
  });

  it('runs at once and every five minutes, one pass at a time, and keeps going after a failure', async () => {
    let finish!: () => void;
    const sweep = jest.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    const stop = startVoteSweep(sweep);
    expect(sweep).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(5 * 60 * 1000);
    expect(sweep).toHaveBeenCalledTimes(1); // the first is still running
    finish();
    sweep.mockRejectedValueOnce(new Error('down'));
    await jest.advanceTimersByTimeAsync(5 * 60 * 1000);
    await jest.advanceTimersByTimeAsync(5 * 60 * 1000);
    expect(sweep).toHaveBeenCalledTimes(3);
    finish();
    await stop();
  });

  it('stops, after the pass under way', async () => {
    let finish!: () => void;
    const sweep = jest.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    const stopped = jest.fn();
    const stopping = startVoteSweep(sweep)().then(stopped);
    await jest.advanceTimersByTimeAsync(0);
    expect(stopped).not.toHaveBeenCalled();
    finish();
    await stopping;
    await jest.advanceTimersByTimeAsync(60 * 60 * 1000);
    expect(sweep).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe('a notice still being handed over', () => {
  it('holds a shutdown, and neither a failure nor an earlier notice does after that', async () => {
    let handOver!: () => void;
    mockPublish.mockReturnValueOnce(new Promise<void>((resolve) => { handOver = resolve; })).mockRejectedValueOnce(new Error('redis down'));
    announceVoteClosed('split', split());
    announceVoteClosed('fusion', { id: 'f1' });
    const sent = jest.fn();
    const waiting = announcementsSent().then(sent);
    await new Promise((resolve) => setImmediate(resolve));
    expect(sent).not.toHaveBeenCalled();
    handOver();
    await waiting;
    await announcementsSent();
    expect(console.error).toHaveBeenCalledTimes(1);
  });
});

describe('a refused step', () => {
  it.each([
    ['missing', 404, 'PROPOSAL_NOT_FOUND'], ['forbidden', 403, 'ROLE_REQUIRED'], ['closed', 422, 'VOTING_CLOSED'], ['phase', 422, 'WRONG_PHASE'],
  ] as const)('%s answers %i %s', (reason, status, error) => {
    const res: any = { status: jest.fn(() => res), json: jest.fn() };
    refuse(res, { ok: false, reason, proposal: split() } as any, 'Voting is not open');
    expect(res.status).toHaveBeenCalledWith(status);
    expect(res.json).toHaveBeenCalledWith({ success: false, error, message: expect.any(String) });
  });
});

describe('counting', () => {
  const votes = (...cast: Array<[string, number]>) => cast.map(([vote, prestige_weight]) => ({ vote, prestige_weight }));
  const needed = { quorum_pct: 60, approval_pct: 60 };

  it.each([
    ['exactly at both thresholds', votes(['yes', 3], ['no', 2], ['abstain', 0]), 5, true],
    ['short of the turnout', votes(['yes', 9]), 5, false],
    ['short of the weighted majority', votes(['yes', 1], ['yes', 1], ['no', 9]), 3, false],
    ['with no votes', [], 5, false],
    ['with no members', votes(['yes', 1]), 0, false],
  ])('%s', (_what, cast, members, expected) => {
    expect(passes(tallyOf(cast, members), needed)).toBe(expected);
  });

  it('answers the tally as the pages read it', () => {
    expect(tallyForReading(votes(['yes', 2], ['no', 1]), 4, needed)).toEqual({
      total_members: 4, voted_count: 2, quorum_pct: 60, approval_pct: 60, weighted_yes: 2, weighted_total: 3, approval_ratio: 67, quorum_ratio: 50,
    });
  });
});
