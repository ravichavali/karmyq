import { cuttableDispatcher, deliver, type Query } from '@karmyq/shared';
import pool from '../database/db';

// expo-server-sdk is pure ESM. This service compiles with "module": "commonjs", so tsc emits the
// import() below as require('expo-server-sdk'), which loads only because Node can require() an ES
// module. Read the named `Expo` export: `.default` is the class only while Node marks a required ES
// module __esModule, and the named export does not depend on that.
// tests/regression/sprint-131-expo-push-real-sdk.test.ts runs this exact path.
let _ExpoClass: any = null;

async function getExpoClass(): Promise<any> {
  if (!_ExpoClass) {
    const mod = await import('expo-server-sdk');
    _ExpoClass = mod.Expo;
  }
  return _ExpoClass;
}

export interface Push {
  recipient: string;
  /** The person the push is about, or null when it is about nobody. The delivery gate checks both. */
  actor: string | null;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  /** Is what it says still true? Asked under the gate's locks; it must hold the row that it reads (`FOR SHARE`). */
  stillTrue?: (q: Query) => Promise<boolean>;
}

/** Push to every phone of one person, through the delivery gate. Answers false when nothing was sent. */
export async function sendPush({ recipient, actor, title, body, data, stillTrue }: Push): Promise<boolean> {
  const Expo = await getExpoClass();
  return deliver(pool, {
    channel: 'push',
    recipient,
    actor,
    load: async (q) => {
      if (stillTrue && !(await stillTrue(q))) return undefined;
      // Held like the rest: a phone that signs out, or changes hands, waits for a push that is leaving.
      const { rows } = await q('SELECT expo_push_token FROM auth.device_push_tokens WHERE user_id = $1 FOR SHARE', [recipient]);
      const tokens = rows.map((row: { expo_push_token: string }) => row.expo_push_token).filter((token) => Expo.isExpoPushToken(token));
      return tokens.length ? tokens : undefined;
    },
  }, async (tokens, signal) => {
    const expo = new Expo({ httpAgent: cuttableDispatcher(signal) });
    const send = async () => {
      for (const chunk of expo.chunkPushNotifications(tokens.map((to) => ({ to, title, body, data: data ?? {} })))) {
        for (const ticket of await expo.sendPushNotificationsAsync(chunk)) {
          if (ticket.status === 'error') {
            // A code of Expo's. Its message quotes the phone's token.
            console.error('[expoPush] Push ticket error:', ticket.details?.error ?? 'unknown');
          }
        }
      }
    };
    // Nothing can leave after the abort, so there is no need to wait for the SDK to notice it.
    await Promise.race([send(), new Promise<never>((_, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    })]);
  });
}
