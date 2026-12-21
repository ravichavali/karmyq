import { randomUUID } from 'node:crypto';
import {
  EMERGENCY_STATUS,
  FRAME_SIZES,
  FRAME_TYPE,
  MAX_RADIO_PAYLOAD,
  decodeFrame,
  encodeLeaseIntroduction,
  encodeMemberIntroduction,
  encodeReceipt,
  encodeStatus,
  keyId,
} from '../index';
import { nodeTestCrypto as crypto, testKey } from './nodeTestCrypto';

const NOW = 1_800_000_000;

async function sampleFrames() {
  const admin = testKey();
  const release = testKey();
  const member = testKey();
  const communityId = randomUUID();
  const deviceId = randomUUID();
  const messageId = randomUUID();
  const memberIntro = await encodeMemberIntroduction({
    communityId, epoch: 3, deviceId, memberSigningKey: member.publicKey, expiresAt: NOW + 86_400,
    adminKeyId: keyId(crypto, admin.publicKey),
  }, admin);
  const leaseIntro = await encodeLeaseIntroduction({
    communityId, epoch: 3, deviceId, expiresAt: NOW + 86_400, releaseKeyId: keyId(crypto, release.publicKey),
  }, release);
  const status = await encodeStatus({
    communityId, epoch: 3, messageId, deviceId, status: 'need_help', location: 2, createdAt: NOW,
  }, member);
  const receipt = await encodeReceipt({
    communityId, epoch: 3, messageId, receiverDeviceId: randomUUID(), senderDeviceId: deviceId,
  }, member);
  return { memberIntro, leaseIntro, status, receipt, communityId, deviceId, messageId, member };
}

describe('emergency radio frames', () => {
  it('encodes all four frames at their fixed size, inside the Meshtastic payload limit', async () => {
    const f = await sampleFrames();
    expect(f.memberIntro).toHaveLength(FRAME_SIZES[FRAME_TYPE.memberIntroduction]);
    expect(f.leaseIntro).toHaveLength(FRAME_SIZES[FRAME_TYPE.leaseIntroduction]);
    expect(f.status).toHaveLength(FRAME_SIZES[FRAME_TYPE.status]);
    expect(f.receipt).toHaveLength(FRAME_SIZES[FRAME_TYPE.receipt]);
    expect(MAX_RADIO_PAYLOAD).toBe(233);
    for (const bytes of [f.memberIntro, f.leaseIntro, f.status, f.receipt]) {
      expect(bytes.length).toBeLessThanOrEqual(MAX_RADIO_PAYLOAD);
    }
  });

  it('decodes each frame back to its fields', async () => {
    const f = await sampleFrames();
    const status = decodeFrame(f.status);
    expect(status).toMatchObject({ ok: true, frame: {
      type: FRAME_TYPE.status, communityId: f.communityId, epoch: 3, messageId: f.messageId,
      deviceId: f.deviceId, status: 'need_help', location: 2, createdAt: NOW,
    } });
    const intro = decodeFrame(f.memberIntro);
    expect(intro.ok && intro.frame.type === FRAME_TYPE.memberIntroduction && intro.frame.memberSigningKey)
      .toEqual(f.member.publicKey);
    expect(decodeFrame(f.leaseIntro)).toMatchObject({ ok: true, frame: { type: FRAME_TYPE.leaseIntroduction } });
    expect(decodeFrame(f.receipt)).toMatchObject({ ok: true, frame: { type: FRAME_TYPE.receipt, messageId: f.messageId } });
  });

  it('maps exactly three statuses and nothing else', () => {
    expect(Object.keys(EMERGENCY_STATUS).sort()).toEqual(['can_help', 'need_help', 'safe']);
  });

  it.each([
    ['an empty frame', () => new Uint8Array(0)],
    ['a truncated frame', (b: Uint8Array) => b.slice(0, b.length - 1)],
    ['a frame with an extra trailing byte', (b: Uint8Array) => Uint8Array.from([...b, 0])],
    ['an unknown version', (b: Uint8Array) => { const c = b.slice(); c[0] = 2; return c; }],
    ['an unknown frame type', (b: Uint8Array) => { const c = b.slice(); c[1] = 9; return c; }],
    ['an unknown status code', (b: Uint8Array) => { const c = b.slice(); c[22 + 32] = 7; return c; }],
  ])('rejects %s', async (_name, mutate) => {
    const f = await sampleFrames();
    expect(decodeFrame(mutate(f.status)).ok).toBe(false);
  });

  it('refuses to encode a status outside the fixed set or an out-of-range location', async () => {
    const member = testKey();
    const base = { communityId: randomUUID(), epoch: 1, messageId: randomUUID(), deviceId: randomUUID(), createdAt: NOW };
    await expect(encodeStatus({ ...base, status: 'hello' as never, location: 0 }, member)).rejects.toThrow(/status/);
    await expect(encodeStatus({ ...base, status: 'safe', location: 70_000 }, member)).rejects.toThrow(/location/);
  });

  it('refuses a signer that returns a signature of the wrong size', async () => {
    const bad = { sign: () => new Uint8Array(70) };
    await expect(encodeStatus({ communityId: randomUUID(), epoch: 1, messageId: randomUUID(), deviceId: randomUUID(),
      status: 'safe', location: 0, createdAt: NOW }, bad)).rejects.toThrow(/signature/);
  });
});
