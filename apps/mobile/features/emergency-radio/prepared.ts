/**
 * What a phone keeps so it can start a radio session during an outage (Sprint 158, Codex round 3).
 *
 * Online, while preparing, the phone fetches its own enrollment and a transmit lease, checks both on
 * the phone (admin-signed bundle and credential, this device's key, the pinned release key's signature
 * on the lease) and stores exactly those signed parts, scoped to one community and device. Offline it
 * reads them back and checks them all again, with the release gate and expiry, before any radio work.
 * Nothing stored is trusted because it was stored. The policy snapshot only feeds the readiness screen
 * when the server cannot be reached; the gate, lease and credential decide whether anything is sent.
 */
import type { DeviceKeyStore } from "@/modules/karmyq-device-keys";
import type { EmergencyGates } from "./gates";
import { canTransmit } from "./gates";
import { leaseFrom } from "./lease";
import {
  fetchOwnEnrollment,
  fetchTransmitLease,
  verifyEnrollment,
  type EmergencyHttp,
  type OwnEnrollmentRecord,
  type VerifiedEnrollment,
} from "./provisioning/flows";
import type { EmergencyKeyValue } from "./storage";
import type { PolicyView } from "./ui/model";

interface StoredPrepared {
  v: 1;
  communityId: string;
  deviceId: string;
  enrollment: OwnEnrollmentRecord;
  lease: string;
  policy: PolicyView;
  savedAt: number;
}

export interface Prepared {
  enrollment: VerifiedEnrollment;
  lease: { frame: string; expiresAt: number };
  releaseKey: Uint8Array;
  region: string;
  locationCount: number;
  policy: PolicyView;
  savedAt: number;
}

const keyFor = (communityId: string) =>
  `karmyq.emergency.v1.prepared.${communityId.toLowerCase()}`;

export class PreparedSessionStore {
  constructor(private readonly kv: EmergencyKeyValue) {}

  async save(r: Omit<StoredPrepared, "v">): Promise<void> {
    await this.kv.setItem(
      keyFor(r.communityId),
      JSON.stringify({ v: 1, ...r }),
    );
  }

  async load(communityId: string): Promise<StoredPrepared | null> {
    const text = await this.kv.getItem(keyFor(communityId));
    if (!text) return null;
    try {
      const r = JSON.parse(text) as StoredPrepared;
      return r && r.v === 1 && r.communityId === communityId.toLowerCase()
        ? r
        : null;
    } catch {
      return null;
    }
  }
}

/** Check a stored or fresh record: enrollment signatures and expiry, lease signature, gate and expiry. */
async function check(
  r: Omit<StoredPrepared, "v">,
  deps: {
    keys: DeviceKeyStore;
    gates: EmergencyGates;
    releaseKey: Uint8Array;
    now: number;
  },
  p: { communityId: string; deviceId: string },
): Promise<Prepared> {
  if (
    r.communityId !== p.communityId.toLowerCase() ||
    r.deviceId !== p.deviceId.toLowerCase()
  )
    throw new Error("The saved preparation is for another community or phone");
  const enrollment = await verifyEnrollment(r.enrollment, deps.keys, {
    communityId: p.communityId,
    deviceId: p.deviceId,
    now: deps.now,
  });
  const lease = leaseFrom(r.lease, enrollment, deps.releaseKey);
  if (!canTransmit(deps.gates, lease, deps.now))
    throw new Error("Emergency radio mode is not available");
  return {
    enrollment,
    lease: { frame: r.lease, expiresAt: lease.expiresAt },
    releaseKey: deps.releaseKey,
    region: r.policy.region_code ?? "",
    locationCount: r.policy.location_codes.length,
    policy: r.policy,
    savedAt: r.savedAt,
  };
}

/**
 * Online: fetch this phone's enrollment and a transmit lease, check both on the phone, then store the
 * signed parts so a session can start with no internet. Fails before storing if anything does not check.
 */
export async function prepareForOutage(
  deps: {
    http: EmergencyHttp;
    keys: DeviceKeyStore;
    store: PreparedSessionStore;
    gates: EmergencyGates;
    releaseKey: Uint8Array;
    now: number;
  },
  p: { communityId: string; deviceId: string; policy: PolicyView },
): Promise<Prepared> {
  const leaseReply = await fetchTransmitLease(deps.http, deps.gates, p);
  const enrollment = await fetchOwnEnrollment(deps.http, p.communityId);
  const record = {
    communityId: p.communityId.toLowerCase(),
    deviceId: p.deviceId.toLowerCase(),
    enrollment,
    lease: String(leaseReply?.lease ?? ""),
    policy: p.policy,
    savedAt: deps.now,
  };
  const prepared = await check(record, deps, p);
  await deps.store.save(record);
  return prepared;
}

/** Offline or online: read back what was prepared and check all of it again. Null when nothing usable. */
export async function loadPrepared(
  deps: {
    keys: DeviceKeyStore;
    store: PreparedSessionStore;
    gates: EmergencyGates;
    releaseKey: Uint8Array | null;
    now: number;
  },
  p: { communityId: string; deviceId: string },
): Promise<Prepared | null> {
  if (!deps.releaseKey) return null;
  const r = await deps.store.load(p.communityId);
  if (!r) return null;
  try {
    return await check(r, { ...deps, releaseKey: deps.releaseKey }, p);
  } catch {
    return null;
  }
}
