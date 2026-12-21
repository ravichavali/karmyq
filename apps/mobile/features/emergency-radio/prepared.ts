/**
 * What a phone keeps so it can start a radio session during an outage (Sprint 158, Codex round 3).
 *
 * Online, while preparing, the phone fetches its own enrollment and a transmit lease, checks both on
 * the phone (admin-signed bundle and credential, this device's key, the pinned release key's signature
 * on the lease) and stores exactly those signed parts, scoped to one community and device. Offline it
 * reads them back and checks them all again, with the release gate and expiry, before any radio work.
 * Nothing stored is trusted because it was stored. The policy snapshot only feeds the readiness screen
 * when the server cannot be reached; the gate, lease and credential decide whether anything is sent.
 *
 * Codex narrow check: the record names the signed-in member who prepared it and is used only for that
 * member; an index lists each member's prepared communities so the screen can offer them after a cold
 * start with no internet; and when the server can be reached, a record that no longer matches the live
 * settings (key epoch, enrollment, switch, region or places) is forgotten rather than used.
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
  v: 2;
  communityId: string;
  /** The community's name, for the offline community list. */
  name: string;
  /** The signed-in member who prepared this phone; nobody else's session may use it. */
  userId: string;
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

// One record per member and community, so two members preparing the same community on one phone keep
// their own (Codex second narrow check).
const keyFor = (userId: string, communityId: string) =>
  `karmyq.emergency.v1.prepared.${encodeURIComponent(String(userId))}.${communityId.toLowerCase()}`;
const INDEX_KEY = "karmyq.emergency.v1.prepared-index";

/** One entry of the offline community list. */
export interface PreparedCommunity {
  communityId: string;
  name: string;
  userId: string;
}

export class PreparedSessionStore {
  constructor(private readonly kv: EmergencyKeyValue) {}

  async save(r: Omit<StoredPrepared, "v">): Promise<void> {
    await this.kv.setItem(
      keyFor(r.userId, r.communityId),
      JSON.stringify({ v: 2, ...r }),
    );
    const rest = (await this.index()).filter(
      (e) => !(e.communityId === r.communityId && e.userId === r.userId),
    );
    await this.writeIndex([
      ...rest,
      { communityId: r.communityId, name: r.name, userId: r.userId },
    ]);
  }

  async load(
    userId: string,
    communityId: string,
  ): Promise<StoredPrepared | null> {
    const text = await this.kv.getItem(keyFor(userId, communityId));
    if (!text) return null;
    try {
      const r = JSON.parse(text) as StoredPrepared;
      return r &&
        r.v === 2 &&
        r.communityId === communityId.toLowerCase() &&
        r.userId === String(userId)
        ? r
        : null;
    } catch {
      return null;
    }
  }

  /** The communities this member prepared on this phone, for a cold start with no internet. */
  async list(userId: string): Promise<PreparedCommunity[]> {
    return (await this.index()).filter((e) => e.userId === String(userId));
  }

  /** Remove a saved preparation, for example when the server says it no longer holds. */
  async forget(userId: string, communityId: string): Promise<void> {
    const id = communityId.toLowerCase();
    const who = String(userId);
    await this.kv.deleteItem(keyFor(who, id));
    const rest = (await this.index()).filter(
      (e) => !(e.communityId === id && e.userId === who),
    );
    await this.writeIndex(rest);
  }

  private async index(): Promise<PreparedCommunity[]> {
    const text = await this.kv.getItem(INDEX_KEY);
    if (!text) return [];
    try {
      const list = JSON.parse(text);
      return Array.isArray(list)
        ? list.filter(
            (e) =>
              e &&
              typeof e.communityId === "string" &&
              typeof e.name === "string" &&
              typeof e.userId === "string",
          )
        : [];
    } catch {
      return [];
    }
  }

  private async writeIndex(list: PreparedCommunity[]): Promise<void> {
    await this.kv.setItem(INDEX_KEY, JSON.stringify(list));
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
  p: { communityId: string; deviceId: string; userId: string },
): Promise<Prepared> {
  if (
    r.communityId !== p.communityId.toLowerCase() ||
    r.deviceId !== p.deviceId.toLowerCase() ||
    r.userId !== String(p.userId)
  )
    throw new Error(
      "The saved preparation is for another community, phone or member",
    );
  const enrollment = await verifyEnrollment(r.enrollment, deps.keys, {
    communityId: p.communityId,
    deviceId: p.deviceId,
    now: deps.now,
  });
  // The settings shown with a session must be those of the session's own key epoch.
  if (r.policy.epoch !== enrollment.epoch)
    throw new Error("The saved settings are for another key epoch");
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
    /**
     * Who was signed in when the member chose to prepare (`at`, from store/auth signedInSnapshot, taken
     * before anything else) and a way to read it again. The requests carry the stored token, so the
     * record is saved only for the member in `at`, and only if the stored identity was not written since
     * (Codex sixth and seventh narrow checks).
     */
    signedIn?: {
      at: { member: string | null; writes: number };
      now: () => Promise<{ member: string | null; writes: number }>;
    };
  },
  p: {
    communityId: string;
    name: string;
    userId: string;
    deviceId: string;
    policy: PolicyView;
  },
): Promise<Prepared> {
  if (deps.signedIn && deps.signedIn.at.member !== String(p.userId))
    throw new Error(
      "This phone is signed in as another member. Prepare again.",
    );
  const leaseReply = await fetchTransmitLease(deps.http, deps.gates, p);
  const enrollment = await fetchOwnEnrollment(deps.http, p.communityId);
  const record = {
    communityId: p.communityId.toLowerCase(),
    name: p.name,
    userId: String(p.userId),
    deviceId: p.deviceId.toLowerCase(),
    enrollment,
    lease: String(leaseReply?.lease ?? ""),
    policy: p.policy,
    savedAt: deps.now,
  };
  const prepared = await check(record, deps, p);
  if (deps.signedIn) {
    const now = await deps.signedIn.now();
    if (
      now.writes !== deps.signedIn.at.writes ||
      now.member !== deps.signedIn.at.member
    )
      throw new Error(
        "Who is signed in on this phone changed while preparing. Prepare again.",
      );
  }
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
  p: { communityId: string; deviceId: string; userId: string },
): Promise<Prepared | null> {
  if (!deps.releaseKey) return null;
  const r = await deps.store.load(p.userId, p.communityId);
  if (!r) return null;
  try {
    return await check(r, { ...deps, releaseKey: deps.releaseKey }, p);
  } catch {
    return null;
  }
}

/**
 * When the server answers, a saved preparation is used only while the live settings agree with it:
 * same key epoch, this phone still enrolled with the same credential, the community switched on with no
 * renewal pending, and the same region and places. Otherwise the screen forgets it, closes any session built from it, and
 * offers to prepare again (Codex narrow check).
 */
export function preparedMatchesLive(
  saved: Prepared,
  live: PolicyView,
): boolean {
  return (
    live.epoch === saved.enrollment.epoch &&
    live.me.enrolled &&
    // The same credential: a re-approval issues a new one, and the saved one is then out of date.
    live.me.credential_expires_at !== null &&
    Math.floor(Date.parse(live.me.credential_expires_at) / 1000) ===
      saved.enrollment.credentialExpiresAt &&
    live.enabled &&
    !live.rotation_required &&
    (live.region_code ?? "") === saved.region &&
    live.location_codes.length === saved.locationCount &&
    live.location_codes.every((c, i) => c === saved.policy.location_codes[i])
  );
}
