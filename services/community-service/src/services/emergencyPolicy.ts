/**
 * Community emergency radio policy and online preparation (Sprint 158).
 *
 * Online preparation (admin device keys, member consent, enrollment, gateways, key rotation) works
 * while transmission is gated. No transmit lease is issued while EMERGENCY_LEASE_RELEASE_GATE is false,
 * whatever a community's stored policy says. Every query carries an explicit community predicate:
 * the service role bypasses RLS (gotcha database-roles-bypass-rls-so-rls-is-not-an-isolation-proof).
 */
import { randomUUID } from 'crypto';
import {
  FRAME_TYPE,
  LORA_REGIONS,
  adminKeyBundleMessage,
  adminKeyPossessionMessage,
  decodeFrame,
  encodeLeaseIntroduction,
  equalBytes,
  fromHex,
  gatewayApprovalMessage,
  gatewayEnrollmentMessage,
  gatewayPossessionMessage,
  keyId,
  memberConsentMessage,
  toHex,
} from '@karmyq/shared/emergency';
import type { TxQuery } from '../database/db';
import { isP256PublicKey, nodeEmergencyCrypto as crypto } from './emergencyCrypto';
import type { ReleaseKey } from './emergencyReleaseKey';

/**
 * Production release gate for transmit leases. It stays false until the maintainer authorizes
 * activation after hardware and security acceptance. Changing it is a reviewed code change, never
 * configuration.
 */
export const EMERGENCY_LEASE_RELEASE_GATE = false;

/** Signed timestamps (possession, consent) must be within this many seconds of the server clock. */
export const PROOF_WINDOW_SECONDS = 600;
export const MAX_ENVELOPE_BYTES = 512;
export const MAX_LOCATION_CODES = 32;

/** Meshtastic LoRa region names. A community chooses one explicitly; there is no default. */
/** LoRa region names a community may choose; one list shared with the phone and the gateway. */
export const RADIO_REGIONS = LORA_REGIONS;

export class EmergencyError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) {
    super(message);
  }
}
const fail = (status: number, code: string, message: string): never => { throw new EmergencyError(status, code, message); };

const nowSeconds = () => Math.floor(Date.now() / 1000);

/** Strict base64 to bytes; anything else is a 400. */
export function bytesField(value: unknown, name: string, length?: { exact?: number; max?: number }): Uint8Array {
  if (typeof value !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(value) || value.length % 4 !== 0) {
    fail(400, 'INVALID_FIELD', `${name} must be base64`);
  }
  const bytes = new Uint8Array(Buffer.from(value as string, 'base64'));
  if (length?.exact !== undefined && bytes.length !== length.exact) fail(400, 'INVALID_FIELD', `${name} must be ${length.exact} bytes`);
  if (length?.max !== undefined && (bytes.length === 0 || bytes.length > length.max)) fail(400, 'INVALID_FIELD', `${name} must be 1 to ${length.max} bytes`);
  return bytes;
}

export function publicKeyField(value: unknown, name: string): Uint8Array {
  const bytes = bytesField(value, name, { exact: 33 });
  if (!isP256PublicKey(bytes)) fail(400, 'INVALID_FIELD', `${name} is not a P-256 public key`);
  return bytes;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function uuidField(value: unknown, name: string): string {
  if (typeof value !== 'string' || !UUID_RE.test(value)) fail(400, 'INVALID_FIELD', `${name} must be a UUID`);
  return (value as string).toLowerCase();
}

function timeField(value: unknown, name: string): number {
  if (!Number.isInteger(value)) fail(400, 'INVALID_FIELD', `${name} must be unix seconds`);
  if (Math.abs((value as number) - nowSeconds()) > PROOF_WINDOW_SECONDS) fail(400, 'STALE_PROOF', `${name} is outside the allowed window`);
  return value as number;
}

const b64 = (bytes: Uint8Array | Buffer | null | undefined) => (bytes ? Buffer.from(bytes).toString('base64') : null);
const asBytes = (value: Buffer | Uint8Array) => new Uint8Array(value);

export interface PolicyRow {
  community_id: string;
  enabled: boolean;
  rotation_required: boolean;
  region_code: string | null;
  location_codes: string[];
  signed_admin_key_bundle: Buffer | null;
  epoch: number;
  credential_ttl_days: number;
}

const POLICY_COLUMNS = 'community_id, enabled, rotation_required, region_code, location_codes, signed_admin_key_bundle, epoch, credential_ttl_days';

/** The stored policy, or the implicit disabled policy for a community that never set one. */
export async function readPolicy(q: TxQuery, communityId: string, forUpdate = false): Promise<PolicyRow> {
  const { rows } = await q(`SELECT ${POLICY_COLUMNS} FROM communities.emergency_policies WHERE community_id = $1${forUpdate ? ' FOR UPDATE' : ''}`, [communityId]);
  return rows[0] ?? {
    community_id: communityId, enabled: false, rotation_required: false, region_code: null, location_codes: [],
    signed_admin_key_bundle: null, epoch: 0, credential_ttl_days: 30,
  };
}

async function ensurePolicyRow(q: TxQuery, communityId: string, userId: string): Promise<PolicyRow> {
  await q(`INSERT INTO communities.emergency_policies (community_id, updated_by) VALUES ($1, $2)
           ON CONFLICT (community_id) DO NOTHING`, [communityId, userId]);
  return readPolicy(q, communityId, true);
}

export interface ActiveAdminKey { id: string; user_id: string; device_id: string; signing_public_key: Buffer }

export async function activeAdminKeys(q: TxQuery, communityId: string): Promise<ActiveAdminKey[]> {
  const { rows } = await q(`SELECT id, user_id, device_id, signing_public_key FROM communities.emergency_admin_keys
    WHERE community_id = $1 AND revoked_at IS NULL ORDER BY signing_public_key`, [communityId]);
  return rows;
}

/** Two recovery authorities: two different live admins, two different devices, two different keys. */
export function distinctRecoveryAdmins(keys: ActiveAdminKey[], liveAdminIds: Set<string>): boolean {
  const live = keys.filter((k) => liveAdminIds.has(String(k.user_id)));
  const users = new Set(live.map((k) => String(k.user_id)));
  const devices = new Set(live.map((k) => String(k.device_id)));
  const signing = new Set(live.map((k) => toHex(asBytes(k.signing_public_key))));
  return users.size >= 2 && devices.size >= 2 && signing.size >= 2;
}

export async function liveAdminIds(q: TxQuery, communityId: string): Promise<Set<string>> {
  const { rows } = await q(`SELECT user_id FROM communities.members
    WHERE community_id = $1 AND status = 'active' AND role = 'admin'`, [communityId]);
  return new Set(rows.map((r: { user_id: string }) => String(r.user_id)));
}

/** The caller's own active admin key, required for any signed admin action. */
async function callerAdminKey(q: TxQuery, communityId: string, userId: string): Promise<ActiveAdminKey> {
  const { rows } = await q(`SELECT id, user_id, device_id, signing_public_key FROM communities.emergency_admin_keys
    WHERE community_id = $1 AND user_id = $2 AND revoked_at IS NULL`, [communityId, userId]);
  if (!rows[0]) fail(403, 'EMERGENCY_ADMIN_DEVICE_REQUIRED', 'Register this admin device first');
  return rows[0];
}

export function validatePolicyInput(body: any): { region_code?: string | null; location_codes?: string[]; credential_ttl_days?: number; enabled?: boolean } {
  const out: { region_code?: string | null; location_codes?: string[]; credential_ttl_days?: number; enabled?: boolean } = {};
  if (body.region_code !== undefined) {
    if (body.region_code !== null && !(RADIO_REGIONS as readonly string[]).includes(body.region_code)) fail(400, 'INVALID_REGION', 'region_code must be a LoRa region name');
    out.region_code = body.region_code;
  }
  if (body.location_codes !== undefined) {
    const list = body.location_codes;
    if (!Array.isArray(list) || list.length > MAX_LOCATION_CODES
      || !list.every((v: unknown) => typeof v === 'string' && /^[A-Za-z0-9 _-]{1,24}$/.test(v))
      || new Set(list).size !== list.length) {
      fail(400, 'INVALID_LOCATIONS', `location_codes must be up to ${MAX_LOCATION_CODES} distinct short names`);
    }
    out.location_codes = list;
  }
  if (body.credential_ttl_days !== undefined) {
    if (!Number.isInteger(body.credential_ttl_days) || body.credential_ttl_days < 1 || body.credential_ttl_days > 30) {
      fail(400, 'INVALID_TTL', 'credential_ttl_days must be 1 to 30');
    }
    out.credential_ttl_days = body.credential_ttl_days;
  }
  if (body.enabled !== undefined) {
    if (typeof body.enabled !== 'boolean') fail(400, 'INVALID_FIELD', 'enabled must be true or false');
    out.enabled = body.enabled;
  }
  return out;
}

/** What still blocks enabling, in plain words. Empty means the community may be enabled. */
export async function enablementBlockers(q: TxQuery, policy: PolicyRow): Promise<string[]> {
  const blockers: string[] = [];
  if (!policy.region_code) blockers.push('region not chosen');
  if (policy.epoch < 1 || !policy.signed_admin_key_bundle) blockers.push('no signed admin key bundle yet');
  if (policy.rotation_required) blockers.push('key rotation required');
  const keys = await activeAdminKeys(q, policy.community_id);
  if (!distinctRecoveryAdmins(keys, await liveAdminIds(q, policy.community_id))) {
    blockers.push('two different live admins must each register their own device');
  }
  return blockers;
}

export async function updatePolicy(q: TxQuery, communityId: string, userId: string, body: any): Promise<PolicyRow> {
  const input = validatePolicyInput(body);
  const policy = await ensurePolicyRow(q, communityId, userId);
  const next = { ...policy, ...input };
  if (input.enabled === true && !policy.enabled) {
    const blockers = await enablementBlockers(q, next);
    if (blockers.length) fail(409, 'EMERGENCY_PREREQUISITES', `Cannot enable: ${blockers.join('; ')}`);
  }
  await q(`UPDATE communities.emergency_policies
    SET enabled = $2, region_code = $3, location_codes = $4::jsonb, credential_ttl_days = $5, updated_by = $6, updated_at = NOW()
    WHERE community_id = $1`, [communityId, next.enabled, next.region_code, JSON.stringify(next.location_codes), next.credential_ttl_days, userId]);
  return readPolicy(q, communityId);
}

export async function registerAdminKey(q: TxQuery, communityId: string, userId: string, body: any) {
  const deviceId = uuidField(body.device_id, 'device_id');
  const signingPublicKey = publicKeyField(body.signing_public_key, 'signing_public_key');
  const issuedAt = timeField(body.issued_at, 'issued_at');
  const signature = bytesField(body.possession_signature, 'possession_signature', { exact: 64 });
  const message = adminKeyPossessionMessage({ communityId, userId, deviceId, signingPublicKey, issuedAt });
  if (!crypto.verify(signingPublicKey, message, signature)) fail(400, 'INVALID_PROOF', 'possession proof does not verify');

  const policy = await ensurePolicyRow(q, communityId, userId);
  await q(`UPDATE communities.emergency_admin_keys SET revoked_at = NOW()
    WHERE community_id = $1 AND user_id = $2 AND revoked_at IS NULL`, [communityId, userId]);
  const id = randomUUID();
  try {
    await q(`INSERT INTO communities.emergency_admin_keys (id, community_id, user_id, device_id, signing_public_key, possession_signature)
      VALUES ($1, $2, $3, $4, $5, $6)`, [id, communityId, userId, deviceId, Buffer.from(signingPublicKey), Buffer.from(signature)]);
  } catch (error: any) {
    if (error?.code === '23505') fail(409, 'EMERGENCY_ADMIN_DEVICE_TAKEN', 'That device or key already belongs to another admin');
    throw error;
  }
  // Any admin key change after the first epoch makes the signed bundle stale.
  if (policy.epoch >= 1) {
    await q(`UPDATE communities.emergency_policies SET rotation_required = TRUE, updated_at = NOW() WHERE community_id = $1`, [communityId]);
  }
  return { id, device_id: deviceId, key_id: toHex(keyId(crypto, signingPublicKey)) };
}

export async function submitConsent(q: TxQuery, communityId: string, userId: string, body: any) {
  const deviceId = uuidField(body.device_id, 'device_id');
  const signingPublicKey = publicKeyField(body.signing_public_key, 'signing_public_key');
  const encryptionPublicKey = publicKeyField(body.encryption_public_key, 'encryption_public_key');
  if (equalBytes(signingPublicKey, encryptionPublicKey)) fail(400, 'INVALID_FIELD', 'signing and encryption keys must differ');
  const consentedAt = timeField(body.consented_at, 'consented_at');
  const signature = bytesField(body.member_consent_signature, 'member_consent_signature', { exact: 64 });
  // Locks the policy row until this consent is stored, so a rotation cannot move the epoch and close
  // pending consent between this check and the insert (it waits, then closes this one if it is past).
  // Without a row there is no region, so no rotation can run.
  const policy = await readPolicy(q, communityId, true);
  const allowed = new Set([Math.max(policy.epoch, 1), policy.epoch + 1]);
  if (!Number.isInteger(body.epoch) || !allowed.has(body.epoch)) fail(409, 'WRONG_EPOCH', 'Consent must name the current or next key epoch');
  const epoch = body.epoch as number;
  const message = memberConsentMessage({ communityId, userId, deviceId, epoch, signingPublicKey, encryptionPublicKey, consentedAt });
  if (!crypto.verify(signingPublicKey, message, signature)) fail(400, 'INVALID_PROOF', 'consent signature does not verify');

  // A device id belongs to one member: another member's live enrollment or pending request for it is refused, so
  // nobody can revoke someone else's phone by consenting under its id.
  const taken = await q(`SELECT 1 FROM communities.emergency_enrollments
      WHERE community_id = $1 AND device_id = $2 AND user_id <> $3 AND revoked_at IS NULL
    UNION ALL SELECT 1 FROM communities.emergency_enrollment_requests
      WHERE community_id = $1 AND device_id = $2 AND user_id <> $3 AND state = 'pending' LIMIT 1`, [communityId, deviceId, userId]);
  if (taken.rows.length) fail(409, 'DEVICE_IN_USE', 'That device id belongs to another member');
  await q(`UPDATE communities.emergency_enrollment_requests SET state = 'superseded'
    WHERE community_id = $1 AND user_id = $2 AND epoch = $3 AND state = 'pending'`, [communityId, userId, epoch]);
  const id = randomUUID();
  await q(`INSERT INTO communities.emergency_enrollment_requests
    (id, community_id, user_id, device_id, epoch, signing_public_key, encryption_public_key, consented_at, member_consent_signature)
    VALUES ($1, $2, $3, $4, $5, $6, $7, to_timestamp($8), $9)`,
  [id, communityId, userId, deviceId, epoch, Buffer.from(signingPublicKey), Buffer.from(encryptionPublicKey), consentedAt, Buffer.from(signature)]);
  return { request_id: id, epoch, state: 'pending' };
}

export async function pendingRequests(q: TxQuery, communityId: string) {
  const policy = await readPolicy(q, communityId);
  const { rows } = await q(`SELECT r.id, r.user_id, r.device_id, r.epoch, r.signing_public_key, r.encryption_public_key,
      r.consented_at, r.member_consent_signature, r.state, r.created_at
    FROM communities.emergency_enrollment_requests r
    JOIN communities.members m ON m.community_id = r.community_id AND m.user_id = r.user_id AND m.status = 'active'
    WHERE r.community_id = $1 AND r.state = 'pending' AND r.epoch >= $2
    ORDER BY r.created_at`, [communityId, Math.max(policy.epoch, 1)]);
  return rows.map((r: any) => ({
    ...r,
    signing_public_key: b64(r.signing_public_key),
    encryption_public_key: b64(r.encryption_public_key),
    member_consent_signature: b64(r.member_consent_signature),
  }));
}

interface CredentialCheck { communityId: string; epoch: number; deviceId: string; signingPublicKey: Uint8Array; admin: ActiveAdminKey; ttlDays: number }

/** The signed credential is the admin-signed member introduction frame for that device and epoch. */
export function verifyCredential(bytes: Uint8Array, c: CredentialCheck): number {
  const decoded = decodeFrame(bytes);
  if (!decoded.ok || decoded.frame.type !== FRAME_TYPE.memberIntroduction) return fail(400, 'INVALID_CREDENTIAL', 'credential is not a member introduction');
  const f = decoded.frame;
  const adminKey = asBytes(c.admin.signing_public_key);
  if (f.communityId !== c.communityId || f.epoch !== c.epoch || f.deviceId !== c.deviceId
    || !equalBytes(f.memberSigningKey, c.signingPublicKey) || !equalBytes(f.adminKeyId, keyId(crypto, adminKey))) {
    return fail(400, 'INVALID_CREDENTIAL', 'credential does not match the request, epoch or signing admin device');
  }
  if (!crypto.verify(adminKey, f.signedBytes, f.signature)) return fail(400, 'INVALID_CREDENTIAL', 'credential signature does not verify');
  const now = nowSeconds();
  if (f.expiresAt <= now || f.expiresAt > now + c.ttlDays * 86_400) fail(400, 'INVALID_CREDENTIAL', `credential must expire within ${c.ttlDays} days`);
  return f.expiresAt;
}

async function approveRequest(q: TxQuery, communityId: string, admin: ActiveAdminKey, policy: PolicyRow, epoch: number, item: any) {
  const requestId = uuidField(item?.request_id, 'request_id');
  const credential = bytesField(item?.signed_credential, 'signed_credential', { max: 233 });
  const envelope = bytesField(item?.encrypted_channel_key, 'encrypted_channel_key', { max: MAX_ENVELOPE_BYTES });
  const { rows } = await q(`SELECT r.id, r.user_id, r.device_id, r.epoch, r.signing_public_key, r.encryption_public_key,
      r.consented_at, r.member_consent_signature, r.state
    FROM communities.emergency_enrollment_requests r
    JOIN communities.members m ON m.community_id = r.community_id AND m.user_id = r.user_id AND m.status = 'active'
    WHERE r.id = $1 AND r.community_id = $2 FOR UPDATE OF r`, [requestId, communityId]);
  const request = rows[0];
  if (!request) fail(404, 'REQUEST_NOT_FOUND', 'No pending request from a current member');
  if (request.state !== 'pending') fail(409, 'REQUEST_NOT_PENDING', 'That request is no longer pending');
  if (request.epoch !== epoch) fail(409, 'WRONG_EPOCH', 'That consent was given for another key epoch');
  const expiresAt = verifyCredential(credential, {
    communityId, epoch, deviceId: String(request.device_id), signingPublicKey: asBytes(request.signing_public_key), admin, ttlDays: policy.credential_ttl_days,
  });
  const other = await q(`SELECT 1 FROM communities.emergency_enrollments
    WHERE community_id = $1 AND device_id = $2 AND user_id <> $3 AND revoked_at IS NULL LIMIT 1`, [communityId, request.device_id, request.user_id]);
  if (other.rows.length) fail(409, 'DEVICE_IN_USE', 'That device id belongs to another member');
  // Re-enrollment keeps the member's former row as revoked history. Only their own rows are touched.
  await q(`UPDATE communities.emergency_enrollments SET revoked_at = NOW()
    WHERE community_id = $1 AND epoch = $2 AND revoked_at IS NULL AND user_id = $3`,
  [communityId, epoch, request.user_id]);
  await q(`INSERT INTO communities.emergency_enrollments
    (id, request_id, community_id, user_id, device_id, epoch, signing_public_key, encryption_public_key, consented_at,
     member_consent_signature, approved_by_admin_key_id, encrypted_channel_key, signed_credential, credential_expires_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, to_timestamp($14))`,
  [randomUUID(), requestId, communityId, request.user_id, request.device_id, epoch, request.signing_public_key,
    request.encryption_public_key, request.consented_at, request.member_consent_signature, admin.id,
    Buffer.from(envelope), Buffer.from(credential), expiresAt]);
  await q(`UPDATE communities.emergency_enrollment_requests SET state = 'approved' WHERE id = $1 AND community_id = $2`, [requestId, communityId]);
  return { request_id: requestId, user_id: String(request.user_id), credential_expires_at: new Date(expiresAt * 1000).toISOString() };
}

export async function approveEnrollment(q: TxQuery, communityId: string, userId: string, body: any) {
  const policy = await readPolicy(q, communityId, true);
  if (policy.epoch < 1) fail(409, 'NO_EPOCH', 'Publish the first signed admin key bundle before enrolling members');
  if (policy.rotation_required) fail(409, 'ROTATION_REQUIRED', 'Rotate the community key before enrolling members');
  const admin = await callerAdminKey(q, communityId, userId);
  const result = await approveRequest(q, communityId, admin, policy, policy.epoch, body);
  return { request_id: result.request_id, credential_expires_at: result.credential_expires_at };
}

export async function ownEnrollment(q: TxQuery, communityId: string, userId: string) {
  const policy = await readPolicy(q, communityId);
  const { rows } = await q(`SELECT device_id, epoch, encrypted_channel_key, signed_credential, credential_expires_at
    FROM communities.emergency_enrollments
    WHERE community_id = $1 AND user_id = $2 AND epoch = $3 AND revoked_at IS NULL`, [communityId, userId, policy.epoch]);
  const row = rows[0];
  if (!row) return null;
  const keys = await activeAdminKeys(q, communityId);
  return {
    device_id: row.device_id,
    epoch: row.epoch,
    encrypted_channel_key: b64(row.encrypted_channel_key),
    signed_credential: b64(row.signed_credential),
    credential_expires_at: row.credential_expires_at,
    signed_admin_key_bundle: b64(policy.signed_admin_key_bundle),
    admin_keys: keys.map((k) => b64(k.signing_public_key)),
    rotation_required: policy.rotation_required,
  };
}

export interface LeaseDecision { gateOpen: boolean; releaseKey: ReleaseKey | null; now?: number }

/** Issue a transmit lease, or refuse. The route always passes the production gate. */
export async function issueLease(q: TxQuery, communityId: string, userId: string, body: any, d: LeaseDecision) {
  if (!d.gateOpen) fail(403, 'EMERGENCY_RELEASE_GATED', 'Emergency radio mode is not available yet');
  if (!d.releaseKey) fail(503, 'EMERGENCY_RELEASE_KEY_MISSING', 'Emergency radio mode is not available');
  const deviceId = uuidField(body?.device_id, 'device_id');
  const policy = await readPolicy(q, communityId);
  if (!policy.enabled || policy.rotation_required || policy.epoch < 1) fail(409, 'EMERGENCY_NOT_READY', 'This community has not enabled emergency radio mode');
  const { rows } = await q(`SELECT e.credential_expires_at FROM communities.emergency_enrollments e
    JOIN communities.members m ON m.community_id = e.community_id AND m.user_id = e.user_id AND m.status = 'active'
    WHERE e.community_id = $1 AND e.user_id = $2 AND e.device_id = $3 AND e.epoch = $4 AND e.revoked_at IS NULL`,
  [communityId, userId, deviceId, policy.epoch]);
  const now = d.now ?? nowSeconds();
  const expiresAt = rows[0] ? Math.floor(new Date(rows[0].credential_expires_at).getTime() / 1000) : 0;
  if (expiresAt <= now) fail(403, 'NOT_ENROLLED', 'This device has no current enrollment');
  const key = d.releaseKey as ReleaseKey;
  const lease = await encodeLeaseIntroduction({
    communityId, epoch: policy.epoch, deviceId, expiresAt, releaseKeyId: fromHex(key.keyId),
  }, key);
  return { lease: b64(lease), expires_at: new Date(expiresAt * 1000).toISOString(), epoch: policy.epoch };
}

/**
 * The backend's release-key signature over one gateway's enrollment: its keys, the epoch's exact admin-key bundle
 * (by digest) and the community region. The gateway checks it against the release key its operator pinned.
 */
function signGatewayEnrollment(releaseKey: ReleaseKey | null, p: { communityId: string; gatewayDeviceId: string; epoch: number;
  signingPublicKey: Uint8Array; encryptionPublicKey: Uint8Array; localLinkFingerprint: Uint8Array; bundle: Uint8Array; regionCode: string }) {
  if (!releaseKey) fail(503, 'EMERGENCY_RELEASE_KEY_MISSING', 'Gateways cannot be approved until the release key is installed');
  return (releaseKey as ReleaseKey).sign(gatewayEnrollmentMessage({ ...p, adminKeyBundleDigest: crypto.sha256(p.bundle) }));
}

export async function registerGateway(q: TxQuery, communityId: string, userId: string, body: any, releaseKey: ReleaseKey | null) {
  const policy = await readPolicy(q, communityId, true);
  const epoch = policy.epoch;
  if (epoch < 1 || !policy.signed_admin_key_bundle) fail(409, 'NO_EPOCH', 'Publish the first signed admin key bundle before adding a gateway');
  if (!policy.region_code) fail(409, 'EMERGENCY_PREREQUISITES', 'Choose a region first');
  if (!releaseKey) fail(503, 'EMERGENCY_RELEASE_KEY_MISSING', 'Gateways cannot be approved until the release key is installed');
  const admin = await callerAdminKey(q, communityId, userId);
  const gatewayDeviceId = uuidField(body.gateway_device_id, 'gateway_device_id');
  const signingPublicKey = publicKeyField(body.signing_public_key, 'signing_public_key');
  const encryptionPublicKey = publicKeyField(body.encryption_public_key, 'encryption_public_key');
  const localLinkFingerprint = bytesField(body.local_link_fingerprint, 'local_link_fingerprint', { exact: 32 });
  const challenge = bytesField(body.challenge, 'challenge', { exact: 16 });
  const possession = bytesField(body.possession_signature, 'possession_signature', { exact: 64 });
  const approval = bytesField(body.signed_approval, 'signed_approval', { exact: 64 });
  const envelope = bytesField(body.encrypted_channel_key, 'encrypted_channel_key', { max: MAX_ENVELOPE_BYTES });
  const proof = gatewayPossessionMessage({ communityId, gatewayDeviceId, signingPublicKey, encryptionPublicKey, localLinkFingerprint, challenge });
  if (!crypto.verify(signingPublicKey, proof, possession)) fail(400, 'INVALID_PROOF', 'gateway possession proof does not verify');
  const approvalMessage = gatewayApprovalMessage({ communityId, gatewayDeviceId, epoch, signingPublicKey, encryptionPublicKey, localLinkFingerprint });
  if (!crypto.verify(asBytes(admin.signing_public_key), approvalMessage, approval)) fail(400, 'INVALID_PROOF', 'admin approval does not verify');
  // Setting the same gateway up again (after a key renewal carried it into this epoch, or after it restarted) keeps
  // its approved row and returns a fresh release-key signature (Codex round 3). The admin doing the setup sends the
  // gateway its own approval and envelope, which the gateway checks against that admin's key. A gateway that now
  // shows other keys is a different device to the community and must be revoked first.
  const existing = (await q(`SELECT id, signing_public_key, encryption_public_key, local_link_fingerprint
    FROM communities.emergency_gateways
    WHERE community_id = $1 AND gateway_device_id = $2 AND epoch = $3 AND revoked_at IS NULL FOR UPDATE`,
  [communityId, gatewayDeviceId, epoch])).rows[0];
  let id: string;
  if (existing) {
    const same = equalBytes(asBytes(existing.signing_public_key), signingPublicKey)
      && equalBytes(asBytes(existing.encryption_public_key), encryptionPublicKey)
      && equalBytes(asBytes(existing.local_link_fingerprint), localLinkFingerprint);
    if (!same) fail(409, 'GATEWAY_EXISTS', 'That gateway is already approved for this epoch with other keys; revoke it first');
    id = String(existing.id);
  } else {
    id = randomUUID();
    try {
      await q(`INSERT INTO communities.emergency_gateways (id, community_id, gateway_device_id, epoch, signing_public_key,
          encryption_public_key, local_link_fingerprint, approved_by, approved_by_admin_key_id, signed_approval, encrypted_channel_key)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [id, communityId, gatewayDeviceId, epoch, Buffer.from(signingPublicKey), Buffer.from(encryptionPublicKey),
        Buffer.from(localLinkFingerprint), userId, admin.id, Buffer.from(approval), Buffer.from(envelope)]);
    } catch (error: any) {
      if (error?.code === '23505') fail(409, 'GATEWAY_EXISTS', 'That gateway is already approved for this epoch');
      throw error;
    }
  }
  const storedBundle = asBytes(policy.signed_admin_key_bundle as Buffer);
  const signedEnrollment = await signGatewayEnrollment(releaseKey, { communityId, gatewayDeviceId, epoch, signingPublicKey, encryptionPublicKey,
    localLinkFingerprint, bundle: storedBundle.subarray(64), regionCode: policy.region_code as string });
  const keys = await activeAdminKeys(q, communityId);
  return { id, gateway_device_id: gatewayDeviceId, epoch, region_code: policy.region_code, signed_enrollment: b64(signedEnrollment),
    signed_admin_key_bundle: b64(storedBundle), admin_keys: keys.map((k) => b64(k.signing_public_key)),
    release_public_key: b64((releaseKey as ReleaseKey).publicKey) };
}

/**
 * The current epoch's approved gateways, for the admin who renews the keys (every one needs a new envelope) or sets
 * one up again. Public keys and the link fingerprint only; who approved it is not returned.
 */
export async function activeGateways(q: TxQuery, communityId: string) {
  const policy = await readPolicy(q, communityId);
  const { rows } = await q(`SELECT id, gateway_device_id, epoch, signing_public_key, encryption_public_key, local_link_fingerprint, created_at
    FROM communities.emergency_gateways WHERE community_id = $1 AND epoch = $2 AND revoked_at IS NULL ORDER BY created_at`,
  [communityId, policy.epoch]);
  return rows.map((r: any) => ({
    ...r,
    signing_public_key: b64(r.signing_public_key),
    encryption_public_key: b64(r.encryption_public_key),
    local_link_fingerprint: b64(r.local_link_fingerprint),
  }));
}

export async function revokeGateway(q: TxQuery, communityId: string, gatewayId: string) {
  const id = uuidField(gatewayId, 'gatewayId');
  const result = await q(`UPDATE communities.emergency_gateways SET revoked_at = NOW()
    WHERE id = $1 AND community_id = $2 AND revoked_at IS NULL`, [id, communityId]);
  if (!result.rowCount) fail(404, 'GATEWAY_NOT_FOUND', 'No active gateway with that id');
  await q(`UPDATE communities.emergency_policies SET rotation_required = TRUE, updated_at = NOW() WHERE community_id = $1`, [communityId]);
  return { id, revoked: true };
}

/**
 * Move the community to a new key epoch: a new signed admin key bundle, a fresh envelope for every
 * member who consented to the new epoch and is included, and for every approved gateway. Members left
 * out stay ineligible until approved; a gateway left out blocks the rotation (revoke it first).
 */
export async function rotate(q: TxQuery, communityId: string, userId: string, body: any, releaseKey: ReleaseKey | null = null) {
  const policy = await readPolicy(q, communityId, true);
  const newEpoch = policy.epoch + 1;
  if (body?.epoch !== newEpoch) fail(409, 'WRONG_EPOCH', `The next epoch is ${newEpoch}`);
  if (!policy.region_code) fail(409, 'EMERGENCY_PREREQUISITES', 'Choose a region first');
  const admin = await callerAdminKey(q, communityId, userId);
  const keys = await activeAdminKeys(q, communityId);
  if (!distinctRecoveryAdmins(keys, await liveAdminIds(q, communityId))) {
    fail(409, 'EMERGENCY_PREREQUISITES', 'Two different live admins must each register their own device');
  }
  const bundleSignature = bytesField(body.signed_admin_key_bundle, 'signed_admin_key_bundle', { exact: 64 });
  const bundle = adminKeyBundleMessage({ communityId, epoch: newEpoch, adminKeys: keys.map((k) => asBytes(k.signing_public_key)) });
  if (!crypto.verify(asBytes(admin.signing_public_key), bundle, bundleSignature)) fail(400, 'INVALID_PROOF', 'admin key bundle signature does not verify');

  const oldGateways = (await q(`SELECT id FROM communities.emergency_gateways
    WHERE community_id = $1 AND epoch = $2 AND revoked_at IS NULL`, [communityId, policy.epoch])).rows.map((r: any) => String(r.id));
  const gatewayItems: any[] = Array.isArray(body.gateways) ? body.gateways : [];
  const covered = new Set(gatewayItems.map((g) => uuidField(g?.gateway_id, 'gateway_id')));
  if (oldGateways.some((id: string) => !covered.has(id)) || covered.size !== gatewayItems.length) {
    fail(409, 'GATEWAYS_INCONSISTENT', 'Every approved gateway needs a new envelope, or must be revoked first');
  }

  // The bundle published with the epoch is stored as signature + the exact signed bytes.
  await q(`UPDATE communities.emergency_enrollments SET revoked_at = NOW()
    WHERE community_id = $1 AND epoch <= $2 AND revoked_at IS NULL`, [communityId, policy.epoch]);
  const rotatedPolicy = { ...policy, epoch: newEpoch };
  const enrollments = [];
  for (const item of Array.isArray(body.enrollments) ? body.enrollments : []) {
    enrollments.push(await approveRequest(q, communityId, admin, rotatedPolicy, newEpoch, item));
  }
  // The admin who renews must be in the new epoch too, or no admin could approve anyone until the next renewal.
  const selfIncluded = (await q(`SELECT 1 FROM communities.emergency_enrollments
    WHERE community_id = $1 AND epoch = $2 AND user_id = $3 AND revoked_at IS NULL`, [communityId, newEpoch, userId])).rows.length > 0;
  if (!selfIncluded) fail(409, 'ADMIN_NOT_INCLUDED', 'Include your own consent for the next keys before renewing');
  const gatewayEnrollments: Array<{ gateway_id: string; signed_enrollment: string }> = [];
  for (const item of gatewayItems) {
    const old = (await q(`SELECT gateway_device_id, signing_public_key, encryption_public_key, local_link_fingerprint
      FROM communities.emergency_gateways WHERE id = $1 AND community_id = $2 AND revoked_at IS NULL`, [item.gateway_id, communityId])).rows[0];
    if (!old) fail(404, 'GATEWAY_NOT_FOUND', 'No active gateway with that id');
    const approval = bytesField(item.signed_approval, 'signed_approval', { exact: 64 });
    const envelope = bytesField(item.encrypted_channel_key, 'encrypted_channel_key', { max: MAX_ENVELOPE_BYTES });
    const message = gatewayApprovalMessage({ communityId, gatewayDeviceId: String(old.gateway_device_id), epoch: newEpoch,
      signingPublicKey: asBytes(old.signing_public_key), encryptionPublicKey: asBytes(old.encryption_public_key),
      localLinkFingerprint: asBytes(old.local_link_fingerprint) });
    if (!crypto.verify(asBytes(admin.signing_public_key), message, approval)) fail(400, 'INVALID_PROOF', 'gateway approval does not verify');
    await q(`UPDATE communities.emergency_gateways SET revoked_at = NOW() WHERE id = $1 AND community_id = $2`, [item.gateway_id, communityId]);
    await q(`INSERT INTO communities.emergency_gateways (id, community_id, gateway_device_id, epoch, signing_public_key,
        encryption_public_key, local_link_fingerprint, approved_by, approved_by_admin_key_id, signed_approval, encrypted_channel_key)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [randomUUID(), communityId, old.gateway_device_id, newEpoch, old.signing_public_key, old.encryption_public_key,
      old.local_link_fingerprint, userId, admin.id, Buffer.from(approval), Buffer.from(envelope)]);
    const signed = await signGatewayEnrollment(releaseKey, { communityId, gatewayDeviceId: String(old.gateway_device_id), epoch: newEpoch,
      signingPublicKey: asBytes(old.signing_public_key), encryptionPublicKey: asBytes(old.encryption_public_key),
      localLinkFingerprint: asBytes(old.local_link_fingerprint), bundle, regionCode: policy.region_code as string });
    gatewayEnrollments.push({ gateway_id: String(item.gateway_id), signed_enrollment: b64(signed) as string });
  }
  // Consent given for an epoch that is now past can never be approved; close it so it no longer shows as pending.
  await q(`UPDATE communities.emergency_enrollment_requests SET state = 'superseded'
    WHERE community_id = $1 AND state = 'pending' AND epoch < $2`, [communityId, newEpoch]);
  await q(`INSERT INTO communities.emergency_policies (community_id, updated_by) VALUES ($1, $2) ON CONFLICT (community_id) DO NOTHING`, [communityId, userId]);
  await q(`UPDATE communities.emergency_policies
    SET epoch = $2, signed_admin_key_bundle = $3, rotation_required = FALSE, updated_by = $4, updated_at = NOW()
    WHERE community_id = $1`, [communityId, newEpoch, Buffer.concat([Buffer.from(bundleSignature), Buffer.from(bundle)]), userId]);
  return { epoch: newEpoch, enrolled: enrollments.length, gateways: gatewayItems.length, gateway_enrollments: gatewayEnrollments };
}

/** The member view: policy, effective availability, counts and the caller's own readiness. No other identity. */
export async function memberView(q: TxQuery, communityId: string, userId: string, releaseKey: ReleaseKey | null) {
  const policy = await readPolicy(q, communityId);
  const counts = (await q(`SELECT
      (SELECT count(*)::int FROM communities.emergency_admin_keys WHERE community_id = $1 AND revoked_at IS NULL) AS admin_devices,
      (SELECT count(*)::int FROM communities.emergency_enrollments WHERE community_id = $1 AND epoch = $2 AND revoked_at IS NULL) AS enrolled_members,
      (SELECT count(*)::int FROM communities.emergency_enrollment_requests WHERE community_id = $1 AND state = 'pending') AS pending_requests,
      (SELECT count(*)::int FROM communities.emergency_gateways WHERE community_id = $1 AND epoch = $2 AND revoked_at IS NULL) AS gateways`,
  [communityId, policy.epoch])).rows[0];
  const mine = (await q(`SELECT
      (SELECT credential_expires_at FROM communities.emergency_enrollments
        WHERE community_id = $1 AND user_id = $2 AND epoch = $3 AND revoked_at IS NULL AND credential_expires_at > NOW()) AS credential_expires_at,
      (SELECT max(epoch) FROM communities.emergency_enrollment_requests
        WHERE community_id = $1 AND user_id = $2 AND state = 'pending' AND epoch >= $3) AS pending_epoch,
      EXISTS (SELECT 1 FROM communities.emergency_admin_keys
        WHERE community_id = $1 AND user_id = $2 AND revoked_at IS NULL) AS admin_device`,
  [communityId, userId, policy.epoch])).rows[0];
  const keys = await activeAdminKeys(q, communityId);
  return {
    enabled: policy.enabled,
    rotation_required: policy.rotation_required,
    region_code: policy.region_code,
    location_codes: policy.location_codes,
    epoch: policy.epoch,
    credential_ttl_days: policy.credential_ttl_days,
    release_gate_open: EMERGENCY_LEASE_RELEASE_GATE,
    available: EMERGENCY_LEASE_RELEASE_GATE && Boolean(releaseKey) && policy.enabled && !policy.rotation_required,
    counts,
    me: {
      enrolled: Boolean(mine?.credential_expires_at),
      credential_expires_at: mine?.credential_expires_at ?? null,
      pending_epoch: mine?.pending_epoch ?? null,
      admin_device: Boolean(mine?.admin_device),
    },
    admin_keys: keys.map((k) => b64(k.signing_public_key)),
    signed_admin_key_bundle: b64(policy.signed_admin_key_bundle),
    release_key: releaseKey ? {
      public_key: b64(releaseKey.publicKey),
      key_id: releaseKey.keyId,
      transition: releaseKey.transition ? {
        old_public_key: b64(releaseKey.transition.oldPublicKey),
        new_public_key: b64(releaseKey.transition.newPublicKey),
        signature: b64(releaseKey.transition.signature),
      } : null,
    } : null,
  };
}
