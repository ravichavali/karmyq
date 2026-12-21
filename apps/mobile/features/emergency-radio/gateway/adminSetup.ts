/**
 * Set up a local gateway from the admin's phone (Sprint 158, Codex round 3). The admin pastes the setup
 * code the gateway shows (no camera package is added), gives the gateway's local address, and this:
 * 1. refuses before any network call while the phone's admin setup gate is closed;
 * 2. checks the code's possession proof for this community and that the address is on the local network;
 * 3. reads this phone's own enrollment, unwraps the channel key, signs this admin's approval of the
 *    gateway and wraps the channel key to it, and registers the gateway online; the backend returns its
 *    release-key signature over the gateway (for a gateway already approved for this epoch it keeps the
 *    stored record and signs it again);
 * 4. sends the gateway this admin's approval and envelope with the backend's signature over the pinned
 *    local setup link. The gateway checks the approval against this admin's key.
 * After a key renewal the gateway is set up again the same way with the setup code it shows on restart.
 */
import {
  COMMUNITY_CHANNEL_INDEX,
  communityChannelName,
  type LinkCrypto,
} from "@/shared/src/emergency";
import type { RandomBytes } from "../crypto";
import type { DeviceKeyStore } from "@/modules/karmyq-device-keys";
import type { EmergencyGates } from "../gates";
import { EmergencyRadioUnavailable } from "../ble/transport";
import {
  aliases,
  loadOwnEnrollment,
  registerGateway,
  unwrapChannelKey,
  type EmergencyHttp,
} from "../provisioning/flows";
import { runGatewaySetup } from "./client";
import { checkLocalAddress, parseSetupCode } from "./pairing";
import type { LocalSocketFactory } from "./socket";

export async function setUpGateway(
  deps: {
    gates: EmergencyGates;
    http: EmergencyHttp;
    keys: DeviceKeyStore;
    socketFactory: LocalSocketFactory;
    linkCrypto: LinkCrypto;
    random: RandomBytes;
    /** The release key this phone pinned over HTTPS. */
    releaseKey: Uint8Array;
    now: number;
  },
  p: {
    communityId: string;
    deviceId: string;
    setupText: string;
    address: string;
    port: number;
    locationCount: number;
  },
): Promise<{ gatewayDeviceId: string; epoch: number }> {
  if (!deps.gates.adminSetup)
    throw new EmergencyRadioUnavailable("admin gateway setup");
  const code = parseSetupCode(p.setupText.trim(), p.communityId);
  checkLocalAddress(p.address, p.port);
  const adminAlias = aliases(p.communityId, 0).admin;
  const adminPublicKey = await deps.keys.publicKey(adminAlias);
  if (!adminPublicKey) throw new Error("This phone is not your admin device");
  const own = await loadOwnEnrollment(deps.http, deps.keys, {
    communityId: p.communityId,
    deviceId: p.deviceId,
    now: deps.now,
  });
  const channelKey = await unwrapChannelKey(deps.keys, own);
  let reg: Awaited<ReturnType<typeof registerGateway>>;
  try {
    reg = await registerGateway(deps.http, deps.keys, code, {
      communityId: p.communityId,
      epoch: own.epoch,
      channelKey,
      random: deps.random,
      pinnedReleaseKey: deps.releaseKey,
    });
  } finally {
    channelKey.fill(0);
  }
  await runGatewaySetup({
    gates: deps.gates,
    socketFactory: deps.socketFactory,
    crypto: deps.linkCrypto,
    address: p.address,
    port: p.port,
    code,
    admin: {
      publicKey: adminPublicKey,
      signer: { sign: (m) => deps.keys.sign(adminAlias, m) },
    },
    payload: {
      epoch: own.epoch,
      adminKeys: reg.adminKeys,
      signedAdminKeyBundle: reg.signedAdminKeyBundle,
      signedApproval: reg.signedApproval,
      signedEnrollment: reg.signedEnrollment,
      encryptedChannelKey: reg.encryptedChannelKey,
      releasePublicKey: reg.releasePublicKey,
      region: reg.region,
      channelIndex: COMMUNITY_CHANNEL_INDEX,
      channelName: communityChannelName(own.epoch),
      locationCount: p.locationCount,
    },
  });
  return { gatewayDeviceId: code.gatewayDeviceId, epoch: own.epoch };
}
