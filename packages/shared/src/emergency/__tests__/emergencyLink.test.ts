import {
  LINK_PURPOSE,
  LinkMessageReader,
  MAX_LINK_MESSAGE,
  answerClientHandshake,
  clientProofMessage,
  frameLinkMessage,
  linkFingerprint,
  startClientHandshake,
} from '../index';
import { nodeLinkCrypto as crypto, testKey } from './nodeTestCrypto';

const gatewayLink = () => {
  const k = testKey();
  return { publicKey: k.publicKey, signer: k, fingerprint: linkFingerprint(crypto, k.publicKey) };
};

async function pair(purpose: 1 | 2 = LINK_PURPOSE.member) {
  const link = gatewayLink();
  const client = startClientHandshake(crypto, purpose, link.fingerprint);
  const server = await answerClientHandshake(crypto, link, client.hello, [purpose]);
  return { link, client: client.finish(server.reply), server: server.session, serverReply: server.reply, hello: client.hello };
}

describe('local gateway link', () => {
  it('a client pinned to the QR fingerprint and the gateway agree on one transcript and talk both ways', async () => {
    const { client, server } = await pair();
    expect(Buffer.from(client.transcript).equals(Buffer.from(server.transcript))).toBe(true);
    expect(server.open(client.seal({ t: 'hello', n: 1 }))).toEqual({ t: 'hello', n: 1 });
    expect(client.open(server.seal({ t: 'ok' }))).toEqual({ t: 'ok' });
  });

  it('refuses a gateway whose key does not match the paired fingerprint', async () => {
    const pinned = gatewayLink();
    const impostor = gatewayLink();
    const client = startClientHandshake(crypto, LINK_PURPOSE.member, pinned.fingerprint);
    const { reply } = await answerClientHandshake(crypto, impostor, client.hello, [LINK_PURPOSE.member]);
    expect(() => client.finish(reply)).toThrow(/does not match the paired fingerprint/);
  });

  it('refuses a server hello whose signature was altered', async () => {
    const link = gatewayLink();
    const client = startClientHandshake(crypto, LINK_PURPOSE.member, link.fingerprint);
    const { reply } = await answerClientHandshake(crypto, link, client.hello, [LINK_PURPOSE.member]);
    reply[70] ^= 1;
    expect(() => client.finish(reply)).toThrow(/signature does not verify/);
  });

  it('a gateway offering only member links refuses the setup purpose', async () => {
    const link = gatewayLink();
    const client = startClientHandshake(crypto, LINK_PURPOSE.setup, link.fingerprint);
    await expect(answerClientHandshake(crypto, link, client.hello, [LINK_PURPOSE.member])).rejects.toThrow(/purpose not offered/);
  });

  it('closes on a replayed, reordered or altered record', async () => {
    const a = await pair();
    const first = a.client.seal({ t: 'one' });
    const second = a.client.seal({ t: 'two' });
    expect(() => a.server.open(second)).toThrow(/out of order/);
    expect(a.server.open(first)).toEqual({ t: 'one' });
    expect(() => a.server.open(first)).toThrow(/out of order/);
    const b = await pair();
    const record = b.client.seal({ t: 'x' });
    record[record.length - 1] ^= 1;
    expect(() => b.server.open(record)).toThrow(/failed authentication/);
  });

  it('a record from one session does not open in another', async () => {
    const a = await pair();
    const b = await pair();
    expect(() => b.server.open(a.client.seal({ t: 'x' }))).toThrow(/failed authentication/);
  });

  it('client proofs are bound to the session transcript', async () => {
    const a = await pair();
    const b = await pair();
    const member = testKey();
    const proof = await member.sign(clientProofMessage(a.client.transcript));
    expect(crypto.verify(member.publicKey, clientProofMessage(a.server.transcript), proof)).toBe(true);
    expect(crypto.verify(member.publicKey, clientProofMessage(b.server.transcript), proof)).toBe(false);
  });

  it('frames messages on the stream and refuses oversized or empty lengths', () => {
    const reader = new LinkMessageReader();
    const one = frameLinkMessage(Uint8Array.of(1, 2, 3));
    const two = frameLinkMessage(Uint8Array.of(4));
    const stream = Buffer.concat([one, two]);
    expect(reader.push(stream.subarray(0, 5))).toEqual([]);
    expect(reader.push(stream.subarray(5))).toEqual([Uint8Array.of(1, 2, 3), Uint8Array.of(4)]);
    expect(() => frameLinkMessage(new Uint8Array(MAX_LINK_MESSAGE + 1))).toThrow(/size/);
    expect(() => new LinkMessageReader().push(Uint8Array.of(0, 0, 0x10, 1))).toThrow(/size/);
    expect(() => new LinkMessageReader().push(Uint8Array.of(0, 0, 0, 0))).toThrow(/size/);
  });

  it('refuses a message that is not an ASCII JSON object with a type', async () => {
    const { client, server } = await pair();
    expect(() => client.seal({ t: 'caf\u00e9' })).toThrow(/ascii/);
    expect(() => server.open(client.seal({ t: 'ok' } as never))).not.toThrow();
  });
});
