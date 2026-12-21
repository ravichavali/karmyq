/** Sprint 158 (plan Task 8): what the emergency screens show, from stored evidence only. */
import { readFileSync } from "fs";
import { join } from "path";
import {
  composerOptions,
  consentOffer,
  errorText,
  messageStage,
  parsePlaces,
  readiness,
  receivedLabel,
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

describe("preparing for an outage (Codex round 3)", () => {
  it("offers to get and save permission online, once the phone is enrolled and has no lease", () => {
    const base = { gates: OPEN, policy: policy(), transport: null, now: NOW };
    expect(readiness({ ...base, lease: null }).canPrepare).toBe(true);
    expect(readiness({ ...base, lease }).canPrepare).toBe(false);
    expect(readiness({ ...base, lease: null, online: false }).canPrepare).toBe(
      false,
    );
    expect(
      readiness({ ...base, lease: null, gates: RELEASE_GATES }).canPrepare,
    ).toBe(false);
    expect(
      readiness({
        ...base,
        lease: null,
        policy: policy({ rotation_required: true }),
      }).canPrepare,
    ).toBe(false);
    expect(
      readiness({
        ...base,
        lease: null,
        policy: policy({}, { enrolled: false }),
      }).canPrepare,
    ).toBe(false);
  });

  it("shows a received status with its place, or none", () => {
    expect(
      receivedLabel({ status: "need_help", location: 2 }, policy()),
    ).toMatch(/School/);
    expect(
      receivedLabel({ status: "safe", location: 0 }, policy()),
    ).not.toMatch(/School|North/);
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

  it("the screen has no free-text message input and never reads GPS", () => {
    const screen = readFileSync(
      join(__dirname, "../../app/emergency/index.tsx"),
      "utf8",
    );
    // The one text box takes the gateway's pairing code (Codex round 3), and that text goes only to
    // parsePairingCode. A status is sent as a status value and a hand-picked place number, nothing else.
    expect(screen.match(/<TextInput/g)).toHaveLength(1);
    expect(screen).toMatch(
      /value=\{pairingText\}\s+onChangeText=\{setPairingText\}/,
    );
    expect(screen.match(/pairingText/g)!.length).toBe(
      (
        screen.match(
          /parsePairingCode\(pairingText\)|pairingText\.trim\(\)|\[pairingText, setPairingText\]|value=\{pairingText\}/g,
        ) ?? []
      ).length,
    );
    expect(screen).toContain("sendStatus(status, location)");
    expect(screen).not.toMatch(
      /expo-location|getCurrentPosition|watchPosition/,
    );
  });
});

describe("message stages", () => {
  const base = {
    messageId: "m",
    communityId: "c",
    epoch: 1,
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

describe("consent offer", () => {
  it("offers the first keys before any exist, and the current keys to a phone that is not enrolled", () => {
    expect(consentOffer(policy({ epoch: 0 }, { enrolled: false }))).toEqual({
      epoch: 1,
      label: "Prepare this phone",
    });
    expect(consentOffer(policy({}, { enrolled: false }))).toEqual({
      epoch: 2,
      label: "Prepare this phone",
    });
  });

  it("offers an enrolled phone the next keys, so the next renewal includes it", () => {
    expect(consentOffer(policy())).toEqual({
      epoch: 3,
      label: "Agree to the next keys",
    });
  });

  it("offers nothing while that consent is waiting, and again once it was closed", () => {
    expect(consentOffer(policy({}, { pending_epoch: 3 }))).toBeNull();
    expect(
      consentOffer(policy({}, { enrolled: false, pending_epoch: 2 })),
    ).toBeNull();
    // Waiting for epoch 2 while the community moved to 3: the server closes it; offer the current keys.
    expect(
      consentOffer(
        policy({ epoch: 3 }, { enrolled: false, pending_epoch: null }),
      ),
    ).toEqual({ epoch: 3, label: "Prepare this phone" });
  });
});

describe("screens", () => {
  const screen = (name: string) =>
    readFileSync(join(__dirname, "../../app/emergency", name), "utf8");

  it("drops the saved session, radio session and both lists when the member picks another community", () => {
    const src = screen("index.tsx");
    const pick = src.slice(
      src.indexOf("const pick ="),
      src.indexOf("const offer ="),
    );
    for (const reset of [
      "transport.close()",
      "setSession(null)",
      "selection.select()",
      "setPrepared(null)",
      "setRadios([])",
      "setSent([])",
      "setReceived([])",
    ]) {
      expect(pick).toContain(reset);
    }
    expect(src).toContain("onPress={() => pick(c.id)}");
  });

  it("checks the lease's signature before keeping it, and uses only its signed expiry (Codex rounds 2 and 3)", () => {
    const src = screen("index.tsx");
    const getLease = src.slice(
      src.indexOf("const getLease ="),
      src.indexOf("const findRadios ="),
    );
    // prepareForOutage checks the lease with leaseFrom (sprint-158-prepared-session tests that).
    expect(getLease).toContain("prepareForOutage(");
    expect(getLease).toContain("pinnedReleaseKey(");
    expect(getLease).not.toContain("expires_at");
    const prepared = readFileSync(
      join(__dirname, "../../features/emergency-radio/prepared.ts"),
      "utf8",
    );
    expect(prepared).toContain("leaseFrom(");
    // The lease reply's expires_at is never read; the live credential expiry is only compared (Codex narrow check).
    expect(prepared).not.toMatch(/(?<!credential_)expires_at/);
  });

  it("starts a session from the saved preparation alone, with no server call (Codex round 3)", () => {
    const src = screen("index.tsx");
    const input = src.slice(
      src.indexOf("const sessionInput ="),
      src.indexOf("const start ="),
    );
    expect(input).not.toMatch(/emergencyHttp|api\.|loadOwnEnrollment|fetch/);
    expect(input).toContain("enrollment: p.enrollment");
    expect(input).toContain("leaseFrame: p.lease.frame");
    const start = src.slice(
      src.indexOf("const start ="),
      src.indexOf("const connect ="),
    );
    expect(start).toContain("adoptSession(");
    expect(src).toContain("resumeSession(s)");
    expect(src).toContain("receivedLabel(m, policy)");
  });

  it("renews the keys for every approved gateway and sets a gateway up from its pasted code (Codex round 3)", () => {
    const src = screen("admin.tsx");
    const renew = src.slice(
      src.indexOf("const renew ="),
      src.indexOf("const setUp ="),
    );
    expect(renew).toContain("gateways:");
    expect(renew).toContain("fetchGateways(emergencyHttp, communityId!)");
    const setUp = src.slice(
      src.indexOf("const setUp ="),
      src.indexOf("const approve ="),
    );
    expect(setUp).toContain("setUpGateway(");
    expect(setUp).toContain("gates: RELEASE_GATES");
    expect(setUp).toContain("pinnedReleaseKey(policy!.release_key)");
    // The form shows only with the phone's admin setup gate open, on the admin device.
    expect(src).toMatch(
      /!RELEASE_GATES\.adminSetup \|\| !policy\.me\.admin_device/,
    );
  });

  it("offers the saved communities after a cold start with no internet, and forgets a preparation the live settings no longer match (Codex narrow checks)", () => {
    const src = screen("index.tsx");
    // The saved list is read from the phone and shown without waiting for the server's list.
    const saved = src.slice(
      src.indexOf("const listCommunities ="),
      src.indexOf("const askServer ="),
    );
    expect(saved).toContain("preparedStore.list(who)");
    expect(saved).not.toContain("api.");
    const server = src.slice(
      src.indexOf("const askServer ="),
      src.indexOf("void listCommunities()"),
    );
    expect(server).toContain("api.getCommunities()");
    expect(src).toMatch(/void listCommunities\(\);\s*void askServer\(\);/);
    const load = src.slice(
      src.indexOf("const load = useCallback("),
      src.indexOf("const refresh = useCallback("),
    );
    expect(load).toContain("userId: who");
    expect(load).toContain("setPolicy(saved.policy)");
    expect(load).toContain("!preparedMatchesLive(saved, live)");
    // Both invalidations stop radio work before the first wait on cleanup (Codex second narrow check).
    const branches = load.split("invalidatePreparation();").slice(1);
    expect(branches).toHaveLength(2);
    for (const b of branches)
      expect(
        b.indexOf("await preparedStore.forget(who, id)"),
      ).toBeGreaterThanOrEqual(0);
    const invalidate = src.slice(
      src.indexOf("const invalidatePreparation ="),
      src.indexOf("/** The saved preparation first"),
    );
    expect(invalidate).toContain("selection.invalidatePreparation()");
    expect(invalidate).toContain("dropSession()");
    const start = src.slice(
      src.indexOf("const start = async"),
      src.indexOf("const connect ="),
    );
    expect(start).toContain("const stillCurrent = selection.snapshot()");
    const login = readFileSync(
      join(__dirname, "../../app/(auth)/login.tsx"),
      "utf8",
    );
    expect(login).toMatch(
      /RELEASE_GATES\.transmit &&[\s\S]*router\.push\("\/emergency"\)/,
    );
    const auth = readFileSync(join(__dirname, "../../store/auth.ts"), "utf8");
    // The remembered member goes with the token, in one commit, on sign-out and on a refused token
    // (behaviour tested in sprint-158-auth-check-offline.test.ts).
    expect(auth.match(/\{ token: null, userId: null \}/g)).toHaveLength(2);
    // The app opens on the sign-in screen at once (nothing waits for the check), and the check is bounded.
    expect(auth).toMatch(/isLoading: false,\s*error: null,/);
    expect(auth).toContain("signal: controller.signal");
  });

  it("shows the server's refusal and lets an admin set the region, places and the switch", () => {
    const src = screen("admin.tsx");
    expect(src).toContain("errorText(e)");
    for (const field of ["region_code", "location_codes", "enabled"]) {
      expect(src).toMatch(new RegExp(`${field}[:,]`));
    }
    expect(src).toContain(
      "emergencyHttp.put(`/communities/${communityId}/emergency`",
    );
  });
});

describe("admin settings input", () => {
  it("reads the server's message, which is where community-service puts a refusal", () => {
    expect(
      errorText({ response: { data: { message: "Choose a region first" } } }),
    ).toBe("Choose a region first");
    expect(errorText(new Error("offline"))).toBe("offline");
  });

  it("accepts the places the server accepts and refuses the rest", () => {
    expect(parsePlaces(" North field, School ,")).toEqual([
      "North field",
      "School",
    ]);
    expect(parsePlaces("")).toEqual([]);
    expect(parsePlaces("School, School")).toBeNull();
    expect(parsePlaces("Café")).toBeNull();
    expect(parsePlaces("x".repeat(25))).toBeNull();
    expect(
      parsePlaces(Array.from({ length: 33 }, (_, i) => `P${i}`).join(",")),
    ).toBeNull();
  });
});

describe("the admin screen never shows a replaced load's answers (Codex sixth narrow check sweep)", () => {
  it("numbers each load and sets nothing from one that a newer load replaced", () => {
    const src = readFileSync(
      join(__dirname, "../../app/emergency/admin.tsx"),
      "utf8",
    );
    const load = src.slice(
      src.indexOf("const load = useCallback"),
      src.indexOf("}, [communityId, screenKey]);"),
    );
    // A load made for an earlier community or member takes no number, so it cannot replace the current
    // one (Codex seventh narrow check), and a numbered load is current only for this screen's pair.
    expect(
      load.indexOf("if (latest.current.key !== screenKey) return;"),
    ).toBeGreaterThan(-1);
    expect(
      load.indexOf("if (latest.current.key !== screenKey) return;"),
    ).toBeLessThan(load.indexOf("const mine = ++loadNumber.current;"));
    expect(load).toMatch(
      /mine === loadNumber\.current && latest\.current\.key === screenKey/,
    );
    // An action reloads only the screen it was for, through the latest load.
    const run = src.slice(
      src.indexOf("const run = async"),
      src.indexOf("const designate"),
    );
    expect(run).toMatch(
      /const startedFor = latest\.current\.key;[\s\S]*await step\(\);\s*[\s\S]{0,200}if \(latest\.current\.key !== startedFor\) return;\s*await latest\.current\.load\(\);/,
    );
    expect(run).not.toMatch(/await load\(\)/);
    expect(src).toMatch(
      /const screenKey = `\$\{communityId \?\? ""\}\|\$\{member \?\? ""\}`;/,
    );
    expect(src).toMatch(/latest\.current = \{ key: screenKey, load \};/);
    // Every setter runs only after a check that this load is still the newest.
    const setters = load.match(/\bset[A-Z]\w*\(/g) ?? [];
    expect(setters.length).toBeGreaterThanOrEqual(6);
    for (const block of load.split(/await /).slice(1)) {
      const firstSetter = block.search(/\bset[A-Z]\w*\(/);
      if (firstSetter < 0) continue;
      expect(block.slice(0, firstSetter)).toMatch(/current\(\)/);
    }
  });
});
