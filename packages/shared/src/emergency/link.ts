/**
 * The encrypted local link between a phone and the one-radio gateway (Sprint 158, plan Task 7).
 *
 * Ravi chose (Task 2, choice 2) a channel pinned to the gateway key from its QR code instead of local
 * TLS. The QR carries the 32-byte fingerprint (SHA-256) of the gateway's link signing key.
 *
 *   ClientHello  version, type, purpose (setup | member), client ephemeral P-256 key, 16-byte nonce
 *   ServerHello  version, type, gateway link key, server ephemeral key, nonce, link-key signature
 *                over the context and both hellos
 *   keys         HKDF-SHA256(ECDH x, salt = transcript hash, "c2s" | "s2c")
 *   records      AES-256-GCM, nonce = 4 zero bytes + 64-bit counter, AAD = transcript hash + direction;
 *                counters only go up, so a replayed, reordered or dropped record closes the link
 *
 * The client then proves who it is inside the link by signing `clientProofMessage(transcript)` with
 * its admin or member key. Messages are ASCII JSON with hex byte fields. On the wire each message is
 * a 4-byte big-endian length and the body, bounded by MAX_LINK_MESSAGE.
 */
import { ascii, concat, equalBytes, readU32, u32 } from './bytes';
import type { EmergencyCrypto, EmergencySigner } from './types';

export const LINK_VERSION = 1;
export const LINK_PURPOSE = { setup: 1, member: 2 } as const;
export type LinkPurpose = (typeof LINK_PURPOSE)[keyof typeof LINK_PURPOSE];
export const MAX_LINK_MESSAGE = 4096;
export const MAX_LINK_PLAINTEXT = MAX_LINK_MESSAGE - 16;
const CLIENT_HELLO_BYTES = 2 + 1 + 33 + 16;
const SERVER_HELLO_BYTES = 2 + 33 + 33 + 16 + 64;
const CONTEXT = ascii('karmyq-emergency-link-v1');

export interface LinkCrypto extends EmergencyCrypto {
  randomBytes(length: number): Uint8Array;
  /** A fresh software P-256 key; `agree` returns the 32-byte ECDH x-coordinate. */
  ephemeral(): { publicKey: Uint8Array; agree(peerPublicKey: Uint8Array): Uint8Array };
  hkdf(ikm: Uint8Array, salt: Uint8Array, info: Uint8Array, length: number): Uint8Array;
  seal(key: Uint8Array, nonce: Uint8Array, aad: Uint8Array, plaintext: Uint8Array): Uint8Array;
  /** Throws when authentication fails. */
  open(key: Uint8Array, nonce: Uint8Array, aad: Uint8Array, sealed: Uint8Array): Uint8Array;
}

export class LinkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LinkError';
  }
}

/** Length-prefix one message for the socket. */
export function frameLinkMessage(body: Uint8Array): Uint8Array {
  if (body.length === 0 || body.length > MAX_LINK_MESSAGE) throw new LinkError('link message size');
  return concat(u32(body.length), body);
}

/** Splits a byte stream back into messages; an oversized or empty length closes the link. */
export class LinkMessageReader {
  private buffer: Uint8Array = new Uint8Array(0);

  push(chunk: Uint8Array): Uint8Array[] {
    this.buffer = concat(this.buffer, chunk);
    const out: Uint8Array[] = [];
    while (this.buffer.length >= 4) {
      const length = readU32(this.buffer, 0);
      if (length === 0 || length > MAX_LINK_MESSAGE) throw new LinkError('link message size');
      if (this.buffer.length < 4 + length) break;
      out.push(this.buffer.slice(4, 4 + length));
      this.buffer = this.buffer.slice(4 + length);
    }
    return out;
  }
}

export function linkFingerprint(crypto: EmergencyCrypto, linkPublicKey: Uint8Array): Uint8Array {
  return crypto.sha256(linkPublicKey);
}

/** What the client signs inside the link to prove its admin or member key. */
export function clientProofMessage(transcript: Uint8Array): Uint8Array {
  return concat(ascii('karmyq-emergency-link-client-v1'), transcript);
}

class Records {
  private sendCounter = 0;
  private receiveCounter = 0;

  constructor(
    private readonly crypto: LinkCrypto,
    private readonly sendKey: Uint8Array,
    private readonly receiveKey: Uint8Array,
    private readonly sendAad: Uint8Array,
    private readonly receiveAad: Uint8Array,
  ) {}

  private static nonce(counter: number): Uint8Array {
    return concat(new Uint8Array(4), u32(Math.floor(counter / 0x100000000)), u32(counter >>> 0));
  }

  seal(plaintext: Uint8Array): Uint8Array {
    if (plaintext.length > MAX_LINK_PLAINTEXT) throw new LinkError('link record too large');
    const counter = this.sendCounter++;
    return concat(u32(Math.floor(counter / 0x100000000)), u32(counter >>> 0), this.crypto.seal(this.sendKey, Records.nonce(counter), this.sendAad, plaintext));
  }

  open(record: Uint8Array): Uint8Array {
    if (record.length < 8 + 16) throw new LinkError('link record malformed');
    const counter = readU32(record, 0) * 0x100000000 + readU32(record, 4);
    if (counter !== this.receiveCounter) throw new LinkError('link record out of order');
    let plaintext: Uint8Array;
    try {
      plaintext = this.crypto.open(this.receiveKey, Records.nonce(counter), this.receiveAad, record.slice(8));
    } catch {
      throw new LinkError('link record failed authentication');
    }
    this.receiveCounter++;
    return plaintext;
  }
}

export interface LinkSession {
  purpose: LinkPurpose;
  /** Binds client proofs to this session. */
  transcript: Uint8Array;
  seal(message: LinkMessage): Uint8Array;
  open(record: Uint8Array): LinkMessage;
}

function session(crypto: LinkCrypto, purpose: LinkPurpose, sharedX: Uint8Array, transcript: Uint8Array, isClient: boolean): LinkSession {
  const c2s = crypto.hkdf(sharedX, transcript, ascii('karmyq-emergency-link-v1 c2s'), 32);
  const s2c = crypto.hkdf(sharedX, transcript, ascii('karmyq-emergency-link-v1 s2c'), 32);
  const aadC = concat(transcript, Uint8Array.of(1));
  const aadS = concat(transcript, Uint8Array.of(2));
  const records = isClient ? new Records(crypto, c2s, s2c, aadC, aadS) : new Records(crypto, s2c, c2s, aadS, aadC);
  return {
    purpose,
    transcript,
    seal: (m) => records.seal(encodeLinkMessage(m)),
    open: (r) => decodeLinkMessage(records.open(r)),
  };
}

/** Client side: start a handshake toward a gateway whose link fingerprint the QR code gave. */
export function startClientHandshake(crypto: LinkCrypto, purpose: LinkPurpose, pinnedFingerprint: Uint8Array) {
  if (pinnedFingerprint.length !== 32) throw new LinkError('link fingerprint must be 32 bytes');
  const eph = crypto.ephemeral();
  const hello = concat(Uint8Array.of(LINK_VERSION, 1, purpose), eph.publicKey, crypto.randomBytes(16));
  return {
    hello,
    /** Verify the gateway's reply against the pinned fingerprint and derive the session. */
    finish(serverHello: Uint8Array): LinkSession {
      if (serverHello.length !== SERVER_HELLO_BYTES || serverHello[0] !== LINK_VERSION || serverHello[1] !== 2) throw new LinkError('server hello malformed');
      const linkKey = serverHello.slice(2, 35);
      const serverEph = serverHello.slice(35, 68);
      const signed = concat(CONTEXT, hello, serverHello.slice(0, SERVER_HELLO_BYTES - 64));
      if (!equalBytes(linkFingerprint(crypto, linkKey), pinnedFingerprint)) throw new LinkError('gateway key does not match the paired fingerprint');
      if (!crypto.verify(linkKey, signed, serverHello.slice(SERVER_HELLO_BYTES - 64))) throw new LinkError('gateway signature does not verify');
      const transcript = crypto.sha256(concat(CONTEXT, hello, serverHello));
      return session(crypto, purpose, eph.agree(serverEph), transcript, true);
    },
  };
}

/** Gateway side: answer a client hello with the gateway's link key. */
export async function answerClientHandshake(
  crypto: LinkCrypto,
  link: { publicKey: Uint8Array; signer: EmergencySigner },
  clientHello: Uint8Array,
  allowed: LinkPurpose[],
): Promise<{ reply: Uint8Array; session: LinkSession }> {
  if (clientHello.length !== CLIENT_HELLO_BYTES || clientHello[0] !== LINK_VERSION || clientHello[1] !== 1) throw new LinkError('client hello malformed');
  const purpose = clientHello[2] as LinkPurpose;
  if (!allowed.includes(purpose)) throw new LinkError('link purpose not offered here');
  const clientEph = clientHello.slice(3, 36);
  const eph = crypto.ephemeral();
  const unsigned = concat(Uint8Array.of(LINK_VERSION, 2), link.publicKey, eph.publicKey, crypto.randomBytes(16));
  const signature = await link.signer.sign(concat(CONTEXT, clientHello, unsigned));
  if (signature.length !== 64) throw new LinkError('link signature must be 64 bytes');
  const reply = concat(unsigned, signature);
  const transcript = crypto.sha256(concat(CONTEXT, clientHello, reply));
  return { reply, session: session(crypto, purpose, eph.agree(clientEph), transcript, false) };
}

/** Link messages: ASCII JSON objects with a string `t`. */
export type LinkMessage = { t: string } & Record<string, unknown>;

function encodeLinkMessage(m: LinkMessage): Uint8Array {
  return ascii(JSON.stringify(m));
}

function decodeLinkMessage(bytes: Uint8Array): LinkMessage {
  let text = '';
  for (const b of bytes) {
    if (b > 127) throw new LinkError('link message is not ASCII');
    text += String.fromCharCode(b);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new LinkError('link message is not JSON');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || typeof (parsed as { t?: unknown }).t !== 'string') {
    throw new LinkError('link message has no type');
  }
  return parsed as LinkMessage;
}
