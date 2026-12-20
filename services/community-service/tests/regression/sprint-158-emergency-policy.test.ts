import express from 'express';
import request from 'supertest';
import { generateKeyPairSync, randomUUID, sign as nodeSign } from 'crypto';

const mockQuery = jest.fn();
jest.mock('../../src/database/db', () => ({
  __esModule: true,
  query: (...args: unknown[]) => mockQuery(...args),
  withTransaction: (fn: any) => fn((...args: unknown[]) => mockQuery(...args)),
}));

import emergencyRouter from '../../src/routes/emergency';
import {
  EMERGENCY_LEASE_RELEASE_GATE,
  distinctRecoveryAdmins,
  issueLease,
  verifyCredential,
} from '../../src/services/emergencyPolicy';
import { loadReleaseKey, RELEASE_KEY_PATH, RELEASE_KEY_TRANSITION_PATH } from '../../src/services/emergencyReleaseKey';
import { compressP256, nodeEmergencyCrypto } from '../../src/services/emergencyCrypto';
import {
  EmergencyPeerDirectory,
  encodeMemberIntroduction,
  keyId,
  releaseKeyTransitionMessage,
} from '@karmyq/shared/emergency';
import { responseOutsideAllowlists } from '../../../../tests/regression/helpers/r4-response';

const COMMUNITY = '99999999-9999-4999-8999-999999999999';
const CALLER = '11111111-1111-4111-8111-111111111111';

function key() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  return {
    privateKey,
    pem: privateKey.export({ format: 'pem', type: 'pkcs8' }) as string,
    publicKey: compressP256(publicKey),
    sign: (m: Uint8Array) => new Uint8Array(nodeSign('sha256', m, { key: privateKey, dsaEncoding: 'ieee-p1363' })),
  };
}

let role: string | null = 'member';
function app() {
  const server = express();
  server.use(express.json());
  server.use((req: any, _res, next) => {
    // The claim says admin; only the live role counts.
    req.user = { userId: CALLER, communities: [{ id: COMMUNITY, role: 'admin' }] };
    next();
  });
  server.use('/communities', emergencyRouter);
  return server;
}

beforeEach(() => {
  role = 'member';
  mockQuery.mockReset();
  mockQuery.mockImplementation(async (sql: string) => {
    if (/SELECT role FROM communities\.members/.test(sql)) return { rows: role ? [{ role }] : [], rowCount: role ? 1 : 0 };
    return { rows: [], rowCount: 0 };
  });
});

describe('Sprint 158 emergency routes: gates and live roles', () => {
  it('keeps the production lease gate closed', () => {
    expect(EMERGENCY_LEASE_RELEASE_GATE).toBe(false);
  });

  it('refuses a transmit lease while the release gate is closed, before reading any enrollment', async () => {
    role = 'admin';
    const res = await request(app()).post(`/communities/${COMMUNITY}/emergency/transmit-lease/me`).send({ device_id: randomUUID() });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('EMERGENCY_RELEASE_GATED');
    expect(mockQuery.mock.calls.filter(([sql]) => /emergency_enrollments/.test(sql))).toHaveLength(0);
  });

  it.each([
    ['put', '/emergency'],
    ['post', '/emergency/admin-keys'],
    ['get', '/emergency/enrollment-requests'],
    ['post', '/emergency/enrollments'],
    ['get', '/emergency/gateways'],
    ['post', '/emergency/gateways'],
    ['post', `/emergency/gateways/${randomUUID()}/revoke`],
    ['post', '/emergency/rotate'],
  ])('lets only a live admin %s %s, whatever the token claims', async (method, path) => {
    role = 'member';
    const res = await (request(app()) as any)[method](`/communities/${COMMUNITY}${path}`).send({});
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('ADMIN_REQUIRED');
  });

  it.each([
    ['get', '/emergency'],
    ['post', '/emergency/enrollment/me/consent'],
    ['get', '/emergency/enrollment/me'],
    ['post', '/emergency/transmit-lease/me'],
  ])('refuses a non-member at %s %s', async (method, path) => {
    role = null;
    const res = await (request(app()) as any)[method](`/communities/${COMMUNITY}${path}`).send({});
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('MEMBERSHIP_REQUIRED');
  });

  it('rejects a consent whose signature does not verify, and writes nothing', async () => {
    const k = key();
    const e = key();
    const res = await request(app()).post(`/communities/${COMMUNITY}/emergency/enrollment/me/consent`).send({
      device_id: randomUUID(), epoch: 1, signing_public_key: Buffer.from(k.publicKey).toString('base64'),
      encryption_public_key: Buffer.from(e.publicKey).toString('base64'), consented_at: Math.floor(Date.now() / 1000),
      member_consent_signature: Buffer.alloc(64, 1).toString('base64'),
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('INVALID_PROOF');
    expect(mockQuery.mock.calls.filter(([sql]) => /INSERT INTO communities\.emergency/.test(sql))).toHaveLength(0);
  });

  it('rejects a stale admin possession proof', async () => {
    role = 'admin';
    const k = key();
    const res = await request(app()).post(`/communities/${COMMUNITY}/emergency/admin-keys`).send({
      device_id: randomUUID(), signing_public_key: Buffer.from(k.publicKey).toString('base64'),
      issued_at: Math.floor(Date.now() / 1000) - 3600, possession_signature: Buffer.alloc(64).toString('base64'),
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('STALE_PROOF');
  });

  it('R4 response: GET /communities/:communityId/emergency/enrollment-requests', async () => {
    role = 'admin';
    mockQuery.mockImplementation(async (sql: string) => {
      if (/SELECT role FROM communities\.members/.test(sql)) return { rows: [{ role: 'admin' }], rowCount: 1 };
      if (/FROM communities\.emergency_enrollment_requests r/.test(sql)) {
        return { rows: [{ id: randomUUID(), user_id: randomUUID(), device_id: randomUUID(), epoch: 1, signing_public_key: Buffer.alloc(33, 2),
          encryption_public_key: Buffer.alloc(33, 3), consented_at: 'x', member_consent_signature: Buffer.alloc(64), state: 'pending',
          created_at: 'y', user_email: 'leak@example.test' }] };
      }
      return { rows: [], rowCount: 0 };
    });
    const res = await request(app()).get(`/communities/${COMMUNITY}/emergency/enrollment-requests`);
    expect(res.status).toBe(200);
    expect(res.body.data[0].user_email).toBeUndefined();
    expect(Object.keys(res.body.data[0]).sort()).toEqual(['consented_at', 'created_at', 'device_id', 'encryption_public_key', 'epoch', 'id',
      'member_consent_signature', 'signing_public_key', 'state', 'user_id']);
    expect(responseOutsideAllowlists('community-service', '/communities/:communityId/emergency/enrollment-requests', res.body,
      { viewer: { id: CALLER, audiences: ['admin'] } })).toEqual([]);
  });

  it('R4 response: GET /communities/:communityId/emergency/gateways', async () => {
    role = 'admin';
    mockQuery.mockImplementation(async (sql: string) => {
      if (/SELECT role FROM communities\.members/.test(sql)) return { rows: [{ role: 'admin' }], rowCount: 1 };
      if (/FROM communities\.emergency_policies/.test(sql)) return { rows: [{ community_id: COMMUNITY, epoch: 2 }] };
      if (/FROM communities\.emergency_gateways/.test(sql)) {
        return { rows: [{ id: randomUUID(), gateway_device_id: randomUUID(), epoch: 2, signing_public_key: Buffer.alloc(33, 2),
          encryption_public_key: Buffer.alloc(33, 3), local_link_fingerprint: Buffer.alloc(32, 4), created_at: 'y',
          approved_by: randomUUID(), signed_approval: Buffer.alloc(64, 5) }] };
      }
      return { rows: [], rowCount: 0 };
    });
    const res = await request(app()).get(`/communities/${COMMUNITY}/emergency/gateways`);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body.data[0]).sort()).toEqual(['created_at', 'encryption_public_key', 'epoch', 'gateway_device_id', 'id',
      'local_link_fingerprint', 'signing_public_key']);
    expect(mockQuery.mock.calls.find(([sql]) => /FROM communities\.emergency_gateways/.test(sql))![1]).toEqual([COMMUNITY, 2]);
    expect(responseOutsideAllowlists('community-service', '/communities/:communityId/emergency/gateways', res.body,
      { viewer: { id: CALLER, audiences: ['admin'] } })).toEqual([]);
  });

  /** Canned rows for the member view and own-enrollment reads, each with a column no allowlist names. */
  const viewRows = async (sql: string) => {
    if (/SELECT role FROM communities\.members/.test(sql)) return { rows: [{ role }], rowCount: 1 };
    if (/FROM communities\.emergency_policies/.test(sql)) {
      return { rows: [{ community_id: COMMUNITY, enabled: true, rotation_required: false, region_code: 'US', location_codes: ['North'],
        signed_admin_key_bundle: Buffer.alloc(4, 1), epoch: 1, credential_ttl_days: 30, r4_probe_column: 'leak' }] };
    }
    if (/AS admin_devices/.test(sql)) return { rows: [{ admin_devices: 2, enrolled_members: 1, pending_requests: 0, gateways: 0 }] };
    if (/AS pending_epoch/.test(sql)) return { rows: [{ credential_expires_at: '2027-01-01T00:00:00.000Z', pending_epoch: null, admin_device: false }] };
    if (/FROM communities\.emergency_admin_keys/.test(sql)) return { rows: [{ id: randomUUID(), user_id: randomUUID(), device_id: randomUUID(), signing_public_key: Buffer.alloc(33, 2) }] };
    if (/FROM communities\.emergency_enrollments/.test(sql)) {
      return { rows: [{ device_id: randomUUID(), epoch: 1, encrypted_channel_key: Buffer.alloc(8, 3), signed_credential: Buffer.alloc(147, 4),
        credential_expires_at: '2027-01-01T00:00:00.000Z', user_id: randomUUID(), r4_probe_column: 'leak' }] };
    }
    return { rows: [], rowCount: 0 };
  };

  it('R4 response: GET /communities/:communityId/emergency', async () => {
    role = 'member';
    mockQuery.mockImplementation(viewRows);
    const res = await request(app()).get(`/communities/${COMMUNITY}/emergency`);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ enabled: true, release_gate_open: false, available: false });
    expect(JSON.stringify(res.body)).not.toMatch(/user_id|r4_probe_column/);
    expect(responseOutsideAllowlists('community-service', '/communities/:communityId/emergency', res.body,
      { viewer: { id: CALLER, audiences: ['member'] }, opaque: ['counts', 'me', 'release_key', 'admin_keys', 'location_codes'] })).toEqual([]);
  });

  it('R4 response: GET /communities/:communityId/emergency/enrollment/me', async () => {
    role = 'member';
    mockQuery.mockImplementation(viewRows);
    const res = await request(app()).get(`/communities/${COMMUNITY}/emergency/enrollment/me`);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toMatch(/user_id|r4_probe_column/);
    expect(responseOutsideAllowlists('community-service', '/communities/:communityId/emergency/enrollment/me', res.body,
      { viewer: { id: CALLER, audiences: ['self'] }, opaque: ['admin_keys'] })).toEqual([]);
  });
});

describe('Sprint 158 emergency policy rules', () => {
  it('needs two different live admins, devices and keys', () => {
    const k = (user: string, device: string, fill: number) => ({ id: randomUUID(), user_id: user, device_id: device, signing_public_key: Buffer.alloc(33, fill) });
    const [a, b] = [randomUUID(), randomUUID()];
    const dev = randomUUID();
    expect(distinctRecoveryAdmins([k(a, randomUUID(), 1), k(b, randomUUID(), 2)], new Set([a, b]))).toBe(true);
    expect(distinctRecoveryAdmins([k(a, dev, 1), k(b, dev, 2)], new Set([a, b]))).toBe(false);
    expect(distinctRecoveryAdmins([k(a, randomUUID(), 1), k(a, randomUUID(), 2)], new Set([a]))).toBe(false);
    expect(distinctRecoveryAdmins([k(a, randomUUID(), 1), k(b, randomUUID(), 2)], new Set([a]))).toBe(false);
  });

  it('accepts only a credential signed by the approving admin for that device, key and epoch', async () => {
    const admin = key();
    const other = key();
    const member = key();
    const deviceId = randomUUID();
    const expiresAt = Math.floor(Date.now() / 1000) + 86_400;
    const make = (signer = admin, epoch = 2) => encodeMemberIntroduction({ communityId: COMMUNITY, epoch, deviceId,
      memberSigningKey: member.publicKey, expiresAt, adminKeyId: keyId(nodeEmergencyCrypto, signer.publicKey) }, signer);
    const check = { communityId: COMMUNITY, epoch: 2, deviceId, signingPublicKey: member.publicKey, ttlDays: 30,
      admin: { id: randomUUID(), user_id: CALLER, device_id: randomUUID(), signing_public_key: Buffer.from(admin.publicKey) } };
    expect(verifyCredential(await make(), check)).toBe(expiresAt);
    expect(() => verifyCredential(new Uint8Array(0), check)).toThrow(/member introduction/);
    await expect((async () => verifyCredential(await make(other), check))()).rejects.toThrow(/does not match/);
    await expect((async () => verifyCredential(await make(admin, 3), check))()).rejects.toThrow(/does not match/);
    await expect((async () => verifyCredential(await make(), { ...check, ttlDays: 0 }))()).rejects.toThrow(/expire/);
  });

  it('signs a lease a peer can verify, but only when the gate is open and the release key is present', async () => {
    const release = key();
    const releaseKey = loadReleaseKey((path) => { if (path === RELEASE_KEY_PATH) return release.pem; throw new Error('absent'); });
    expect(releaseKey).not.toBeNull();
    const deviceId = randomUUID();
    const expires = new Date(Date.now() + 5 * 86_400_000);
    const q = jest.fn(async (sql: string) => {
      if (/FROM communities\.emergency_policies/.test(sql)) {
        return { rows: [{ community_id: COMMUNITY, enabled: true, rotation_required: false, region_code: 'US', location_codes: [],
          signed_admin_key_bundle: Buffer.alloc(1), epoch: 2, credential_ttl_days: 30 }] };
      }
      if (/FROM communities\.emergency_enrollments e/.test(sql)) return { rows: [{ credential_expires_at: expires }] };
      return { rows: [] };
    });
    await expect(issueLease(q, COMMUNITY, CALLER, { device_id: deviceId }, { gateOpen: false, releaseKey })).rejects.toThrow(/not available yet/);
    await expect(issueLease(q, COMMUNITY, CALLER, { device_id: deviceId }, { gateOpen: true, releaseKey: null })).rejects.toThrow(/not available/);
    const { lease } = await issueLease(q, COMMUNITY, CALLER, { device_id: deviceId }, { gateOpen: true, releaseKey });
    const peer = new EmergencyPeerDirectory({ crypto: nodeEmergencyCrypto, communityId: COMMUNITY, epoch: 2, selfDeviceId: randomUUID(),
      adminKeys: [key().publicKey], releaseKey: release.publicKey, locationCount: 0, now: () => Math.floor(Date.now() / 1000) });
    expect(peer.receive(new Uint8Array(Buffer.from(lease as string, 'base64')))).toMatchObject({ state: 'accepted', frameType: 'lease_introduction' });
  });

  it('loads the release key only from the fixed mount, refusing a missing or non-P-256 key', () => {
    expect(RELEASE_KEY_PATH).toBe('/run/secrets/karmyq-emergency-release-signing-key');
    expect(loadReleaseKey(() => { throw new Error('ENOENT'); })).toBeNull();
    const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ format: 'pem', type: 'pkcs8' }) as string;
    expect(loadReleaseKey(() => rsa)).toBeNull();
    const p384 = generateKeyPairSync('ec', { namedCurve: 'P-384' }).privateKey.export({ format: 'pem', type: 'pkcs8' }) as string;
    expect(loadReleaseKey(() => p384)).toBeNull();
    expect(loadReleaseKey(() => 'not a key')).toBeNull();
  });

  it('accepts a planned rotation record only when the old key signed the new one', () => {
    const oldKey = key();
    const newKey = key();
    const record = (signer: ReturnType<typeof key>) => JSON.stringify({
      old_public_key: Buffer.from(oldKey.publicKey).toString('base64'),
      new_public_key: Buffer.from(newKey.publicKey).toString('base64'),
      signature: Buffer.from(signer.sign(releaseKeyTransitionMessage({ oldPublicKey: oldKey.publicKey, newPublicKey: newKey.publicKey }))).toString('base64'),
    });
    const load = (transition: string) => loadReleaseKey((path) => (path === RELEASE_KEY_PATH ? newKey.pem : path === RELEASE_KEY_TRANSITION_PATH ? transition : ''));
    expect(load(record(oldKey))?.transition?.oldPublicKey).toEqual(oldKey.publicKey);
    expect(load(record(newKey))?.transition).toBeNull();
  });
});
