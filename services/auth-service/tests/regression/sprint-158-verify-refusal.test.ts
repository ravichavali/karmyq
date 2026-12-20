/**
 * Sprint 158 (Codex fourth narrow check, sweep): GET /auth/verify refuses (401) only a token that fails
 * its own check or has no live session. A failure on the server's side is a 500, so the phone does not
 * mistake it for being signed out and drop a prepared member's offline access.
 */
import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';
import authRoutes from '../../src/routes/auth';
import { query } from '../../src/database/db';

jest.mock('../../src/database/db');
jest.mock('../../src/events/publisher');

const app = express();
app.use(express.json());
app.use('/', authRoutes);

const token = () => jwt.sign({ userId: 'u1', email: 'a@b.c' }, process.env.JWT_SECRET as string, { expiresIn: '1h' });

describe('GET /verify: refusal versus server failure (Sprint 158)', () => {
  it('a malformed or wrongly signed token is refused with 401', async () => {
    const bad = jwt.sign({ userId: 'u1' }, 'another-secret');
    for (const t of ['not-a-token', bad]) {
      const res = await request(app).get('/verify').set('Authorization', `Bearer ${t}`);
      expect(res.status).toBe(401);
    }
  });

  it('a good token with no live session is refused with 401', async () => {
    (query as jest.Mock).mockResolvedValueOnce({ rows: [] });
    const res = await request(app).get('/verify').set('Authorization', `Bearer ${token()}`);
    expect(res.status).toBe(401);
  });

  it('a session lookup that fails is a 500, not a refusal', async () => {
    (query as jest.Mock).mockRejectedValueOnce(new Error('database unavailable'));
    const res = await request(app).get('/verify').set('Authorization', `Bearer ${token()}`);
    expect(res.status).toBe(500);
  });

  it('a good token with a live session is accepted', async () => {
    (query as jest.Mock).mockResolvedValueOnce({ rows: [{ token: 't' }] });
    const res = await request(app).get('/verify').set('Authorization', `Bearer ${token()}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ valid: true, userId: 'u1' });
  });
});
