/**
 * Sprint 153: call the messages router as a signed-in user through a real local server. messaging-service has
 * no supertest, so its route tests share this instead of adding a dependency.
 */
import express from 'express';
import type { AddressInfo } from 'net';
import messagesRouter from '../../src/routes/messages';

export async function routerRequest(
  userId: string,
  path: string,
  init: { method?: string; body?: object } = {},
): Promise<{ status: number; text: string }> {
  const server = express();
  server.use(express.json());
  server.use((req: any, _res, next) => { req.user = { userId, email: `${userId}@example.test` }; next(); });
  server.use('/', messagesRouter);
  const listener = server.listen(0);
  try {
    const { port } = listener.address() as AddressInfo;
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method: init.method ?? 'GET',
      ...(init.body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(init.body) } : {}),
    });
    return { status: res.status, text: await res.text() };
  } finally {
    await new Promise((resolve) => listener.close(resolve));
  }
}
