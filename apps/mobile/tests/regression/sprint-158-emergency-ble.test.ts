/**
 * Sprint 158 (plan Task 6): direct Bluetooth transport to one selected Meshtastic radio, on a fake
 * adapter and a fake codec. Live Bluetooth and radio readback need phones and radios (not run here).
 */
import { MAX_RADIO_PAYLOAD } from "@/shared/src/emergency";
import type { BleAdapter } from "@/features/emergency-radio/ble/adapter";
import {
  FROMNUM,
  MESHTASTIC_SERVICE,
  PRIVATE_APP_PORT,
  type FromRadioEvent,
  type MeshtasticCodec,
} from "@/features/emergency-radio/ble/meshtastic";
import {
  BleRadioTransport,
  EmergencyRadioUnavailable,
  discoverRadios,
  type CommunityRadio,
} from "@/features/emergency-radio/ble/transport";
import { RELEASE_GATES } from "@/features/emergency-radio/gates";

const NOW = 1_800_000_000;
const OPEN = { transmit: true, adminSetup: false };
const lease = { expiresAt: NOW + 3600 };
const KEY = Uint8Array.from({ length: 32 }, (_, i) => i + 1);
const COMMUNITY: CommunityRadio = {
  region: "US",
  channelIndex: 1,
  channelName: "karmyq-e3",
  channelKey: KEY,
};

const enc = (o: unknown) =>
  new TextEncoder().encode(
    JSON.stringify(o, (_k, v) =>
      v instanceof Uint8Array ? { b: Array.from(v) } : v,
    ),
  );
const dec = (b: Uint8Array) =>
  JSON.parse(new TextDecoder().decode(b), (_k, v) =>
    v && Array.isArray(v.b) ? Uint8Array.from(v.b) : v,
  );

const codec: MeshtasticCodec = {
  wantConfig: (id) => enc({ t: "want", id }),
  privatePacket: (channel, payload, id) =>
    enc({ t: "packet", channel, payload, id }),
  setRegion: (node, region) => enc({ t: "region", node, region }),
  setChannel: (node, channel) => enc({ t: "channel", node, ...channel }),
  decode: (bytes) => dec(bytes) as FromRadioEvent,
};

/** A Meshtastic radio behind a fake Bluetooth adapter. */
function fakeRadio(state: {
  region: string;
  channelName: string;
  psk: Uint8Array;
  acceptsAdmin?: boolean;
  meshtastic?: boolean;
  grant?: boolean;
}) {
  const calls: string[] = [];
  const out: Uint8Array[] = [];
  const sent: { channel: number; payload: Uint8Array }[] = [];
  let notifyHandler: (() => void) | null = null;
  let disconnectHandler: (() => void) | null = null;
  const adapter: BleAdapter = {
    requestPermissions: async () => {
      calls.push("permissions");
      return state.grant ?? true;
    },
    start: async () => {
      calls.push("start");
    },
    scan: async () => {
      calls.push("scan");
      return [{ id: "radio-1", name: "Meshtastic_abcd", rssi: -60 }];
    },
    connect: async () => {
      calls.push("connect");
    },
    disconnect: async () => {
      calls.push("disconnect");
    },
    hasService: async (_id, svc) =>
      svc === MESHTASTIC_SERVICE && (state.meshtastic ?? true),
    async write(_id, _svc, _chr, data) {
      const m = dec(data);
      calls.push(`write:${m.t}`);
      if (m.t === "want") {
        out.push(
          enc({ kind: "my_info", nodeNum: 42 }),
          enc({ kind: "lora", region: state.region }),
          enc({
            kind: "channel",
            index: 0,
            enabled: true,
            name: "LongFast",
            psk: Uint8Array.of(1),
          }),
          enc({
            kind: "channel",
            index: 1,
            enabled: true,
            name: state.channelName,
            psk: state.psk,
          }),
          enc({ kind: "config_complete", id: m.id }),
        );
      } else if (m.t === "region" && state.acceptsAdmin)
        state.region = m.region;
      else if (m.t === "channel" && state.acceptsAdmin) {
        state.channelName = m.name;
        state.psk = m.psk;
      } else if (m.t === "packet")
        sent.push({ channel: m.channel, payload: m.payload });
    },
    read: async () => out.shift() ?? new Uint8Array(0),
    notify: async (_id, _svc, chr, on) => {
      if (chr === FROMNUM) notifyHandler = on;
      return () => {
        notifyHandler = null;
      };
    },
    onDisconnect: (_id, h) => {
      disconnectHandler = h;
      return () => {
        disconnectHandler = null;
      };
    },
  };
  return {
    adapter,
    calls,
    sent,
    out,
    hear(e: FromRadioEvent) {
      out.push(enc(e));
      notifyHandler?.();
    },
    drop() {
      disconnectHandler?.();
    },
  };
}

const good = () => ({ region: "US", channelName: "karmyq-e3", psk: KEY });
const ctx = (
  over: Partial<{
    gates: typeof OPEN;
    lease: { expiresAt: number } | null;
  }> = {},
) => ({ gates: OPEN, lease, now: () => NOW, ...over });
const open = (
  r: ReturnType<typeof fakeRadio>,
  c = ctx(),
  onFrame: (f: Uint8Array) => void = () => undefined,
) =>
  BleRadioTransport.open({
    ctx: c,
    adapterFactory: () => r.adapter,
    codec,
    radioId: "radio-1",
    community: COMMUNITY,
    onFrame,
  });
const flush = () => new Promise((resolve) => setImmediate(resolve));

describe("Bluetooth stays untouched while gated", () => {
  it.each([
    ["release gate false", ctx({ gates: RELEASE_GATES })],
    ["no transmit lease", ctx({ lease: null })],
    ["expired transmit lease", ctx({ lease: { expiresAt: NOW } })],
  ])(
    "%s: the adapter is never constructed, so the iOS manager is never created",
    async (_name, c) => {
      const factory = jest.fn(() => fakeRadio(good()).adapter);
      await expect(discoverRadios(c, factory)).rejects.toBeInstanceOf(
        EmergencyRadioUnavailable,
      );
      await expect(
        BleRadioTransport.open({
          ctx: c,
          adapterFactory: factory,
          codec,
          radioId: "radio-1",
          community: COMMUNITY,
          onFrame: () => undefined,
        }),
      ).rejects.toBeInstanceOf(EmergencyRadioUnavailable);
      expect(factory).not.toHaveBeenCalled();
    },
  );

  it("a declined permission stops before the manager starts", async () => {
    const r = fakeRadio({ ...good(), grant: false });
    await expect(discoverRadios(ctx(), () => r.adapter)).rejects.toThrow(
      /permission declined/,
    );
    await expect(open(r)).rejects.toThrow(/permission declined/);
    expect(r.calls).toEqual(["permissions", "permissions"]);
  });

  it("with the gate open and a current lease, discovery lists Meshtastic radios for the person to pick", async () => {
    const r = fakeRadio(good());
    await expect(discoverRadios(ctx(), () => r.adapter)).resolves.toEqual([
      { id: "radio-1", name: "Meshtastic_abcd", rssi: -60 },
    ]);
    expect(r.calls).toEqual(["permissions", "start", "scan"]);
  });
});

describe("radio configuration before any send", () => {
  it("a correctly configured radio connects and sends a frame on the community channel", async () => {
    const r = fakeRadio(good());
    const t = await open(r);
    await t.send(new Uint8Array(125).fill(7));
    expect(r.sent).toEqual([
      { channel: 1, payload: new Uint8Array(125).fill(7) },
    ]);
    expect(r.calls).not.toContain("write:region");
  });

  it("a radio on the default channel is configured from the member's key, read back, then used", async () => {
    const r = fakeRadio({
      region: "UNSET",
      channelName: "LongFast",
      psk: Uint8Array.of(1),
      acceptsAdmin: true,
    });
    const t = await open(r);
    expect(r.calls.filter((c) => c.startsWith("write:"))).toEqual([
      "write:want",
      "write:region",
      "write:channel",
      "write:want",
    ]);
    await t.send(new Uint8Array(10));
    expect(r.sent).toHaveLength(1);
  });

  it.each([
    ["wrong region", { region: "EU_868" }],
    ["default channel name", { channelName: "LongFast" }],
    ["public one-byte key", { psk: Uint8Array.of(1) }],
    ["another epoch's key", { psk: new Uint8Array(32).fill(9) }],
  ])(
    "%s that the radio will not change: refused, disconnected, nothing sent",
    async (_name, change) => {
      const r = fakeRadio({ ...good(), ...change, acceptsAdmin: false });
      await expect(open(r)).rejects.toThrow(/radio configuration/);
      expect(r.calls).toContain("disconnect");
      expect(r.sent).toHaveLength(0);
    },
  );

  it("a device without the Meshtastic service is refused", async () => {
    const r = fakeRadio({ ...good(), meshtastic: false });
    await expect(open(r)).rejects.toThrow(/not a Meshtastic radio/);
  });

  it("the channel key never appears in an error message", async () => {
    const r = fakeRadio({
      ...good(),
      psk: new Uint8Array(32).fill(9),
      acceptsAdmin: false,
    });
    const err = await open(r).catch((e: Error) => e);
    expect(String(err)).not.toMatch(new RegExp(Array.from(KEY).join(",")));
  });
});

describe("sending and receiving", () => {
  it("refuses an oversized or empty frame before it reaches the radio", async () => {
    const r = fakeRadio(good());
    const t = await open(r);
    await expect(t.send(new Uint8Array(MAX_RADIO_PAYLOAD + 1))).rejects.toThrow(
      /frame size/,
    );
    await expect(t.send(new Uint8Array(0))).rejects.toThrow(/frame size/);
    expect(r.sent).toHaveLength(0);
  });

  it("send resolves with nothing: a radio write is handed-to-radio, never a receipt", async () => {
    const r = fakeRadio(good());
    const t = await open(r);
    await expect(t.send(new Uint8Array(20))).resolves.toBeUndefined();
  });

  it("stops sending when the lease expires mid-session", async () => {
    const r = fakeRadio(good());
    let now = NOW;
    const t = await open(r, { gates: OPEN, lease, now: () => now });
    now = lease.expiresAt;
    await expect(t.send(new Uint8Array(20))).rejects.toBeInstanceOf(
      EmergencyRadioUnavailable,
    );
    expect(r.sent).toHaveLength(0);
  });

  it("a disconnect blocks sends until reconnect checks the configuration again", async () => {
    const r = fakeRadio(good());
    const t = await open(r);
    r.drop();
    await expect(t.send(new Uint8Array(20))).rejects.toThrow(/not connected/);
    await t.reconnect();
    expect(r.calls.filter((c) => c === "write:want")).toHaveLength(2);
    await t.send(new Uint8Array(20));
    expect(r.sent).toHaveLength(1);
  });

  it("a session closed while it reconnects stays closed and keeps no link to the radio (Codex narrow check)", async () => {
    const r = fakeRadio(good());
    const t = await open(r);
    r.drop();
    // Close while the reconnect waits for the radio's configuration.
    const realRead = r.adapter.read;
    let closedDuringRead = false;
    r.adapter.read = async (...a) => {
      if (!closedDuringRead) {
        closedDuringRead = true;
        await t.close();
      }
      return realRead(...a);
    };
    await expect(t.reconnect()).rejects.toThrow(/closed/);
    expect(t.isConnected).toBe(false);
    expect(r.calls[r.calls.length - 1]).toBe("disconnect");
    await expect(t.reconnect()).rejects.toThrow(/closed/);
    await expect(t.send(new Uint8Array(20))).rejects.toThrow(/not connected/);
  });

  it.each([["region"], ["channel"]])(
    "a close while the %s write is out stops before the next radio operation (Codex second narrow check)",
    async (kind) => {
      const state = { ...good(), acceptsAdmin: true };
      const r = fakeRadio(state);
      const t = await open(r);
      r.drop();
      // The radio comes back on another region and channel, so the reconnect writes the region, then the channel.
      state.region = "EU_868";
      state.channelName = "LongFast";
      state.psk = Uint8Array.of(1);
      const realWrite = r.adapter.write;
      let closed = false;
      r.adapter.write = async (id, svc, chr, data) => {
        await realWrite.call(r.adapter, id, svc, chr, data);
        if (!closed && r.calls[r.calls.length - 1] === `write:${kind}`) {
          closed = true;
          await t.close();
        }
      };
      const before = r.calls.length;
      await expect(t.reconnect()).rejects.toThrow(/closed/);
      const after = r.calls.slice(before);
      const at = after.indexOf(`write:${kind}`);
      expect(at).toBeGreaterThanOrEqual(0);
      // Nothing more was written to the radio after the close.
      expect(after.slice(at + 1).filter((c) => c.startsWith("write:"))).toEqual(
        [],
      );
      expect(t.isConnected).toBe(false);
    },
  );

  it("nothing reaches the radio after a close, whenever the close lands between configuration steps (Codex third narrow check)", async () => {
    // Close a given number of microtask turns after a configuration write returns, so some closes land
    // between the transport's own close check and its next radio operation.
    for (let depth = 0; depth <= 12; depth++) {
      const state = { ...good(), acceptsAdmin: true };
      const r = fakeRadio(state);
      const t = await open(r);
      r.drop();
      state.region = "EU_868";
      state.channelName = "LongFast";
      state.psk = Uint8Array.of(1);
      const realWrite = r.adapter.write;
      let closedAt = -1;
      const writesAfterClose: string[] = [];
      r.adapter.write = async (id, svc, chr, data) => {
        if (closedAt >= 0) writesAfterClose.push("write");
        await realWrite.call(r.adapter, id, svc, chr, data);
        if (closedAt < 0 && r.calls[r.calls.length - 1] === "write:region") {
          let p: Promise<unknown> = Promise.resolve();
          for (let i = 0; i < depth; i++) p = p.then(() => undefined);
          void p.then(() => {
            closedAt = r.calls.length;
            void t.close();
          });
        }
      };
      await t.reconnect().catch(() => undefined);
      expect(closedAt).toBeGreaterThanOrEqual(0);
      expect(writesAfterClose).toEqual([]);
      expect(t.isConnected).toBe(false);
    }
  });

  it("passes on private-app frames from the community channel only", async () => {
    const r = fakeRadio(good());
    const got: Uint8Array[] = [];
    await open(r, ctx(), (f) => got.push(f));
    r.hear({
      kind: "packet",
      port: PRIVATE_APP_PORT,
      channel: 1,
      payload: new Uint8Array(125).fill(3),
    });
    r.hear({ kind: "packet", port: 1, channel: 1, payload: new Uint8Array(5) });
    r.hear({
      kind: "packet",
      port: PRIVATE_APP_PORT,
      channel: 0,
      payload: new Uint8Array(5),
    });
    r.hear({
      kind: "packet",
      port: PRIVATE_APP_PORT,
      channel: 1,
      payload: new Uint8Array(MAX_RADIO_PAYLOAD + 1),
    });
    await flush();
    expect(got).toEqual([new Uint8Array(125).fill(3)]);
  });
});

describe("release permission declarations", () => {
  // Declared now so store disclosures are reviewed; nothing requests them while gated (tests above).
  const expo = require("../../app.json").expo;
  it("declares Bluetooth through the approved plugin, not required, never for location", () => {
    const plugin = expo.plugins.find(
      (p: unknown) => Array.isArray(p) && p[0] === "react-native-ble-manager",
    );
    expect(plugin?.[1]).toMatchObject({
      isBleRequired: false,
      neverForLocation: true,
    });
    expect(plugin?.[1].bluetoothAlwaysPermission).toMatch(
      /emergency radio mode/,
    );
  });
  it("explains local network use on iOS for the paired gateway", () => {
    expect(expo.ios.infoPlist.NSLocalNetworkUsageDescription).toMatch(
      /emergency radio mode/,
    );
  });
  it("adds no broad Android cleartext traffic", () => {
    expect(JSON.stringify(expo)).not.toMatch(/usesCleartextTraffic/);
  });
});

describe("Meshtastic BLE identifiers", () => {
  // Published client API, read 2026-12-20: https://meshtastic.org/docs/development/device/client-api/
  it("match the documented service and characteristic UUIDs", () => {
    const m = require("@/features/emergency-radio/ble/meshtastic");
    expect({
      service: m.MESHTASTIC_SERVICE,
      toRadio: m.TORADIO,
      fromRadio: m.FROMRADIO,
      fromNum: m.FROMNUM,
    }).toEqual({
      service: "6ba1b218-15a8-461f-9fa8-5dcae273eafd",
      toRadio: "f75c76d2-129e-4dad-a1dd-7866124401e7",
      fromRadio: "2c55e69e-4993-11ed-b878-0242ac120002",
      fromNum: "ed9da18c-a800-4f66-a670-aa7547e34453",
    });
  });
});
