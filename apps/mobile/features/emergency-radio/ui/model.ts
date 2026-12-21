/**
 * What the emergency radio screens show (Sprint 158, plan Task 8), as plain functions so they are
 * tested without a renderer. The screens only draw what these return.
 *
 * - Sending, scanning, pairing and the Bluetooth or local-network prompts need every one of: the app's
 *   transmit release gate, a current backend-signed lease, the community switched on and not waiting
 *   for rotation, this device's current credential, and a connected radio or gateway. A community
 *   setting cannot open the release gate.
 * - Stages come from stored evidence only. "Handed to radio" is never shown as received; only a
 *   verified receipt from another member is. There is no server sync for these messages.
 * - The composer has exactly three statuses and an optional coarse location picked by hand.
 */
import { EMERGENCY_STATUS, type EmergencyStatus } from "@/shared/src/emergency";
import { canTransmit, type EmergencyGates } from "../gates";
import type { OutboxRecord } from "../storage";

export interface PolicyView {
  enabled: boolean;
  rotation_required: boolean;
  region_code: string | null;
  location_codes: string[];
  epoch: number;
  me: {
    enrolled: boolean;
    credential_expires_at: string | null;
    pending_epoch: number | null;
    admin_device: boolean;
  };
}

export interface ReadinessInput {
  gates: EmergencyGates;
  policy: PolicyView | null;
  lease: { expiresAt: number } | null;
  transport: { kind: "ble" | "gateway"; connected: boolean } | null;
  now: number;
  /** False when the policy shown is the copy saved while preparing (no server reached). */
  online?: boolean;
}

export type Tone = "ok" | "waiting" | "off";
export interface Row {
  label: string;
  value: string;
  tone: Tone;
}

export interface Readiness {
  headline: string;
  rows: Row[];
  /** Bluetooth scan, gateway pairing and their permission prompts. */
  canConnect: boolean;
  canSend: boolean;
  /** Get a transmit lease and save this phone's session for an outage (online only). */
  canPrepare: boolean;
}

const seconds = (iso: string | null) =>
  iso ? Math.floor(Date.parse(iso) / 1000) : null;

function until(at: number, now: number): string {
  const days = Math.floor((at - now) / 86_400);
  if (days >= 1) return `${days} day${days === 1 ? "" : "s"} left`;
  const hours = Math.max(1, Math.floor((at - now) / 3600));
  return `${hours} hour${hours === 1 ? "" : "s"} left`;
}

export function readiness(i: ReadinessInput): Readiness {
  const rows: Row[] = [];
  const p = i.policy;
  rows.push({
    label: "Emergency radio in this app",
    value: i.gates.transmit ? "Available" : "Not available yet",
    tone: i.gates.transmit ? "ok" : "off",
  });
  if (!p)
    return {
      headline: "Not set up for this community",
      rows,
      canConnect: false,
      canSend: false,
      canPrepare: false,
    };
  rows.push({
    label: "Community setting",
    value: p.enabled ? "On" : "Off",
    tone: p.enabled ? "ok" : "off",
  });
  if (p.rotation_required)
    rows.push({
      label: "Keys",
      value: "An admin needs to renew the community keys",
      tone: "waiting",
    });
  rows.push({
    label: "Region",
    value: p.region_code ?? "Not chosen",
    tone: p.region_code ? "ok" : "waiting",
  });
  const credentialAt = seconds(p.me.credential_expires_at);
  const credentialOk =
    p.me.enrolled && credentialAt !== null && credentialAt > i.now;
  rows.push({
    label: "This phone",
    value: credentialOk
      ? `Enrolled, ${until(credentialAt!, i.now)}`
      : p.me.pending_epoch !== null
        ? "Waiting for an admin to approve"
        : p.me.enrolled
          ? "Enrollment expired"
          : "Not enrolled",
    tone: credentialOk ? "ok" : p.me.pending_epoch !== null ? "waiting" : "off",
  });
  const leaseOk = i.lease !== null && i.lease.expiresAt > i.now;
  rows.push({
    label: "Permission to transmit",
    value: leaseOk ? until(i.lease!.expiresAt, i.now) : "None",
    tone: leaseOk ? "ok" : "off",
  });
  const transmit =
    canTransmit(i.gates, i.lease, i.now) &&
    p.enabled &&
    !p.rotation_required &&
    credentialOk;
  const connected = transmit && i.transport?.connected === true;
  rows.push({
    label: "Connection",
    value: !i.transport
      ? "No radio or gateway"
      : i.transport.connected
        ? i.transport.kind === "ble"
          ? "Radio over Bluetooth"
          : "Local gateway"
        : "Disconnected",
    tone: connected ? "ok" : "off",
  });
  rows.push({
    label: "Server sync",
    value: "Not available for radio messages",
    tone: "off",
  });
  const headline = connected
    ? "Ready to send"
    : transmit
      ? "Prepared: connect a radio or gateway"
      : credentialOk || p.me.pending_epoch !== null
        ? "Prepared, not available"
        : "Not available";
  // Getting the lease and saving the session for an outage needs the server, so it is offered online only.
  const canPrepare =
    i.gates.transmit &&
    i.online !== false &&
    p.enabled &&
    !p.rotation_required &&
    credentialOk &&
    !leaseOk;
  return {
    headline,
    rows,
    canConnect: transmit,
    canSend: connected,
    canPrepare,
  };
}

/** One received status as the screen shows it: the status and the place, if one was chosen. */
export function receivedLabel(
  r: { status: string; location: number },
  p: PolicyView,
): string {
  const status = STATUS_LABELS[r.status as EmergencyStatus] ?? "A status";
  const place = r.location > 0 ? p.location_codes[r.location - 1] : undefined;
  return place ? `${status}, ${place}` : status;
}

export const STATUS_LABELS: Record<EmergencyStatus, string> = {
  safe: "I'm safe",
  need_help: "I need help",
  can_help: "I can help",
};

/** Exactly the three statuses, and the community's coarse locations (0 = none), chosen by hand. */
export function composerOptions(p: PolicyView): {
  statuses: { value: EmergencyStatus; label: string }[];
  locations: { value: number; label: string }[];
} {
  const statuses = (Object.keys(EMERGENCY_STATUS) as EmergencyStatus[]).map(
    (value) => ({ value, label: STATUS_LABELS[value] }),
  );
  return {
    statuses,
    locations: [
      { value: 0, label: "No location" },
      ...p.location_codes.map((label, i) => ({ value: i + 1, label })),
    ],
  };
}

/** One sent message's stage, from what the phone actually stored. */
export function messageStage(r: OutboxRecord): { label: string; tone: Tone } {
  if (r.peerReceivedAt)
    return { label: "Received by another member's phone", tone: "ok" };
  if (r.handedToRadioAt)
    return {
      label: `Handed to the ${r.transport === "gateway" ? "gateway" : "radio"}, not received yet`,
      tone: "waiting",
    };
  return { label: "Saved on this phone, not sent yet", tone: "waiting" };
}

/**
 * Which consent this phone should offer. A phone that is not enrolled joins the current keys (or the
 * first keys, epoch 1, before any exist); an enrolled phone agrees to the next keys so the next
 * renewal includes it. Nothing is offered while that consent is already waiting.
 */
export function consentOffer(
  policy: PolicyView,
): { epoch: number; label: string } | null {
  if (!policy.me.enrolled) {
    const epoch = Math.max(1, policy.epoch);
    return policy.me.pending_epoch === epoch
      ? null
      : { epoch, label: "Prepare this phone" };
  }
  const epoch = policy.epoch + 1;
  return policy.me.pending_epoch === epoch
    ? null
    : { epoch, label: "Agree to the next keys" };
}

/** Mirrors the server's check (validatePolicyInput); the server still decides. */
export function parsePlaces(text: string): string[] | null {
  const list = text
    .split(",")
    .map((v) => v.trim())
    .filter((v) => v.length > 0);
  if (list.length > 32) return null;
  if (!list.every((v) => /^[A-Za-z0-9 _-]{1,24}$/.test(v))) return null;
  if (new Set(list).size !== list.length) return null;
  return list;
}

/** The server's own words for a refusal, or the error's message. */

export const errorText = (e: any): string =>
  e?.response?.data?.message ?? e?.message ?? "Try again later.";
