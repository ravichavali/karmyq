/**
 * Gateway QR codes (Sprint 158, plan Task 7). Two kinds: the admin setup code (keys, link fingerprint,
 * one-time challenge, possession proof) and the member pairing code (address, gateway, epoch, link
 * fingerprint only: never the challenge or a key). Anything else is refused.
 */
import {
  fromHex,
  gatewayPossessionMessage,
  linkFingerprint,
} from "@/shared/src/emergency";
import { nobleEmergencyCrypto as crypto } from "../crypto";

const HEX = /^[0-9a-f]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function field(o: Record<string, unknown>, k: string, bytes?: number): string {
  const v = o[k];
  if (typeof v !== "string") throw new Error(`QR code is missing ${k}`);
  if (bytes !== undefined && (!HEX.test(v) || v.length !== bytes * 2))
    throw new Error(`QR code ${k} is malformed`);
  return v;
}

function parse(
  text: string,
  kind: string,
  keys: string[],
): Record<string, unknown> {
  let o: unknown;
  try {
    o = JSON.parse(text);
  } catch {
    throw new Error("Not a Karmyq gateway code");
  }
  if (
    !o ||
    typeof o !== "object" ||
    (o as any).kind !== kind ||
    (o as any).v !== "1"
  )
    throw new Error("Not a Karmyq gateway code");
  const extra = Object.keys(o as object).filter((k) => !keys.includes(k));
  if (extra.length) throw new Error("Unexpected fields in the gateway code");
  return o as Record<string, unknown>;
}

export interface GatewaySetupCode {
  communityId: string;
  gatewayDeviceId: string;
  signingPublicKey: Uint8Array;
  encryptionPublicKey: Uint8Array;
  localLinkFingerprint: Uint8Array;
  challenge: Uint8Array;
  possessionSignature: Uint8Array;
}

/** Parse and verify the setup code: the possession proof must verify for the expected community. */
export function parseSetupCode(
  text: string,
  expectedCommunityId: string,
): GatewaySetupCode {
  const o = parse(text, "karmyq-emergency-gateway-setup", [
    "kind",
    "v",
    "community_id",
    "gateway_device_id",
    "signing_public_key",
    "encryption_public_key",
    "local_link_fingerprint",
    "challenge",
    "possession_signature",
  ]);
  const code: GatewaySetupCode = {
    communityId: field(o, "community_id"),
    gatewayDeviceId: field(o, "gateway_device_id"),
    signingPublicKey: fromHex(field(o, "signing_public_key", 33)),
    encryptionPublicKey: fromHex(field(o, "encryption_public_key", 33)),
    localLinkFingerprint: fromHex(field(o, "local_link_fingerprint", 32)),
    challenge: fromHex(field(o, "challenge", 16)),
    possessionSignature: fromHex(field(o, "possession_signature", 64)),
  };
  if (
    !UUID.test(code.gatewayDeviceId) ||
    code.communityId !== expectedCommunityId.toLowerCase()
  )
    throw new Error("This gateway is set up for another community");
  if (
    !crypto.verify(
      code.signingPublicKey,
      gatewayPossessionMessage(code),
      code.possessionSignature,
    )
  )
    throw new Error("The gateway code does not verify");
  return code;
}

export interface GatewayPairing {
  address: string;
  port: number;
  gatewayDeviceId: string;
  epoch: number;
  localLinkFingerprint: Uint8Array;
}

const IPV4_PRIVATE =
  /^(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|169\.254\.\d{1,3}\.\d{1,3})$/;

/** The phone talks to a gateway only at a private-network IPv4 address and an unprivileged port. */
export function checkLocalAddress(address: string, port: number): void {
  if (
    !IPV4_PRIVATE.test(address) ||
    address.split(".").some((n) => Number(n) > 255)
  )
    throw new Error("The gateway must be on your local network");
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw new Error("The gateway port is not valid");
}

export function parsePairingCode(text: string): GatewayPairing {
  const o = parse(text, "karmyq-emergency-gateway-member", [
    "kind",
    "v",
    "address",
    "port",
    "gateway_device_id",
    "epoch",
    "local_link_fingerprint",
  ]);
  const address = field(o, "address");
  const port = Number(field(o, "port"));
  const epoch = Number(field(o, "epoch"));
  checkLocalAddress(address, port);
  if (!Number.isInteger(epoch) || epoch < 1)
    throw new Error("The gateway epoch is not valid");
  const gatewayDeviceId = field(o, "gateway_device_id");
  if (!UUID.test(gatewayDeviceId))
    throw new Error("The gateway id is not valid");
  return {
    address,
    port,
    gatewayDeviceId,
    epoch,
    localLinkFingerprint: fromHex(field(o, "local_link_fingerprint", 32)),
  };
}

export { linkFingerprint };
