/**
 * Put one member session together (Sprint 158, plan Tasks 6, 8, 9): lease, credential, the device's
 * signing key, a peer directory and the chosen transport. Called only when readiness() says the phone
 * may connect; each transport checks the gate and lease again itself. No fallback between transports.
 */
import { randomUUID, getRandomBytes } from "expo-crypto";
import {
  EmergencyPeerDirectory,
  decodeFrame,
  FRAME_TYPE,
} from "@/shared/src/emergency";
import type { DeviceKeyStore } from "@/modules/karmyq-device-keys";
import { nobleEmergencyCrypto } from "./crypto";
import { EmergencyExchange } from "./exchange";
import { EmergencyStore } from "./storage";
import { secureStoreEmergencyKeyValue } from "./secure-store-kv";
import { RELEASE_GATES } from "./gates";
import {
  aliases,
  unb64,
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

function leaseFrom(input: SessionInput): {
  frame: Uint8Array;
  expiresAt: number;
} {
  const frame = unb64(input.leaseFrame);
  const d = decodeFrame(frame);
  if (
    !d.ok ||
    d.frame.type !== FRAME_TYPE.leaseIntroduction ||
    d.frame.deviceId !== input.enrollment.deviceId.toLowerCase()
  )
    throw new Error("The transmit lease is not for this phone");
  return { frame, expiresAt: d.frame.expiresAt };
}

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
  const lease = leaseFrom(input);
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
    return { exchange, transport, store: parts.store };
  } finally {
    channelKey.fill(0);
  }
}

export async function openGatewaySession(
  input: SessionInput,
  pairing: GatewayPairing,
) {
  const lease = leaseFrom(input);
  const parts = build(input, lease);
  let exchange: EmergencyExchange | null = null;
  const transport = await GatewayRadioTransport.open({
    ctx: { gates: RELEASE_GATES, lease, now },
    socketFactory: rnTcpSocketFactory,
    crypto: nobleLinkCrypto(random),
    pairing,
    identity: parts.identity,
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
  return { exchange, transport, store: parts.store };
}
