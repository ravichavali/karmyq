import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { PoolClient } from 'pg';
import { createPool } from '../fixtures';

/**
 * Sprint 158: the emergency radio policy migration on a disposable integration database.
 *
 * Every test runs inside BEGIN … ROLLBACK, so nothing persists. The migration has no top-level
 * transaction control (static contract in community-service), so running its text inside this
 * transaction does not commit it.
 */
const migration = readFileSync(
  path.resolve(__dirname, '../../infrastructure/postgres/migrations/20261219-emergency-radio-policy.sql'),
  'utf8',
);

const EMERGENCY_TABLES = [
  'emergency_policies',
  'emergency_admin_keys',
  'emergency_enrollment_requests',
  'emergency_enrollments',
  'emergency_gateways',
];

describe('Sprint 158 emergency policy migration on disposable PostgreSQL', () => {
  const pool = createPool();
  let client: PoolClient;

  beforeAll(async () => {
    client = await pool.connect();
    const { rows } = await client.query(
      'SELECT current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user',
    );
    // Evidence only: the CI role bypasses RLS, so isolation here is proved by SQL predicates and keys.
    console.log('sprint-158 integration role', rows[0]);
  });
  afterAll(async () => {
    client?.release();
    await pool.end();
  });
  beforeEach(async () => { await client.query('BEGIN'); });
  afterEach(async () => { await client.query('ROLLBACK'); });

  const user = async () => {
    const id = randomUUID();
    await client.query('INSERT INTO auth.users(id, name, email, password_hash) VALUES ($1,$2,$3,$4)',
      [id, 'Sprint 158 fixture', `${id}@test.example`, 'not-a-login']);
    return id;
  };
  const community = async (creator: string) => {
    const id = randomUUID();
    await client.query('INSERT INTO communities.communities(id, name, description, creator_id) VALUES ($1,$2,$3,$4)',
      [id, `Sprint 158 ${id}`, 'Fixture', creator]);
    return id;
  };
  const member = async (communityId: string, userId: string, role = 'member') => {
    await client.query(`INSERT INTO communities.members(community_id, user_id, role, status)
      VALUES ($1,$2,$3,'active')`, [communityId, userId, role]);
  };
  const key = () => randomBytes(33);

  /** Catalog definitions of every emergency object, for a byte-level reapply comparison. */
  const snapshot = async () => {
    const { rows } = await client.query(`
      SELECT 'col' AS kind, table_name || '.' || column_name || ' ' || data_type || ' ' || is_nullable || ' ' ||
             coalesce(column_default, '') AS def
        FROM information_schema.columns WHERE table_schema = 'communities' AND table_name = ANY($1)
      UNION ALL
      SELECT 'con', conrelid::regclass::text || ' ' || conname || ' ' || pg_get_constraintdef(oid)
        FROM pg_constraint WHERE conrelid::regclass::text = ANY($2)
      UNION ALL
      SELECT 'idx', indexdef FROM pg_indexes WHERE schemaname = 'communities' AND tablename = ANY($1)
      UNION ALL
      SELECT 'trg', pg_get_triggerdef(oid) FROM pg_trigger WHERE tgname IN ('members_emergency_revoke', 'communities_emergency_revoke')
      UNION ALL
      SELECT 'fn', p.proname || ' ' || md5(p.prosrc) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'communities' AND p.proname LIKE 'emergency_revoke_%'
      ORDER BY 1, 2`, [EMERGENCY_TABLES, EMERGENCY_TABLES.map((t) => `communities.${t}`)]);
    return rows.map((r) => `${r.kind} ${r.def}`);
  };

  const dropMigrationObjects = async () => {
    await client.query(`
      DROP TRIGGER IF EXISTS members_emergency_revoke ON communities.members;
      DROP TRIGGER IF EXISTS communities_emergency_revoke ON communities.communities;
      DROP FUNCTION IF EXISTS communities.emergency_revoke_member();
      DROP FUNCTION IF EXISTS communities.emergency_revoke_community();
      DROP TABLE IF EXISTS communities.emergency_gateways, communities.emergency_enrollments,
        communities.emergency_enrollment_requests, communities.emergency_admin_keys,
        communities.emergency_policies CASCADE;`);
  };

  it('keeps a legacy community off and a second apply changes no object or row', async () => {
    const applied = await snapshot();
    expect(applied.length).toBeGreaterThan(0);

    // A community that predates the migration, with members.
    await dropMigrationObjects();
    const owner = await user();
    const legacy = await community(owner);
    await member(legacy, owner, 'admin');
    await member(legacy, await user());
    const before = await client.query(`SELECT c.*, (SELECT json_agg(m ORDER BY m.user_id) FROM communities.members m
      WHERE m.community_id = c.id) AS members FROM communities.communities c WHERE c.id = $1`, [legacy]);

    await client.query(migration);
    expect(await snapshot()).toEqual(applied);
    const policies = await client.query('SELECT count(*)::int AS n FROM communities.emergency_policies');
    expect(policies.rows[0].n).toBe(0);
    const after = await client.query(`SELECT c.*, (SELECT json_agg(m ORDER BY m.user_id) FROM communities.members m
      WHERE m.community_id = c.id) AS members FROM communities.communities c WHERE c.id = $1`, [legacy]);
    expect(after.rows).toEqual(before.rows);

    await client.query(migration);
    expect(await snapshot()).toEqual(applied);
  });

  it('defaults a new policy row to disabled and refuses a credential longer than 30 days', async () => {
    const owner = await user();
    const c = await community(owner);
    await client.query('INSERT INTO communities.emergency_policies(community_id) VALUES ($1)', [c]);
    const { rows } = await client.query('SELECT enabled, rotation_required, epoch FROM communities.emergency_policies WHERE community_id = $1', [c]);
    expect(rows[0]).toEqual({ enabled: false, rotation_required: false, epoch: 0 });
    await client.query('SAVEPOINT ttl');
    await expect(client.query('UPDATE communities.emergency_policies SET credential_ttl_days = 31 WHERE community_id = $1', [c]))
      .rejects.toThrow(/credential_ttl_days/);
    await client.query('ROLLBACK TO SAVEPOINT ttl');
  });

  /** Two live admins with distinct devices, one consenting member, and helpers to enroll. */
  const enrolledCommunity = async () => {
    const [adminA, adminB, memberUser] = [await user(), await user(), await user()];
    const c = await community(adminA);
    await member(c, adminA, 'admin');
    await member(c, adminB, 'admin');
    await member(c, memberUser);
    await client.query('INSERT INTO communities.emergency_policies(community_id, epoch) VALUES ($1, 1)', [c]);
    const adminKey = async (u: string, device = randomUUID()) => {
      const id = randomUUID();
      await client.query(`INSERT INTO communities.emergency_admin_keys(id, community_id, user_id, device_id,
        signing_public_key, possession_signature) VALUES ($1,$2,$3,$4,$5,$6)`, [id, c, u, device, key(), randomBytes(64)]);
      return id;
    };
    const keyA = await adminKey(adminA);
    await adminKey(adminB);
    const request = async (u: string, device: string, epoch: number) => {
      const id = randomUUID();
      await client.query(`INSERT INTO communities.emergency_enrollment_requests(id, community_id, user_id, device_id,
        epoch, signing_public_key, encryption_public_key, consented_at, member_consent_signature)
        VALUES ($1,$2,$3,$4,$5,$6,$7,now(),$8)`, [id, c, u, device, epoch, key(), key(), randomBytes(64)]);
      return id;
    };
    const enroll = (requestId: string, u: string, device: string, epoch: number) => client.query(`
      INSERT INTO communities.emergency_enrollments(id, request_id, community_id, user_id, device_id, epoch,
        signing_public_key, encryption_public_key, consented_at, member_consent_signature, approved_by_admin_key_id,
        encrypted_channel_key, signed_credential, credential_expires_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now(),$9,$10,$11,$12, now() + interval '30 days')`,
    [randomUUID(), requestId, c, u, device, epoch, key(), key(), randomBytes(64), keyA, randomBytes(60), randomBytes(150)]);
    return { c, adminA, adminB, memberUser, adminKey, request, enroll };
  };

  it('stores pending consent and refuses an old-epoch request for a new-epoch enrollment', async () => {
    const { c, memberUser, request, enroll } = await enrolledCommunity();
    const device = randomUUID();
    const epoch1 = await request(memberUser, device, 1);
    const pending = await client.query('SELECT state FROM communities.emergency_enrollment_requests WHERE id = $1', [epoch1]);
    expect(pending.rows[0].state).toBe('pending');

    await client.query('SAVEPOINT stale');
    await expect(enroll(epoch1, memberUser, device, 2)).rejects.toThrow(/emergency_enrollments_request_same_epoch/);
    await client.query('ROLLBACK TO SAVEPOINT stale');

    await enroll(epoch1, memberUser, device, 1);
    const { rows } = await client.query('SELECT count(*)::int AS n FROM communities.emergency_enrollments WHERE community_id = $1', [c]);
    expect(rows[0].n).toBe(1);
  });

  it('keeps the revoked row when the same device rotates, and allows only one active row', async () => {
    const f = await enrolledCommunity();
    const d = randomUUID();
    const first = await f.request(f.memberUser, d, 1);
    await f.enroll(first, f.memberUser, d, 1);

    // One pending request per member and epoch.
    await client.query('SAVEPOINT pending');
    await expect(f.request(f.memberUser, d, 1)).rejects.toThrow(/emergency_request_pending_member/);
    await client.query('ROLLBACK TO SAVEPOINT pending');

    await client.query("UPDATE communities.emergency_enrollment_requests SET state = 'approved' WHERE id = $1", [first]);
    const replacement = await f.request(f.memberUser, d, 1);
    await client.query('SAVEPOINT dup');
    await expect(f.enroll(replacement, f.memberUser, d, 1)).rejects.toThrow(/emergency_enrollment_active_(member|device)/);
    await client.query('ROLLBACK TO SAVEPOINT dup');

    await client.query('UPDATE communities.emergency_enrollments SET revoked_at = now() WHERE community_id = $1', [f.c]);
    await f.enroll(replacement, f.memberUser, d, 1);
    const { rows } = await client.query(`SELECT count(*) FILTER (WHERE revoked_at IS NULL)::int AS active,
      count(*) FILTER (WHERE revoked_at IS NOT NULL)::int AS revoked
      FROM communities.emergency_enrollments WHERE community_id = $1 AND device_id = $2`, [f.c, d]);
    expect(rows[0]).toEqual({ active: 1, revoked: 1 });
  });

  it('refuses one device or one admin standing in for two recovery admins', async () => {
    const { c, adminA, adminB, adminKey } = await enrolledCommunity();
    const shared = (await client.query('SELECT device_id FROM communities.emergency_admin_keys WHERE community_id = $1 AND user_id = $2', [c, adminA])).rows[0].device_id;
    await client.query('SAVEPOINT device');
    await client.query('UPDATE communities.emergency_admin_keys SET revoked_at = now() WHERE community_id = $1 AND user_id = $2', [c, adminB]);
    await expect(adminKey(adminB, shared)).rejects.toThrow(/emergency_admin_active_device/);
    await client.query('ROLLBACK TO SAVEPOINT device');
    await client.query('SAVEPOINT same_user');
    await expect(adminKey(adminA)).rejects.toThrow(/emergency_admin_active_user/);
    await client.query('ROLLBACK TO SAVEPOINT same_user');
  });

  it('revokes keys and requires rotation when a member leaves or an admin is demoted, and never re-enrolls on rejoin', async () => {
    const { c, adminB, memberUser, request, enroll } = await enrolledCommunity();
    const device = randomUUID();
    await enroll(await request(memberUser, device, 1), memberUser, device, 1);
    const pendingOther = await user();
    await member(c, pendingOther);
    await request(pendingOther, randomUUID(), 1);

    await client.query("UPDATE communities.members SET status = 'left' WHERE community_id = $1 AND user_id = $2", [c, memberUser]);
    let state = await client.query(`SELECT p.rotation_required,
      (SELECT count(*)::int FROM communities.emergency_enrollments e WHERE e.community_id = $1 AND e.user_id = $2 AND e.revoked_at IS NULL) AS active
      FROM communities.emergency_policies p WHERE p.community_id = $1`, [c, memberUser]);
    expect(state.rows[0]).toEqual({ rotation_required: true, active: 0 });

    await client.query("UPDATE communities.members SET status = 'active' WHERE community_id = $1 AND user_id = $2", [c, memberUser]);
    state = await client.query('SELECT count(*)::int AS active FROM communities.emergency_enrollments WHERE community_id = $1 AND user_id = $2 AND revoked_at IS NULL', [c, memberUser]);
    expect(state.rows[0].active).toBe(0);

    // A member who held no key leaving does not force a rotation; their pending request is closed.
    await client.query('UPDATE communities.emergency_policies SET rotation_required = FALSE WHERE community_id = $1', [c]);
    await client.query("UPDATE communities.members SET status = 'removed' WHERE community_id = $1 AND user_id = $2", [c, pendingOther]);
    state = await client.query(`SELECT p.rotation_required, (SELECT state FROM communities.emergency_enrollment_requests r
      WHERE r.community_id = $1 AND r.user_id = $2) AS request FROM communities.emergency_policies p WHERE p.community_id = $1`, [c, pendingOther]);
    expect(state.rows[0]).toEqual({ rotation_required: false, request: 'superseded' });

    await client.query("UPDATE communities.members SET role = 'member' WHERE community_id = $1 AND user_id = $2", [c, adminB]);
    state = await client.query(`SELECT p.rotation_required, (SELECT count(*)::int FROM communities.emergency_admin_keys k
      WHERE k.community_id = $1 AND k.user_id = $2 AND k.revoked_at IS NULL) AS active,
      (SELECT count(*)::int FROM communities.emergency_admin_keys k WHERE k.community_id = $1 AND k.user_id = $2) AS kept
      FROM communities.emergency_policies p WHERE p.community_id = $1`, [c, adminB]);
    expect(state.rows[0]).toEqual({ rotation_required: true, active: 0, kept: 1 });
  });

  it('closes emergency mode when a community is archived, and isolates one community from another', async () => {
    const one = await enrolledCommunity();
    const two = await enrolledCommunity();
    await client.query('UPDATE communities.emergency_policies SET enabled = TRUE WHERE community_id = ANY($1)', [[one.c, two.c]]);
    await client.query("UPDATE communities.communities SET status = 'archived' WHERE id = $1", [one.c]);
    const { rows } = await client.query(`SELECT p.community_id = $1 AS archived, p.enabled, p.rotation_required,
      (SELECT count(*)::int FROM communities.emergency_admin_keys k WHERE k.community_id = p.community_id AND k.revoked_at IS NULL) AS active_admins
      FROM communities.emergency_policies p WHERE p.community_id = ANY($2) ORDER BY 1 DESC`, [one.c, [one.c, two.c]]);
    expect(rows).toEqual([
      { archived: true, enabled: false, rotation_required: true, active_admins: 0 },
      { archived: false, enabled: true, rotation_required: false, active_admins: 2 },
    ]);

    // A request from community two cannot back an enrollment in community one.
    const device = randomUUID();
    const foreign = await two.request(two.memberUser, device, 1);
    await client.query('SAVEPOINT other_community');
    await expect(one.enroll(foreign, two.memberUser, device, 1)).rejects.toThrow(/emergency_enrollments_request_same_epoch/);
    await client.query('ROLLBACK TO SAVEPOINT other_community');

    await client.query('DELETE FROM communities.communities WHERE id = $1', [two.c]);
    const left = await client.query(`SELECT (SELECT count(*) FROM communities.emergency_policies WHERE community_id = $1)
      + (SELECT count(*) FROM communities.emergency_admin_keys WHERE community_id = $1)
      + (SELECT count(*) FROM communities.emergency_enrollment_requests WHERE community_id = $1) AS n`, [two.c]);
    expect(Number(left.rows[0].n)).toBe(0);
  });
});

describe('Sprint 158 emergency preparation flow through community-service on disposable PostgreSQL', () => {
  // Imported here so the migration-only suite above does not depend on the service modules.
  /* eslint-disable @typescript-eslint/no-var-requires */
  const policy = require('../../services/community-service/src/services/emergencyPolicy') as typeof import('../../services/community-service/src/services/emergencyPolicy');
  const releaseKeys = require('../../services/community-service/src/services/emergencyReleaseKey') as typeof import('../../services/community-service/src/services/emergencyReleaseKey');
  const ecrypto = require('../../services/community-service/src/services/emergencyCrypto') as typeof import('../../services/community-service/src/services/emergencyCrypto');
  const core = require('../../packages/shared/src/emergency') as typeof import('../../packages/shared/src/emergency');
  /* eslint-enable @typescript-eslint/no-var-requires */
  const { generateKeyPairSync, sign: nodeSign } = require('node:crypto') as typeof import('node:crypto');

  const pool = createPool();
  let client: PoolClient;
  const q = (text: string, params?: unknown[]) => client.query(text, params as unknown[]);

  beforeAll(async () => { client = await pool.connect(); });
  afterAll(async () => { client?.release(); await pool.end(); });
  beforeEach(async () => { await client.query('BEGIN'); });
  afterEach(async () => { await client.query('ROLLBACK'); });

  const now = () => Math.floor(Date.now() / 1000);
  const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64');
  const deviceKey = () => {
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    return {
      pem: privateKey.export({ format: 'pem', type: 'pkcs8' }) as string,
      publicKey: ecrypto.compressP256(publicKey),
      sign: (m: Uint8Array) => new Uint8Array(nodeSign('sha256', m, { key: privateKey, dsaEncoding: 'ieee-p1363' })),
    };
  };
  const newUser = async () => {
    const id = randomUUID();
    await client.query('INSERT INTO auth.users(id, name, email, password_hash) VALUES ($1,$2,$3,$4)', [id, 'Sprint 158 flow', `${id}@test.example`, 'x']);
    return id;
  };

  const setup = async () => {
    const [adminA, adminB, memberId] = [await newUser(), await newUser(), await newUser()];
    const communityId = randomUUID();
    await client.query('INSERT INTO communities.communities(id, name, description, creator_id) VALUES ($1,$2,$3,$4)', [communityId, `S158 ${communityId}`, 'f', adminA]);
    for (const [u, r] of [[adminA, 'admin'], [adminB, 'admin'], [memberId, 'member']]) {
      await client.query(`INSERT INTO communities.members(community_id, user_id, role, status) VALUES ($1,$2,$3,'active')`, [communityId, u, r]);
    }
    const keys = { [adminA]: deviceKey(), [adminB]: deviceKey() };
    for (const u of [adminA, adminB]) {
      const deviceId = randomUUID();
      const issuedAt = now();
      const message = core.adminKeyPossessionMessage({ communityId, userId: u, deviceId, signingPublicKey: keys[u].publicKey, issuedAt });
      await policy.registerAdminKey(q, communityId, u, { device_id: deviceId, signing_public_key: b64(keys[u].publicKey), issued_at: issuedAt,
        possession_signature: b64(keys[u].sign(message)) });
    }
    await policy.updatePolicy(q, communityId, adminA, { region_code: 'US', location_codes: ['North', 'South'] });
    const sortedAdminKeys = () => [keys[adminA].publicKey, keys[adminB].publicKey].sort((x, y) => Buffer.compare(Buffer.from(x), Buffer.from(y)));
    const member = { signing: deviceKey(), encryption: deviceKey(), deviceId: randomUUID() };
    const consent = async (epoch: number, who = memberId, m = member) => {
      const consentedAt = now();
      const message = core.memberConsentMessage({ communityId, userId: who, deviceId: m.deviceId, epoch, signingPublicKey: m.signing.publicKey,
        encryptionPublicKey: m.encryption.publicKey, consentedAt });
      return policy.submitConsent(q, communityId, who, { device_id: m.deviceId, epoch, signing_public_key: b64(m.signing.publicKey),
        encryption_public_key: b64(m.encryption.publicKey), consented_at: consentedAt, member_consent_signature: b64(m.signing.sign(message)) });
    };
    const credential = async (epoch: number, m = member) => b64(await core.encodeMemberIntroduction({ communityId, epoch, deviceId: m.deviceId,
      memberSigningKey: m.signing.publicKey, expiresAt: now() + 10 * 86_400, adminKeyId: core.keyId(ecrypto.nodeEmergencyCrypto, keys[adminA].publicKey) }, keys[adminA]));
    // The renewing admin's own phone consents to every new epoch; rotate refuses to leave it out.
    const adminPhone = { signing: deviceKey(), encryption: deviceKey(), deviceId: randomUUID() };
    const adminSelf = async (epoch: number) => {
      const own = await consent(epoch, adminA, adminPhone);
      return { request_id: own.request_id, signed_credential: await credential(epoch, adminPhone), encrypted_channel_key: b64(new Uint8Array(8).fill(1)) };
    };
    const rotateTo = async (epoch: number, enrollments: unknown[] = [], includeSelf = true) => policy.rotate(q, communityId, adminA, {
      epoch, signed_admin_key_bundle: b64(keys[adminA].sign(core.adminKeyBundleMessage({ communityId, epoch, adminKeys: sortedAdminKeys() }))),
      enrollments: includeSelf ? [await adminSelf(epoch), ...enrollments] : enrollments, gateways: [] });
    return { communityId, adminA, adminB, memberId, keys, member, consent, credential, rotateTo };
  };

  it('prepares a community end to end, issues a verifiable lease only with the gate open, and rotates without reusing old consent', async () => {
    const s = await setup();
    await expect(policy.updatePolicy(q, s.communityId, s.adminA, { enabled: true })).rejects.toThrow(/no signed admin key bundle/);
    await s.rotateTo(1);

    const first = await s.consent(1);
    await policy.approveEnrollment(q, s.communityId, s.adminA, { request_id: first.request_id, signed_credential: await s.credential(1),
      encrypted_channel_key: b64(new Uint8Array(80).fill(7)) });
    const mine = await policy.ownEnrollment(q, s.communityId, s.memberId);
    expect(mine).toMatchObject({ epoch: 1, encrypted_channel_key: b64(new Uint8Array(80).fill(7)) });
    expect(mine?.admin_keys).toHaveLength(2);

    await policy.updatePolicy(q, s.communityId, s.adminA, { enabled: true });
    const release = deviceKey();
    const releaseKey = releaseKeys.loadReleaseKey((path) => { if (path === releaseKeys.RELEASE_KEY_PATH) return release.pem; throw new Error('absent'); });
    await expect(policy.issueLease(q, s.communityId, s.memberId, { device_id: s.member.deviceId }, { gateOpen: policy.EMERGENCY_LEASE_RELEASE_GATE, releaseKey }))
      .rejects.toThrow(/not available yet/);
    const issued = await policy.issueLease(q, s.communityId, s.memberId, { device_id: s.member.deviceId }, { gateOpen: true, releaseKey });
    const peer = new core.EmergencyPeerDirectory({ crypto: ecrypto.nodeEmergencyCrypto, communityId: s.communityId, epoch: 1, selfDeviceId: randomUUID(),
      adminKeys: [s.keys[s.adminA].publicKey, s.keys[s.adminB].publicKey], releaseKey: release.publicKey, locationCount: 2, now });
    expect(peer.receive(new Uint8Array(Buffer.from(issued.lease as string, 'base64')))).toMatchObject({ state: 'accepted' });
    expect(peer.receive(new Uint8Array(Buffer.from(mine?.signed_credential as string, 'base64')))).toMatchObject({ state: 'accepted' });

    // The epoch-1 request cannot enroll anyone again, and cannot be carried into epoch 2.
    await client.query('SAVEPOINT reuse');
    await expect(s.rotateTo(2, [{ request_id: first.request_id, signed_credential: await s.credential(2), encrypted_channel_key: b64(new Uint8Array(8)) }]))
      .rejects.toThrow(/no longer pending/);
    await client.query('ROLLBACK TO SAVEPOINT reuse');

    const next = await s.consent(2);
    await s.rotateTo(2, [{ request_id: next.request_id, signed_credential: await s.credential(2), encrypted_channel_key: b64(new Uint8Array(8).fill(9)) }]);
    const { rows } = await client.query(`SELECT epoch, revoked_at IS NULL AS active FROM communities.emergency_enrollments
      WHERE community_id = $1 AND user_id = $2 ORDER BY epoch`, [s.communityId, s.memberId]);
    expect(rows).toEqual([{ epoch: 1, active: false }, { epoch: 2, active: true }]);
  });

  it('refuses a renewal that leaves out the renewing admin, and closes consent given for a past epoch', async () => {
    const s = await setup();
    await client.query('SAVEPOINT without_self');
    await expect(s.rotateTo(1, [], false)).rejects.toThrow(/Include your own consent/);
    await client.query('ROLLBACK TO SAVEPOINT without_self');
    await s.rotateTo(1);

    // Consent for epoch 1 that nobody approved is closed when epoch 2 starts, so it no longer shows as waiting.
    await s.consent(1);
    expect((await policy.memberView(q, s.communityId, s.memberId, null)).me.pending_epoch).toBe(1);
    await s.rotateTo(2);
    expect((await policy.memberView(q, s.communityId, s.memberId, null)).me).toMatchObject({ pending_epoch: null, enrolled: false });
    const { rows } = await client.query(`SELECT state FROM communities.emergency_enrollment_requests
      WHERE community_id = $1 AND user_id = $2`, [s.communityId, s.memberId]);
    expect(rows).toEqual([{ state: 'superseded' }]);
  });

  it('holds the policy row while consent is checked and stored, so a rotation cannot slip between (Codex round 3)', async () => {
    const s = await setup();
    await s.rotateTo(1);
    const seen: string[] = [];
    const recording = (text: string, params?: unknown[]) => { seen.push(text.replace(/\s+/g, ' ')); return client.query(text, params as unknown[]); };
    const m = { signing: deviceKey(), encryption: deviceKey(), deviceId: randomUUID() };
    const consentedAt = now();
    const message = core.memberConsentMessage({ communityId: s.communityId, userId: s.memberId, deviceId: m.deviceId, epoch: 2,
      signingPublicKey: m.signing.publicKey, encryptionPublicKey: m.encryption.publicKey, consentedAt });
    await policy.submitConsent(recording, s.communityId, s.memberId, { device_id: m.deviceId, epoch: 2, signing_public_key: b64(m.signing.publicKey),
      encryption_public_key: b64(m.encryption.publicKey), consented_at: consentedAt, member_consent_signature: b64(m.signing.sign(message)) });
    const lock = seen.findIndex((t) => /FROM communities\.emergency_policies .*FOR UPDATE/.test(t));
    const insert = seen.findIndex((t) => /INSERT INTO communities\.emergency_enrollment_requests/.test(t));
    expect(lock).toBeGreaterThanOrEqual(0);
    expect(insert).toBeGreaterThan(lock);
    // Rotation takes the same lock before it moves the epoch and closes past consent.
    const rotation: string[] = [];
    const recordRotation = (text: string, params?: unknown[]) => { rotation.push(text.replace(/\s+/g, ' ')); return client.query(text, params as unknown[]); };
    const phone = { signing: deviceKey(), encryption: deviceKey(), deviceId: randomUUID() };
    const own = await s.consent(2, s.adminA, phone);
    await policy.rotate(recordRotation, s.communityId, s.adminA, {
      epoch: 2, signed_admin_key_bundle: b64(s.keys[s.adminA].sign(core.adminKeyBundleMessage({ communityId: s.communityId, epoch: 2,
        adminKeys: [s.keys[s.adminA].publicKey, s.keys[s.adminB].publicKey].sort((x, y) => Buffer.compare(Buffer.from(x), Buffer.from(y))) }))),
      enrollments: [{ request_id: own.request_id, signed_credential: await s.credential(2, phone), encrypted_channel_key: b64(new Uint8Array(8)) }], gateways: [] });
    expect(/FROM communities\.emergency_policies .*FOR UPDATE/.test(rotation[0])).toBe(true);
  });

  it('refuses one member consenting with another member\'s device id', async () => {
    const s = await setup();
    await s.rotateTo(1);
    await s.consent(1);
    // adminB tries to claim the member's phone id with its own keys.
    const thief = { signing: deviceKey(), encryption: deviceKey(), deviceId: s.member.deviceId };
    await expect(s.consent(1, s.adminB, thief)).rejects.toThrow(/belongs to another member/);
  });

  it('keeps revoked gateway history, allows one active row per gateway, and keeps gateways, members and communities apart', async () => {
    const s = await setup();
    await s.rotateTo(1);
    const gw = { signing: deviceKey(), encryption: deviceKey(), link: deviceKey(), deviceId: randomUUID() };
    const fingerprint = new Uint8Array(ecrypto.nodeEmergencyCrypto.sha256(gw.link.publicKey));
    const body = (by: string, epoch = 1) => {
      const challenge = new Uint8Array(16).fill(3);
      const possession = core.gatewayPossessionMessage({ communityId: s.communityId, gatewayDeviceId: gw.deviceId, signingPublicKey: gw.signing.publicKey,
        encryptionPublicKey: gw.encryption.publicKey, localLinkFingerprint: fingerprint, challenge });
      const approval = core.gatewayApprovalMessage({ communityId: s.communityId, gatewayDeviceId: gw.deviceId, epoch, signingPublicKey: gw.signing.publicKey,
        encryptionPublicKey: gw.encryption.publicKey, localLinkFingerprint: fingerprint });
      return { gateway_device_id: gw.deviceId, signing_public_key: b64(gw.signing.publicKey), encryption_public_key: b64(gw.encryption.publicKey),
        local_link_fingerprint: b64(fingerprint), challenge: b64(challenge), possession_signature: b64(gw.signing.sign(possession)),
        signed_approval: b64(s.keys[by].sign(approval)), encrypted_channel_key: b64(new Uint8Array(94).fill(5)) };
    };

    const release = deviceKey();
    const releaseKey = releaseKeys.loadReleaseKey(() => release.pem);
    await client.query('SAVEPOINT no_release_key');
    await expect(policy.registerGateway(q, s.communityId, s.adminA, body(s.adminA), null)).rejects.toThrow(/release key/);
    await client.query('ROLLBACK TO SAVEPOINT no_release_key');
    const first = await policy.registerGateway(q, s.communityId, s.adminA, body(s.adminA), releaseKey);
    // The gateway trusts setup only with the backend release key's signature over its own enrollment.
    const { rows: [stored] } = await client.query('SELECT signed_admin_key_bundle FROM communities.emergency_policies WHERE community_id = $1', [s.communityId]);
    const bundle = new Uint8Array(stored.signed_admin_key_bundle).subarray(64);
    const enrollment = core.gatewayEnrollmentMessage({ communityId: s.communityId, gatewayDeviceId: gw.deviceId, epoch: 1,
      signingPublicKey: gw.signing.publicKey, encryptionPublicKey: gw.encryption.publicKey, localLinkFingerprint: fingerprint,
      adminKeyBundleDigest: ecrypto.nodeEmergencyCrypto.sha256(bundle), regionCode: 'US' });
    expect(ecrypto.nodeEmergencyCrypto.verify(release.publicKey, enrollment, new Uint8Array(Buffer.from(first.signed_enrollment as string, 'base64'))))
      .toBe(true);
    // Setting the same gateway up again (Codex round 3) keeps its row and signs its enrollment again.
    const repeat = await policy.registerGateway(q, s.communityId, s.adminB, body(s.adminB), releaseKey);
    expect(repeat.id).toBe(first.id);
    expect(ecrypto.nodeEmergencyCrypto.verify(release.publicKey, enrollment, new Uint8Array(Buffer.from(repeat.signed_enrollment as string, 'base64'))))
      .toBe(true);
    expect((await client.query(`SELECT count(*)::int AS n FROM communities.emergency_gateways WHERE community_id = $1`, [s.communityId])).rows[0].n)
      .toBe(1);
    expect((await policy.activeGateways(q, s.communityId)).map((g: any) => [g.id, g.signing_public_key, g.local_link_fingerprint]))
      .toEqual([[first.id, b64(gw.signing.publicKey), b64(fingerprint)]]);
    // The same gateway id showing other keys is refused until the old one is revoked.
    const realSigning = gw.signing;
    gw.signing = deviceKey();
    await client.query('SAVEPOINT duplicate_gateway');
    await expect(policy.registerGateway(q, s.communityId, s.adminB, body(s.adminB), releaseKey)).rejects.toThrow(/other keys/);
    await client.query('ROLLBACK TO SAVEPOINT duplicate_gateway');
    gw.signing = realSigning;

    // A member cannot approve a gateway; another community cannot revoke this one.
    await client.query('SAVEPOINT member_gateway');
    await expect(policy.registerGateway(q, s.communityId, s.memberId, body(s.adminA), releaseKey)).rejects.toThrow(/admin device/);
    await client.query('ROLLBACK TO SAVEPOINT member_gateway');
    const other = await setup();
    await client.query('SAVEPOINT foreign_gateway');
    await expect(policy.revokeGateway(q, other.communityId, first.id)).rejects.toThrow(/No active gateway/);
    await client.query('ROLLBACK TO SAVEPOINT foreign_gateway');

    await policy.revokeGateway(q, s.communityId, first.id);
    expect((await policy.memberView(q, s.communityId, s.adminA, null)).rotation_required).toBe(true);
    const again = await policy.registerGateway(q, s.communityId, s.adminB, body(s.adminB), releaseKey);
    const { rows } = await client.query(`SELECT id, revoked_at IS NULL AS active FROM communities.emergency_gateways
      WHERE community_id = $1 AND gateway_device_id = $2 ORDER BY created_at, revoked_at NULLS LAST`, [s.communityId, gw.deviceId]);
    expect(rows).toEqual([{ id: first.id, active: false }, { id: again.id, active: true }]);
    // Gateway rows never appear as member enrollments.
    const { rows: enrolled } = await client.query(`SELECT count(*)::int AS n FROM communities.emergency_enrollments
      WHERE community_id = $1 AND device_id = $2`, [s.communityId, gw.deviceId]);
    expect(enrolled[0].n).toBe(0);
  });

  it('fails closed after a member leaves, and keeps one community\'s request out of another', async () => {
    const s = await setup();
    await s.rotateTo(1);
    const request1 = await s.consent(1);
    await policy.approveEnrollment(q, s.communityId, s.adminA, { request_id: request1.request_id, signed_credential: await s.credential(1),
      encrypted_channel_key: b64(new Uint8Array(8)) });
    await policy.updatePolicy(q, s.communityId, s.adminA, { enabled: true });

    const other = await setup();
    await other.rotateTo(1);
    await client.query('SAVEPOINT foreign_request');
    await expect(policy.approveEnrollment(q, other.communityId, other.adminA, { request_id: request1.request_id,
      signed_credential: await other.credential(1), encrypted_channel_key: b64(new Uint8Array(8)) })).rejects.toThrow(/No pending request/);
    await client.query('ROLLBACK TO SAVEPOINT foreign_request');

    await client.query(`UPDATE communities.members SET status = 'left' WHERE community_id = $1 AND user_id = $2`, [s.communityId, s.memberId]);
    const view = await policy.memberView(q, s.communityId, s.adminA, null);
    expect(view).toMatchObject({ enabled: true, rotation_required: true, available: false });
    const release = deviceKey();
    const releaseKey = releaseKeys.loadReleaseKey(() => release.pem);
    await expect(policy.issueLease(q, s.communityId, s.memberId, { device_id: s.member.deviceId }, { gateOpen: true, releaseKey }))
      .rejects.toThrow(/not enabled/);

    // A demoted admin leaves one recovery authority: rotation is refused.
    await client.query(`UPDATE communities.members SET role = 'member' WHERE community_id = $1 AND user_id = $2`, [s.communityId, s.adminB]);
    await expect(s.rotateTo(2)).rejects.toThrow(/Two different live admins/);
  });
});
