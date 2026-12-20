import { randomUUID } from 'node:crypto';
import {
  EmergencyPeerDirectory,
  MAX_PENDING_FRAMES,
  encodeLeaseIntroduction,
  encodeMemberIntroduction,
  encodeReceipt,
  encodeStatus,
  introductionsDue,
  keyId,
} from '../index';
import { nodeTestCrypto as crypto, testKey, type TestKey } from './nodeTestCrypto';

const NOW = 1_800_000_000;
const DAY = 86_400;

/** One community with two admins, a backend release key and members who can produce frames. */
function community() {
  const adminA = testKey();
  const adminB = testKey();
  const release = testKey();
  const communityId = randomUUID();
  const epoch = 4;
  const directory = (selfDeviceId: string, overrides: Partial<ConstructorParameters<typeof EmergencyPeerDirectory>[0]> = {}) =>
    new EmergencyPeerDirectory({
      crypto, communityId, epoch, selfDeviceId, adminKeys: [adminA.publicKey, adminB.publicKey],
      releaseKey: release.publicKey, locationCount: 3, now: () => NOW, ...overrides,
    });
  const member = (opts: { admin?: TestKey; epoch?: number; expiresAt?: number; leaseExpiresAt?: number; communityId?: string } = {}) => {
    const key = testKey();
    const deviceId = randomUUID();
    const c = opts.communityId ?? communityId;
    const e = opts.epoch ?? epoch;
    const signer = opts.admin ?? adminA;
    return {
      key, deviceId,
      memberIntro: () => encodeMemberIntroduction({ communityId: c, epoch: e, deviceId, memberSigningKey: key.publicKey,
        expiresAt: opts.expiresAt ?? NOW + 10 * DAY, adminKeyId: keyId(crypto, signer.publicKey) }, signer),
      leaseIntro: () => encodeLeaseIntroduction({ communityId: c, epoch: e, deviceId,
        expiresAt: opts.leaseExpiresAt ?? NOW + 10 * DAY, releaseKeyId: keyId(crypto, release.publicKey) }, release),
      status: (messageId = randomUUID(), location = 1) => encodeStatus({ communityId: c, epoch: e, messageId, deviceId,
        status: 'need_help', location, createdAt: NOW }, key),
      receipt: (messageId: string, senderDeviceId: string) => encodeReceipt({ communityId: c, epoch: e, messageId,
        receiverDeviceId: deviceId, senderDeviceId }, key),
    };
  };
  return { communityId, epoch, adminA, adminB, release, directory, member };
}

describe('emergency peer directory', () => {
  it('verifies a full four-frame exchange: introductions, status, then a signed peer receipt', async () => {
    const c = community();
    const alice = c.member();
    const bob = c.member({ admin: c.adminB });
    const atBob = c.directory(bob.deviceId);
    const atAlice = c.directory(alice.deviceId);

    expect(atBob.receive(await alice.memberIntro())).toMatchObject({ state: 'accepted' });
    expect(atBob.receive(await alice.leaseIntro())).toMatchObject({ state: 'accepted' });
    const messageId = randomUUID();
    atAlice.expectReceipt(messageId);
    expect(atBob.receive(await alice.status(messageId))).toMatchObject({
      state: 'verified', status: { messageId, deviceId: alice.deviceId, status: 'need_help', location: 1 },
    });

    // Bob sends his own introductions before the receipt, so Alice can check it.
    atAlice.receive(await bob.memberIntro());
    atAlice.receive(await bob.leaseIntro());
    expect(atAlice.receive(await bob.receipt(messageId, alice.deviceId))).toMatchObject({
      state: 'peer_received', messageId, receiverDeviceId: bob.deviceId,
    });
  });

  it('keeps a status pending until both current introductions have arrived, then releases it', async () => {
    const c = community();
    const alice = c.member();
    const atBob = c.directory(randomUUID());
    const messageId = randomUUID();
    expect(atBob.receive(await alice.status(messageId))).toMatchObject({ state: 'pending' });
    expect(atBob.receive(await alice.memberIntro())).toMatchObject({ state: 'accepted' });
    expect(atBob.drainVerified()).toEqual([]);
    atBob.receive(await alice.leaseIntro());
    expect(atBob.drainVerified()).toMatchObject([{ state: 'verified', status: { messageId } }]);
    expect(atBob.drainVerified()).toEqual([]);
  });

  it('never shows a status from a member who has an introduction but no lease', async () => {
    const c = community();
    const alice = c.member();
    const atBob = c.directory(randomUUID());
    atBob.receive(await alice.memberIntro());
    expect(atBob.receive(await alice.status())).toMatchObject({ state: 'pending' });
  });

  it.each([
    ['an introduction signed by a key outside the admin bundle', async (c: ReturnType<typeof community>) =>
      c.member({ admin: testKey() }).memberIntro()],
    ['an introduction for another epoch', async (c: ReturnType<typeof community>) => c.member({ epoch: 5 }).memberIntro()],
    ['an introduction for another community', async (c: ReturnType<typeof community>) =>
      c.member({ communityId: randomUUID() }).memberIntro()],
    ['an expired introduction', async (c: ReturnType<typeof community>) => c.member({ expiresAt: NOW - 1 }).memberIntro()],
    ['an introduction valid for longer than 31 days', async (c: ReturnType<typeof community>) =>
      c.member({ expiresAt: NOW + 32 * DAY }).memberIntro()],
    ['an expired lease', async (c: ReturnType<typeof community>) => c.member({ leaseExpiresAt: NOW - 1 }).leaseIntro()],
    ['a lease signed by a member key', async (c: ReturnType<typeof community>) => {
      const m = c.member();
      return encodeLeaseIntroduction({ communityId: c.communityId, epoch: c.epoch, deviceId: m.deviceId,
        expiresAt: NOW + DAY, releaseKeyId: keyId(crypto, c.release.publicKey) }, m.key);
    }],
  ])('rejects %s', async (_name, make) => {
    const c = community();
    const result = c.directory(randomUUID()).receive(await make(c));
    expect(result.state).toBe('rejected');
  });

  it('rejects a forged status: a flipped byte, another member\'s key, or an out-of-range location', async () => {
    const c = community();
    const alice = c.member();
    const mallory = c.member();
    const atBob = c.directory(randomUUID());
    for (const frame of [await alice.memberIntro(), await alice.leaseIntro(), await mallory.memberIntro(), await mallory.leaseIntro()]) {
      atBob.receive(frame);
    }
    const tampered = (await alice.status()).slice();
    tampered[22 + 32] = 1; // need_help -> safe, signature no longer matches
    expect(atBob.receive(tampered)).toMatchObject({ state: 'rejected' });

    const stolen = (await mallory.status()).slice();
    stolen.set((await alice.status()).subarray(38, 54), 38); // claim to be Alice, keep Mallory's signature
    expect(atBob.receive(stolen)).toMatchObject({ state: 'rejected' });

    expect(atBob.receive(await alice.status(randomUUID(), 4))).toMatchObject({ state: 'rejected', reason: expect.stringMatching(/location/) });
  });

  it('accepts a receipt only for its own sent message, from a verified receiver, signed by that receiver', async () => {
    const c = community();
    const alice = c.member();
    const bob = c.member();
    const mallory = c.member();
    const atAlice = c.directory(alice.deviceId);
    const sent = randomUUID();
    atAlice.expectReceipt(sent);

    // Receiver not yet introduced: pending, not peer-received.
    expect(atAlice.receive(await bob.receipt(sent, alice.deviceId))).toMatchObject({ state: 'pending' });
    atAlice.receive(await bob.memberIntro());
    atAlice.receive(await bob.leaseIntro());
    expect(atAlice.drainVerified()).toMatchObject([{ state: 'peer_received', messageId: sent }]);

    expect(atAlice.receive(await bob.receipt(randomUUID(), alice.deviceId))).toMatchObject({ state: 'rejected' });
    expect(atAlice.receive(await bob.receipt(sent, randomUUID()))).toMatchObject({ state: 'rejected' });

    // A status signature is not a receipt signature (domain separated), and Mallory cannot sign for Bob.
    atAlice.receive(await mallory.memberIntro());
    atAlice.receive(await mallory.leaseIntro());
    const forged = (await mallory.receipt(sent, alice.deviceId)).slice();
    forged.set((await bob.receipt(sent, alice.deviceId)).subarray(38, 54), 38);
    expect(atAlice.receive(forged)).toMatchObject({ state: 'rejected' });
  });

  it('bounds the pending buffer', async () => {
    const c = community();
    const alice = c.member();
    const atBob = c.directory(randomUUID());
    for (let i = 0; i < MAX_PENDING_FRAMES + 5; i += 1) atBob.receive(await alice.status());
    atBob.receive(await alice.memberIntro());
    atBob.receive(await alice.leaseIntro());
    expect(atBob.drainVerified()).toHaveLength(MAX_PENDING_FRAMES);
  });
});

describe('introduction resend policy', () => {
  const base = { epoch: 2, lastSentEpoch: 2, lastSentAt: NOW - 60, sentInWindow: 1, restarted: false };
  it.each([
    ['nothing sent yet', { lastSentAt: null }, true],
    ['after an app restart', { restarted: true }, true],
    ['after a key rotation', { epoch: 3 }, true],
    ['shortly after the last send', {}, false],
    ['after the interval', { lastSentAt: NOW - 3600 }, true],
    ['after the interval but at the hourly cap', { lastSentAt: NOW - 3600, sentInWindow: 6 }, false],
  ])('%s', (_name, change, expected) => {
    expect(introductionsDue({ ...base, ...change }, NOW)).toBe(expected);
  });
});
