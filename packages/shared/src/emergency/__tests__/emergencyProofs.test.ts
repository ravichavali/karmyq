import { randomUUID } from 'node:crypto';
import {
  envelopeInfo,
  adminKeyBundleMessage,
  adminKeyPossessionMessage,
  gatewayApprovalMessage,
  gatewayEnrollmentMessage,
  gatewayPossessionMessage,
  memberConsentMessage,
  releaseKeyTransitionMessage,
} from '../index';
import { nodeTestCrypto as crypto, testKey } from './nodeTestCrypto';

describe('online preparation proofs', () => {
  const ids = { communityId: randomUUID(), userId: randomUUID(), deviceId: randomUUID() };
  const k = testKey();
  const e = testKey();

  it('binds each proof to its own context, so a consent signature is not an admin possession proof', async () => {
    const consent = memberConsentMessage({ ...ids, epoch: 1, signingPublicKey: k.publicKey, encryptionPublicKey: e.publicKey, consentedAt: 1 });
    const possession = adminKeyPossessionMessage({ ...ids, signingPublicKey: k.publicKey, issuedAt: 1 });
    const signature = await k.sign(consent);
    expect(crypto.verify(k.publicKey, consent, signature)).toBe(true);
    expect(crypto.verify(k.publicKey, possession, signature)).toBe(false);
  });

  it('changes when the epoch changes, so an old consent cannot approve a new epoch', () => {
    const base = { ...ids, signingPublicKey: k.publicKey, encryptionPublicKey: e.publicKey, consentedAt: 1 };
    expect(memberConsentMessage({ ...base, epoch: 1 })).not.toEqual(memberConsentMessage({ ...base, epoch: 2 }));
  });

  it.each([
    ['a short key', () => adminKeyPossessionMessage({ ...ids, signingPublicKey: k.publicKey.slice(1), issuedAt: 1 })],
    ['a one-key bundle', () => adminKeyBundleMessage({ communityId: ids.communityId, epoch: 1, adminKeys: [k.publicKey] })],
    ['a short challenge', () => gatewayPossessionMessage({ communityId: ids.communityId, gatewayDeviceId: ids.deviceId,
      signingPublicKey: k.publicKey, encryptionPublicKey: e.publicKey, localLinkFingerprint: new Uint8Array(32), challenge: new Uint8Array(8) })],
    ['a short fingerprint', () => gatewayApprovalMessage({ communityId: ids.communityId, gatewayDeviceId: ids.deviceId, epoch: 1,
      signingPublicKey: k.publicKey, encryptionPublicKey: e.publicKey, localLinkFingerprint: new Uint8Array(20) })],
    ['a malformed transition', () => releaseKeyTransitionMessage({ oldPublicKey: k.publicKey, newPublicKey: new Uint8Array(3) })],
  ])('refuses %s', (_name, build) => {
    expect(build).toThrow();
  });
});

describe('envelope binding', () => {
  it('binds community, epoch and holder, so a wrapped key cannot be replayed to another', () => {
    const base = { communityId: randomUUID(), epoch: 3, holderId: randomUUID() };
    const info = envelopeInfo(base);
    expect(info).toEqual(envelopeInfo({ ...base }));
    expect(info.length).toBe('karmyq-emergency-envelope-v1'.length + 16 + 4 + 16);
    for (const other of [
      { ...base, communityId: randomUUID() },
      { ...base, epoch: 4 },
      { ...base, holderId: randomUUID() },
    ]) {
      expect(Buffer.from(envelopeInfo(other)).equals(Buffer.from(info))).toBe(false);
    }
  });
});

describe('gateway enrollment', () => {
  const base = () => ({ communityId: randomUUID(), gatewayDeviceId: randomUUID(), epoch: 2, signingPublicKey: testKey().publicKey,
    encryptionPublicKey: testKey().publicKey, localLinkFingerprint: new Uint8Array(32).fill(1), adminKeyBundleDigest: new Uint8Array(32).fill(2), regionCode: 'US' });
  it('binds the bundle digest and the region, so changing either breaks the backend signature', async () => {
    const release = testKey();
    const p = base();
    const sig = await release.sign(gatewayEnrollmentMessage(p));
    expect(crypto.verify(release.publicKey, gatewayEnrollmentMessage(p), sig)).toBe(true);
    expect(crypto.verify(release.publicKey, gatewayEnrollmentMessage({ ...p, regionCode: 'EU_868' }), sig)).toBe(false);
    expect(crypto.verify(release.publicKey, gatewayEnrollmentMessage({ ...p, adminKeyBundleDigest: new Uint8Array(32).fill(3) }), sig)).toBe(false);
    expect(crypto.verify(release.publicKey, gatewayEnrollmentMessage({ ...p, epoch: 3 }), sig)).toBe(false);
  });
  it('refuses a malformed region or digest', () => {
    expect(() => gatewayEnrollmentMessage({ ...base(), regionCode: 'us; drop' })).toThrow(/region/);
    expect(() => gatewayEnrollmentMessage({ ...base(), adminKeyBundleDigest: new Uint8Array(31) })).toThrow(/digest/);
  });
});
