/** Sprint 158 (plan Task 8): what the emergency screens show, from stored evidence only. */
import { readFileSync } from "fs";
import { join } from "path";
import {
  composerOptions,
  messageStage,
  readiness,
  type PolicyView,
} from "@/features/emergency-radio/ui/model";
import { RELEASE_GATES } from "@/features/emergency-radio/gates";

const NOW = 1_800_000_000;
const OPEN = { transmit: true, adminSetup: false };
const iso = (s: number) => new Date(s * 1000).toISOString();
const policy = (
  over: Partial<PolicyView> = {},
  me: Partial<PolicyView["me"]> = {},
): PolicyView => ({
  enabled: true,
  rotation_required: false,
  region_code: "US",
  location_codes: ["North field", "School"],
  epoch: 2,
  me: {
    enrolled: true,
    credential_expires_at: iso(NOW + 5 * 86_400),
    pending_epoch: null,
    admin_device: false,
    ...me,
  },
  ...over,
});
const lease = { expiresAt: NOW + 7200 };
const radio = { kind: "ble" as const, connected: true };

describe("readiness", () => {
  it("everything current and a radio connected: ready to send", () => {
    expect(
      readiness({
        gates: OPEN,
        policy: policy(),
        lease,
        transport: radio,
        now: NOW,
      }),
    ).toMatchObject({
      headline: "Ready to send",
      canConnect: true,
      canSend: true,
    });
  });

  it.each([
    ["the release gate (the shipped app)", { gates: RELEASE_GATES }],
    ["no transmit lease", { lease: null }],
    ["an expired lease", { lease: { expiresAt: NOW } }],
    ["the community switched off", { policy: policy({ enabled: false }) }],
    [
      "keys waiting for rotation",
      { policy: policy({ rotation_required: true }) },
    ],
    [
      "an expired credential",
      { policy: policy({}, { credential_expires_at: iso(NOW - 1) }) },
    ],
    [
      "a pending approval only",
      {
        policy: policy(
          {},
          { enrolled: false, credential_expires_at: null, pending_epoch: 2 },
        ),
      },
    ],
  ])("%s: cannot connect, scan, pair or send", (_n, over) => {
    const r = readiness({
      gates: OPEN,
      policy: policy(),
      lease,
      transport: radio,
      now: NOW,
      ...over,
    });
    expect({ canConnect: r.canConnect, canSend: r.canSend }).toEqual({
      canConnect: false,
      canSend: false,
    });
    expect(r.headline).not.toBe("Ready to send");
  });

  it("a community setting cannot open the app's release gate", () => {
    const r = readiness({
      gates: RELEASE_GATES,
      policy: policy({ enabled: true }),
      lease,
      transport: radio,
      now: NOW,
    });
    expect(r.rows[0]).toEqual({
      label: "Emergency radio in this app",
      value: "Not available yet",
      tone: "off",
    });
    expect(r.canSend).toBe(false);
  });

  it("a disconnected radio shows disconnected and cannot send", () => {
    const r = readiness({
      gates: OPEN,
      policy: policy(),
      lease,
      transport: { kind: "gateway", connected: false },
      now: NOW,
    });
    expect(r.rows.find((x) => x.label === "Connection")).toMatchObject({
      value: "Disconnected",
      tone: "off",
    });
    expect(r.canSend).toBe(false);
  });

  it("shows the region, rotation, credential and lease state and that server sync is not available", () => {
    const r = readiness({
      gates: OPEN,
      policy: policy({ rotation_required: true }),
      lease,
      transport: null,
      now: NOW,
    });
    const byLabel = Object.fromEntries(r.rows.map((x) => [x.label, x.value]));
    expect(byLabel).toMatchObject({
      Region: "US",
      Keys: "An admin needs to renew the community keys",
      "This phone": "Enrolled, 5 days left",
      "Permission to transmit": "2 hours left",
      "Server sync": "Not available for radio messages",
    });
  });
});

describe("composer", () => {
  it("offers exactly the three statuses and hand-picked coarse locations", () => {
    const o = composerOptions(policy());
    expect(o.statuses.map((s) => s.value)).toEqual([
      "safe",
      "need_help",
      "can_help",
    ]);
    expect(o.locations).toEqual([
      { value: 0, label: "No location" },
      { value: 1, label: "North field" },
      { value: 2, label: "School" },
    ]);
  });

  it("the screen has no free-text input and never reads GPS", () => {
    const screen = readFileSync(
      join(__dirname, "../../app/emergency/index.tsx"),
      "utf8",
    );
    expect(screen).not.toMatch(/TextInput/);
    expect(screen).not.toMatch(
      /expo-location|getCurrentPosition|watchPosition/,
    );
  });
});

describe("message stages", () => {
  const base = {
    messageId: "m",
    frame: "",
    createdAt: NOW,
    handedToRadioAt: null,
    transport: null,
    peerReceivedAt: null,
    receivedBy: null,
    attempts: 0,
  };
  it("saved, handed to radio and received are three different things", () => {
    expect(messageStage(base).label).toBe("Saved on this phone, not sent yet");
    expect(
      messageStage({ ...base, handedToRadioAt: NOW, transport: "ble" }).label,
    ).toBe("Handed to the radio, not received yet");
    expect(
      messageStage({ ...base, handedToRadioAt: NOW, transport: "gateway" })
        .label,
    ).toBe("Handed to the gateway, not received yet");
    expect(
      messageStage({
        ...base,
        handedToRadioAt: NOW,
        transport: "ble",
        peerReceivedAt: NOW + 5,
        receivedBy: "d",
      }),
    ).toEqual({ label: "Received by another member's phone", tone: "ok" });
  });

  it("a radio handoff is never worded as delivered or received", () => {
    const { label } = messageStage({
      ...base,
      handedToRadioAt: NOW,
      transport: "ble",
    });
    expect(label).not.toMatch(/delivered|sent successfully/i);
    expect(label).toMatch(/not received/);
  });
});
