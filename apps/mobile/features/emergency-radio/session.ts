/**
 * Put one member session together (Sprint 158, plan Tasks 6, 8, 9): lease, credential, the device's
 * signing key, a peer directory and the chosen transport. Called only when readiness() says the phone
 * may connect; each transport checks the gate and lease again itself. No fallback between transports.
 */
import { randomUUID, getRandomBytes } from "expo-crypto";
import { EmergencyPeerDirectory } from "@/shared/src/emergency";
import type { DeviceKeyStore } from "@/modules/karmyq-device-keys";
import { nobleEmergencyCrypto } from "./crypto";
import { EmergencyExchange } from "./exchange";
import { EmergencyStore } from "./storage";
import { secureStoreEmergencyKeyValue } from "./secure-store-kv";
import { RELEASE_GATES } from "./gates";
import { leaseFrom } from "./lease";
import {
  aliases,
  unwrapChannelKey,
  type VerifiedEnrollment,
} from "./provisioning/flows";
import { BleRadioTransport } from "./ble/transport";
import { createRnBleAdapter } from "./ble/rnBleAdapter";
import { MeshtasticCodec } from "./ble/meshtasticCodec";
import { GatewayRadioTransport } from "./gateway/client";
import { nobleLinkCrypto } from "./gateway/linkCrypto";
import { rnTcpSocketFactory } from "./gateway/socket";
import type { GatewayPairing } from "./gateway/pairing";

export interface SessionInput {
  keys: DeviceKeyStore;
  enrollment: VerifiedEnrollment;
  /** The lease introduction frame from POST transmit-lease/me (base64). */
  leaseFrame: string;
  releaseKey: Uint8Array;
  region: string;
  locationCount: number;
  channelIndex: number;
  channelName: string;
  onResult?: () => void;
}

const now = () => Math.floor(Date.now() / 1000);
const random = (n: number) => getRandomBytes(n);

function build(
  input: SessionInput,
  lease: { frame: Uint8Array; expiresAt: number },
) {
  const e = input.enrollment;
  const signing = aliases(e.communityId, e.epoch).signing;
  const directory = new EmergencyPeerDirectory({
    crypto: nobleEmergencyCrypto,
    communityId: e.communityId,
    epoch: e.epoch,
    selfDeviceId: e.deviceId,
    adminKeys: e.adminKeys,
    releaseKey: input.releaseKey,
    locationCount: input.locationCount,
    now,
  });
  return {
    directory,
    store: new EmergencyStore(secureStoreEmergencyKeyValue, now),
    identity: {
      communityId: e.communityId,
      epoch: e.epoch,
      deviceId: e.deviceId,
      memberIntroduction: e.credential,
      leaseIntroduction: lease.frame,
      leaseExpiresAt: lease.expiresAt,
      signer: { sign: (m: Uint8Array) => input.keys.sign(signing, m) },
    },
  };
}

export async function openDirectSession(input: SessionInput, radioId: string) {
  const lease = leaseFrom(input.leaseFrame, input.enrollment, input.releaseKey);
  const parts = build(input, lease);
  const channelKey = await unwrapChannelKey(input.keys, input.enrollment);
  let exchange: EmergencyExchange | null = null;
  try {
    const transport = await BleRadioTransport.open({
      ctx: { gates: RELEASE_GATES, lease, now },
      adapterFactory: createRnBleAdapter,
      codec: new MeshtasticCodec(),
      radioId,
      community: {
        region: input.region,
        channelIndex: input.channelIndex,
        channelName: input.channelName,
        channelKey,
      },
      onFrame: (f) => {
        void exchange?.receive(f).then(() => input.onResult?.());
      },
    });
    exchange = new EmergencyExchange(
      parts.identity,
      parts.directory,
      parts.store,
      transport,
      RELEASE_GATES,
      now,
      randomUUID,
    );
    return {
      exchange,
      transport,
      store: parts.store,
      scope: {
        communityId: input.enrollment.communityId,
        epoch: input.enrollment.epoch,
      },
    };
  } finally {
    channelKey.fill(0);
  }
}

/**
 * `stillCurrent` is the screen's freshness check for this attempt. The transport runs it again after the
 * gateway's enrollment check and after signing, right before member hello (Sprint 159).
 */
export async function openGatewaySession(
  input: SessionInput,
  pairing: GatewayPairing,
  stillCurrent: () => boolean,
) {
  const lease = leaseFrom(input.leaseFrame, input.enrollment, input.releaseKey);
  const parts = build(input, lease);
  let exchange: EmergencyExchange | null = null;
  const transport = await GatewayRadioTransport.open({
    ctx: { gates: RELEASE_GATES, lease, now },
    socketFactory: rnTcpSocketFactory,
    crypto: nobleLinkCrypto(random),
    pairing,
    identity: parts.identity,
    // Everything the gateway's enrollment is checked against comes from the same prepared snapshot.
    prepared: {
      communityId: input.enrollment.communityId,
      epoch: input.enrollment.epoch,
      adminKeys: input.enrollment.adminKeys,
      releaseKey: input.releaseKey,
      region: input.region,
    },
    stillCurrent,
    onFrame: (f) => {
      void exchange?.receive(f).then(() => input.onResult?.());
    },
    onDisconnect: () => input.onResult?.(),
  });
  exchange = new EmergencyExchange(
    parts.identity,
    parts.directory,
    parts.store,
    transport,
    RELEASE_GATES,
    now,
    randomUUID,
  );
  return {
    exchange,
    transport,
    store: parts.store,
    scope: {
      communityId: input.enrollment.communityId,
      epoch: input.enrollment.epoch,
    },
  };
}
