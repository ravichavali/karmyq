import tls from 'node:tls';
import SMTPConnection from 'nodemailer/lib/smtp-connection';
import type { MailSettings } from './settings';

/**
 * Why a message or a connection failed, in the ways that matter: this one recipient was refused, this message was, the
 * mail service refused us, or the connection broke. `code` is ours. A mail server's own words can hold an address, so
 * they stay here.
 */
export class MailFailure extends Error {
  constructor(
    readonly about: 'recipient' | 'message' | 'service' | 'connection',
    readonly code: string,
    /** Trying the same message again can't help. */
    readonly permanent = false
  ) {
    super(code);
    this.name = 'MailFailure';
  }
}

/** One open, signed-in connection to the mail server. */
export interface MailConnection {
  /** Settles once the server has taken or refused the message, or when the connection is gone. An abort destroys it. */
  send(message: { from: string; to: string; raw: Buffer }, signal: AbortSignal): Promise<void>;
  /** Ask the server whether it still listens. */
  test(): Promise<void>;
  isOpen(): boolean;
  /** Called once if the connection is lost without our cutting it. */
  onLost?: () => void;
  /** Cut it off now, with nothing flushed. */
  destroy(): void;
}

interface SmtpError { code?: string; command?: string; responseCode?: number; response?: string }

/**
 * A refusal at the recipient step is about that recipient, and one after the text is about that message. 'address_forbidden'
 * names a policy: it may be about the recipient or about us, and the sender tells by how many it refuses in a row.
 */
export function readFailure(error: SmtpError): MailFailure {
  const { code, command = '', responseCode, response = '' } = error;
  if (code === 'EAUTH') return new MailFailure('service', 'sign_in_refused');
  // The library itself refuses to send to an address that can't be written in a command.
  if (code === 'EENVELOPE' && !responseCode) return new MailFailure('recipient', 'address_refused', true);
  if (!responseCode || command === 'CONN' || responseCode === 421) return new MailFailure('connection', 'connection_lost');
  const permanent = responseCode >= 500;
  if ([530, 535, 538, 454].includes(responseCode)) return new MailFailure('service', 'service_refused');
  if (command.startsWith('RCPT')) {
    if (/\b[45]\.7\.\d/.test(response)) return new MailFailure('recipient', 'address_forbidden', permanent);
    return new MailFailure('recipient', permanent ? 'address_refused' : 'address_deferred', permanent);
  }
  if (command.startsWith('DATA')) return new MailFailure('message', 'message_refused', permanent);
  return new MailFailure('service', 'service_refused');
}

const SET_UP_MS = 9_000;

/** TLS always: from the first byte on port 465, and a required upgrade on any other. */
export async function openMailConnection(settings: MailSettings, tlsOptions: tls.ConnectionOptions = {}): Promise<MailConnection> {
  const smtp = new SMTPConnection({
    host: settings.host, port: settings.port,
    secure: settings.port === 465, requireTLS: settings.port !== 465,
    connectionTimeout: SET_UP_MS, greetingTimeout: SET_UP_MS, dnsTimeout: SET_UP_MS, socketTimeout: 120_000,
    socketCloseTimeout: 0, // close() destroys the socket, so nothing waits in it to be sent later
    tls: { minVersion: 'TLSv1.2', ...tlsOptions },
  });

  let open = false;
  let lost: MailFailure | undefined;
  const waiting = new Set<(failure: MailFailure) => void>();
  let connection: MailConnection | undefined;
  const end = (failure: MailFailure, byUs = false) => {
    const wasOpen = open;
    open = false;
    lost ??= failure;
    for (const fail of [...waiting]) fail(lost);
    smtp.close();
    if (wasOpen && !byUs) connection?.onLost?.();
  };
  smtp.on('error', (error) => end(readFailure(error as SmtpError)));
  smtp.on('end', () => end(new MailFailure('connection', 'connection_lost')));

  /** One exchange with the server. Losing the connection settles it too: the library drops its callbacks then. */
  const exchange = (ask: (done: (error?: SmtpError | null) => void) => void) => new Promise<void>((resolve, reject) => {
    if (lost) return reject(lost);
    const fail = (failure: MailFailure) => { waiting.delete(fail); reject(failure); };
    waiting.add(fail);
    ask((error) => {
      if (!waiting.delete(fail)) return;
      if (error) reject(readFailure(error)); else resolve();
    });
  });

  // One conversation at a time: a check that is written into the middle of a message would spoil that message.
  let turn: Promise<unknown> = Promise.resolve();
  const alone = <T>(talk: () => Promise<T>): Promise<T> => {
    const mine = turn.then(talk);
    turn = mine.catch(() => undefined);
    return mine;
  };

  const deadline = setTimeout(() => end(new MailFailure('connection', 'connection_lost')), SET_UP_MS);
  try {
    await exchange((done) => smtp.connect(done as () => void));
    await exchange((done) => smtp.login({ user: settings.user, pass: settings.password } as any, done as any));
    open = true;
  } catch (error) {
    end(error as MailFailure);
    throw error;
  } finally {
    clearTimeout(deadline);
  }

  const cut = () => end(new MailFailure('connection', 'took_too_long'), true);
  connection = {
    isOpen: () => open,
    destroy: cut,
    test: () => alone(async () => {
      const timer = setTimeout(cut, SET_UP_MS);
      try { await exchange((done) => smtp.reset(done as any)); } finally { clearTimeout(timer); }
    }),
    send: async ({ from, to, raw }, signal) => {
      if (signal.aborted) cut();
      signal.addEventListener('abort', cut, { once: true });
      try {
        await alone(async () => {
          try {
            await exchange((done) => smtp.send({ from, to: [to], size: raw.length }, raw, done as any));
          } catch (error) {
            // After a refusal the server may still hold half an exchange; the next message starts clean or the connection goes.
            if (open) await exchange((done) => smtp.reset(done as any)).catch(cut);
            throw error;
          }
        });
      } finally {
        signal.removeEventListener('abort', cut);
      }
    },
  };
  return connection;
}
