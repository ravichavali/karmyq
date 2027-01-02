/**
 * Sprint 164: nothing reaches a person except through `deliver()`, which holds its locks until the hand-over is done
 * (packages/shared/src/delivery/deliver.ts). Four kinds of hand-over exist, and each is found here by the call that
 * makes it. A new one fails until it goes through the gate; PR B and PR C put "may they?" in that one place.
 */
import { Call, callsIn, insideCallTo, read, sourceFiles, where } from './sourceCalls';

const calls = sourceFiles().flatMap((file) => callsIn(file));
const outside = (found: Call[]): string[] => found.filter(({ node }) => !insideCallTo(node, 'deliver')).map(where);
const of = (callee: RegExp, more: (call: Call) => boolean = () => true): Call[] => calls.filter((call) => callee.test(call.callee) && more(call));
const firstArgument = ({ node }: Call): string => node.arguments[0]?.getText() ?? '';

it('a notice on an open stream: every write of one is in the gate', () => {
  const writes = of(/^res\.write$/);
  expect(writes.filter((call) => firstArgument(call).includes('${')).map(where)).toEqual(['services/notification-service/src/routes/notifications.ts notificationHandler']);
  // The other two say nothing about anyone: the greeting and the heartbeat.
  expect(writes.filter(({ node }) => !insideCallTo(node, 'deliver')).map(firstArgument).sort()).toEqual([
    "': heartbeat\\n\\n'", "'data: {\"type\":\"connected\"}\\n\\n'",
  ]);
});

it('a chat message on a socket: every emit of one is in the gate, and no other event carries words', () => {
  const emits = of(/\.emit$/, ({ file }) => file.startsWith('services/messaging-service/'));
  expect(emits.filter((call) => firstArgument(call) === "'new_message'").map(where)).toEqual(['services/messaging-service/src/socket/messageHandler.ts showMessage']);
  expect(outside(emits.filter((call) => firstArgument(call) === "'new_message'"))).toEqual([]);
  expect([...new Set(emits.map(firstArgument))].sort()).toEqual(["'authenticated'", "'conversation_error'", "'message_error'", "'new_message'"]);
  // What goes to the other processes holds ids only; each one runs the gate itself.
  const [published, ...more] = of(/\.publish$/, ({ file }) => file.startsWith('services/messaging-service/'));
  expect(more).toEqual([]);
  expect(published.node.arguments[1].getText().replace(/\s+/g, ' ')).toBe(
    "JSON.stringify({ type: 'message_stored', conversationId, messageId: message.id, sourceInstanceId: INSTANCE_ID, })");
});

it('a phone push: one function sends, in the gate', () => {
  expect(of(/sendPushNotificationsAsync$/).map(where)).toEqual(['services/notification-service/src/lib/expoPush.ts send']);
  expect(outside(of(/sendPushNotificationsAsync$/))).toEqual([]);
  expect(outside(of(/^send$/, ({ file }) => file.endsWith('/expoPush.ts')))).toEqual([]);
});

it('an email: one connection, one sender, in the gate', () => {
  expect(of(/^smtp\.send$|sendMail$/).map(where)).toEqual(['services/notification-service/src/email/connection.ts send']);
  const sends = of(/\bmail\.send$/);
  expect(sends.map(where)).toEqual(['services/notification-service/src/email/sender.ts sendOne']);
  expect(outside(sends)).toEqual([]);
});

it('nothing else can send: the libraries that do are imported in these files only', () => {
  const importing = (library: RegExp) => sourceFiles().filter((file) => library.test(read(file)));
  expect(importing(/(?:from|import|require)\s*\(?\s*'nodemailer/)).toEqual([
    'services/notification-service/src/email/connection.ts', 'services/notification-service/src/email/messages.ts',
  ]);
  expect(importing(/(?:from|import|require)\s*\(?\s*'expo-server-sdk/)).toEqual(['services/notification-service/src/lib/expoPush.ts']);
  expect(importing(/'(?:firebase-admin|web-push|twilio|@sendgrid\/|@aws-sdk\/client-ses|resend|mailgun|postmark)/)).toEqual([]);
  expect(importing(/exp\.host|api\.(?:sendgrid|postmarkapp|mailgun|resend)\b/)).toEqual([]);
});

it('what decides whether a message may leave is held until it has left', () => {
  // A plain SELECT under the gate can be overtaken: the offer is withdrawn or the switch turned off before the hand-over.
  const reads: Array<[string, RegExp]> = [
    ['services/notification-service/src/email/messages.ts', /exchangeOf\(q, row\.subject_id, 'hold'\)/],
    ['services/notification-service/src/email/messages.ts', /FOR SHARE OF found/],
    ['services/notification-service/src/services/preferences.ts', /global_preferences WHERE user_id = \$1 FOR SHARE/],
    ['services/notification-service/src/events/subscriber.ts', /provider\.offers WHERE id = \$1 AND status = \$2 FOR SHARE/],
    ['services/notification-service/src/lib/expoPush.ts', /device_push_tokens WHERE user_id = \$1 FOR SHARE/],
    ['services/notification-service/src/routes/notifications.ts', /WHERE id = \$1 AND user_id = \$2 FOR SHARE/],
    ['services/messaging-service/src/services/messageService.ts', /FOR SHARE OF m`/],
  ];
  expect(reads.filter(([file, held]) => !held.test(read(file)))).toEqual([]);
  // Every push that says something about an offer asks whether that is still true.
  const pushes = of(/^tryPush$/).map(({ node }) => node.getText());
  expect(pushes.filter((push) => /offer_/.test(push) && !/stillTrue: offerStill\(/.test(push))).toEqual([]);
});

it('an email is queued by the one database function that knows the limits', () => {
  expect(sourceFiles().filter((file) => /INSERT INTO notifications\.email_outbox/i.test(read(file)))).toEqual([]);
  expect(sourceFiles().filter((file) => /notifications\.queue_(?:email|resets)\(/.test(read(file)))).toEqual([
    'services/auth-service/src/db/accountEmail.ts', 'services/notification-service/src/email/outbox.ts',
  ]);
});
