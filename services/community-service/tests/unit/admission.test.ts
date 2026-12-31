/** Sprint 163: who asks first, and how an admission that loses a race for a member row starts again (ADR-106). */
const mockWithTransaction = jest.fn();
jest.mock('../../src/database/db', () => ({ __esModule: true, withTransaction: (fn: unknown) => mockWithTransaction(fn) }));

import { isAdmissionRetry, LostMemberInsert, requiresJoinApproval, withAdmission } from '../../src/database/admission';

const crossed = (code: string) => Object.assign(new Error('crossed'), { code });

describe('admission', () => {
  beforeEach(() => {
    mockWithTransaction.mockReset();
    mockWithTransaction.mockImplementation((fn: (q: unknown) => unknown) => fn(jest.fn()));
  });

  it.each([['public', false], ['private', true], [null, true], ['Public', true]])('access_type %p asks first: %p', (access, asks) => {
    expect(requiresJoinApproval(access)).toBe(asks);
  });

  it('starts again in a new transaction after a lost insert, and answers with the attempt that held', async () => {
    const admit = jest.fn().mockRejectedValueOnce(new LostMemberInsert()).mockResolvedValueOnce('joined');
    await expect(withAdmission(admit)).resolves.toBe('joined');
    expect(mockWithTransaction).toHaveBeenCalledTimes(2);
  });

  it('gives up after three lost inserts, with an error that reads as “try again”', async () => {
    const error = await withAdmission(async () => { throw new LostMemberInsert(); }).catch((e) => e);
    expect(mockWithTransaction).toHaveBeenCalledTimes(3);
    expect(isAdmissionRetry(error)).toBe(true);
  });

  it.each([['40P01', true], ['40001', true], ['23505', false]])('does not start again after %s; safe to send again: %p', async (code, safe) => {
    const error = await withAdmission(async () => { throw crossed(code); }).catch((e) => e);
    expect(mockWithTransaction).toHaveBeenCalledTimes(1);
    expect(isAdmissionRetry(error)).toBe(safe);
  });
});
