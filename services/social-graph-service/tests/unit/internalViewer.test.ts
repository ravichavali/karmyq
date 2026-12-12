/**
 * Sprint 153 (ADR-111, R3): internalViewer reads the viewer of an internal path, batch or trust-card call
 * from x-viewer-id. It must be a UUID; the viewer becomes req.user (the rate-limit key), and no current
 * community is set.
 */

import type { NextFunction, Request, Response } from 'express';
import { internalViewer } from '../../src/middleware/internalViewer';

const VIEWER = '00000000-0000-4000-8000-000000000001';

function run(headers: Record<string, string>) {
  const req = { header: (name: string) => headers[name.toLowerCase()] } as unknown as Request & {
    user?: { userId: string; currentCommunityId?: string };
  };
  const json = jest.fn();
  const status = jest.fn(() => ({ json }));
  const res = { status } as unknown as Response;
  const next = jest.fn() as NextFunction;
  internalViewer(req, res, next);
  return { req, status, json, next };
}

describe('internalViewer', () => {
  it('sets req.user from a valid x-viewer-id and calls next', () => {
    const { req, next, status } = run({ 'x-viewer-id': VIEWER });
    expect(req.user).toEqual({ userId: VIEWER });
    expect(next).toHaveBeenCalledTimes(1);
    expect(status).not.toHaveBeenCalled();
  });

  it('sets no current community, even when one is sent', () => {
    const { req } = run({ 'x-viewer-id': VIEWER, 'x-community-id': '00000000-0000-4000-8000-000000000002' });
    expect(req.user).not.toHaveProperty('currentCommunityId');
  });

  it.each([
    ['missing', {}],
    ['empty', { 'x-viewer-id': '' }],
    ['not a uuid', { 'x-viewer-id': 'not-a-uuid' }],
  ])('answers 400 when the viewer id is %s', (_label, headers) => {
    const { req, next, status, json } = run(headers as Record<string, string>);
    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ success: false, error: 'VALIDATION_ERROR' }));
    expect(next).not.toHaveBeenCalled();
    expect(req.user).toBeUndefined();
  });
});
