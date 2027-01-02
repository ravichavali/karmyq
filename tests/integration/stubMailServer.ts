import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import net, { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import tls from 'node:tls';

/** What the server does with one command, or with a whole message (`DATA_END`). Undefined: the usual answer. */
export type Answer = string | 'hang' | 'drop' | undefined;
export interface Received { from: string; to: string; raw: string }

/**
 * A mail server on this machine that speaks just enough SMTP for the sender's real client: greeting, required TLS
 * upgrade, sign-in, messages. Its key is made at run time, so no key is in the repository.
 */
export class StubMailServer {
  readonly received: Received[] = [];
  /** Every recipient that was named to it, taken or not. */
  readonly named: string[] = [];
  connections = 0;
  answer: (command: string) => Answer = () => undefined;
  private readonly sockets = new Set<net.Socket>();
  private held: Array<() => void> = [];

  private constructor(readonly certificate: Buffer, private readonly key: Buffer, private readonly server = net.createServer()) {
    server.on('connection', (socket) => this.talk(socket));
  }

  static async start(): Promise<StubMailServer> {
    const dir = mkdtempSync(path.join(tmpdir(), 'stub-mail-'));
    try {
      execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=localhost',
        '-addext', 'subjectAltName=DNS:localhost', '-keyout', `${dir}/key.pem`, '-out', `${dir}/cert.pem`], { stdio: 'ignore' });
      const stub = new StubMailServer(readFileSync(`${dir}/cert.pem`), readFileSync(`${dir}/key.pem`));
      await new Promise<void>((resolve) => stub.server.listen(0, '127.0.0.1', resolve));
      return stub;
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  get port(): number { return (this.server.address() as AddressInfo).port; }

  /** Answer `hang`, then call this to give the usual answer after all. */
  letGo(): void { this.held.splice(0).forEach((go) => go()); }
  /** Cut every open connection, as a server does that restarts or that is tired of an idle client. */
  cutAll(): void { for (const socket of this.sockets) socket.destroy(); }
  async stop(): Promise<void> {
    this.cutAll();
    await new Promise((resolve) => this.server.close(resolve));
  }

  private talk(plain: net.Socket): void {
    this.connections += 1;
    this.sockets.add(plain);
    plain.on('close', () => this.sockets.delete(plain));
    plain.on('error', () => undefined);
    let socket: net.Socket = plain;
    let buffer = '';
    let message: string | undefined; // the text so far, while a message is being sent
    let from = '';
    let to = '';
    const reply = (usual: string, command: string, then?: () => void) => {
      const answer = this.answer(command);
      const go = () => { socket.write(`${usual}\r\n`); then?.(); };
      if (answer === 'hang') this.held.push(go);
      else if (answer === 'drop') plain.destroy();
      else if (answer) socket.write(`${answer}\r\n`);
      else go();
    };
    const line = (text: string) => {
      const command = text.toUpperCase();
      if (command.startsWith('EHLO')) {
        return reply(socket === plain ? '250-stub\r\n250 STARTTLS' : '250-stub\r\n250 AUTH PLAIN', 'EHLO');
      }
      if (command === 'STARTTLS') {
        socket.write('220 ready\r\n');
        plain.removeAllListeners('data');
        socket = new tls.TLSSocket(plain, { isServer: true, key: this.key, cert: this.certificate });
        socket.on('error', () => undefined);
        socket.on('data', read);
        return undefined;
      }
      if (socket === plain) return socket.write('530 5.7.0 Must use TLS first\r\n');
      if (command.startsWith('AUTH')) return reply('235 2.7.0 signed in', 'AUTH');
      if (command.startsWith('MAIL')) { from = address(text); return reply('250 2.1.0 ok', 'MAIL'); }
      if (command.startsWith('RCPT')) { to = address(text); this.named.push(to); return reply('250 2.1.5 ok', 'RCPT'); }
      if (command === 'DATA') return reply('354 go on', 'DATA', () => { message = ''; });
      if (command === 'RSET' || command === 'NOOP') return reply('250 2.0.0 ok', command);
      if (command === 'QUIT') { socket.end('221 2.0.0 bye\r\n'); return undefined; }
      return socket.write('502 5.5.2 no\r\n');
    };
    const read = (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      for (;;) {
        if (message !== undefined) {
          const end = buffer.startsWith('.\r\n') ? 0 : buffer.indexOf('\r\n.\r\n');
          if (end < 0) return;
          const raw = buffer.slice(0, end);
          buffer = buffer.slice(end + (end === 0 ? 3 : 5));
          message = undefined;
          const received = { from, to, raw };
          reply('250 2.0.0 taken', 'DATA_END', () => this.received.push(received));
          continue;
        }
        const end = buffer.indexOf('\r\n');
        if (end < 0) return;
        const text = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        line(text);
      }
    };
    socket.on('data', read);
    socket.write('220 stub ready\r\n');
  }
}

const address = (command: string) => command.slice(command.indexOf('<') + 1, command.indexOf('>'));

/** The plain-text half of a message, with its transfer encoding undone. */
export function plainText(raw: string): string {
  const part = raw.slice(raw.search(/content-type: text\/plain/i));
  const split = part.indexOf('\r\n\r\n');
  const head = part.slice(0, split);
  const body = part.slice(split + 4).split(/\r\n--/)[0];
  if (/base64/i.test(head)) return Buffer.from(body, 'base64').toString('utf8');
  if (!/quoted-printable/i.test(head)) return body;
  return Buffer.from(body.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16))), 'latin1')
    .toString('utf8');
}
export const header = (raw: string, name: string): string | undefined =>
  raw.slice(0, raw.indexOf('\r\n\r\n')).replace(/\r\n[ \t]+/g, ' ').match(new RegExp(`^${name}: (.*)$`, 'im'))?.[1];
