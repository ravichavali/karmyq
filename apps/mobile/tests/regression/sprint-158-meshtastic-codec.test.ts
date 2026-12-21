/**
 * Sprint 158 (plan Tasks 6 and 7): the Meshtastic codec on the official schemas. Radio hardware is not
 * run; these check the bytes against the same schemas a radio decodes.
 */
import { readFileSync } from "fs";
import { join } from "path";
import { create, fromBinary, toBinary } from "@bufbuild/protobuf";
import { Admin, Channel, Config, Mesh, Portnums } from "@meshtastic/protobufs";
import { MAX_RADIO_PAYLOAD } from "@/shared/src/emergency";
import { MeshtasticCodec } from "@/features/emergency-radio/ble/meshtasticCodec";

const fromRadio = (variant: Mesh.FromRadio["payloadVariant"]) =>
  toBinary(
    Mesh.FromRadioSchema,
    create(Mesh.FromRadioSchema, { payloadVariant: variant }),
  );
const toRadio = (bytes: Uint8Array) => fromBinary(Mesh.ToRadioSchema, bytes);

describe("Meshtastic codec", () => {
  it("a full-size frame is a broadcast on the community channel, private-app port, within one write", () => {
    const payload = new Uint8Array(MAX_RADIO_PAYLOAD).fill(7);
    const bytes = new MeshtasticCodec().privatePacket(2, payload, 99);
    expect(bytes.length).toBeLessThanOrEqual(512);
    const m = toRadio(bytes);
    expect(m.payloadVariant.case).toBe("packet");
    const p = m.payloadVariant.value as Mesh.MeshPacket;
    expect({ to: p.to, channel: p.channel, id: p.id }).toEqual({
      to: 0xffffffff,
      channel: 2,
      id: 99,
    });
    expect(p.payloadVariant.case).toBe("decoded");
    const d = p.payloadVariant.value as Mesh.Data;
    expect(d.portnum).toBe(Portnums.PortNum.PRIVATE_APP);
    expect(d.payload).toEqual(payload);
  });

  it("asks for the configuration with the given id", () => {
    expect(toRadio(new MeshtasticCodec().wantConfig(5)).payloadVariant).toEqual(
      { case: "wantConfigId", value: 5 },
    );
  });

  it("decodes node number, region, channels, config end and private packets", () => {
    const c = new MeshtasticCodec();
    expect(
      c.decode(
        fromRadio({
          case: "myInfo",
          value: create(Mesh.MyNodeInfoSchema, { myNodeNum: 1234 }),
        }),
      ),
    ).toEqual({ kind: "my_info", nodeNum: 1234 });
    const lora = create(Config.Config_LoRaConfigSchema, {
      region: Config.Config_LoRaConfig_RegionCode.EU_868,
      hopLimit: 3,
      usePreset: true,
      txEnabled: true,
    });
    expect(
      c.decode(
        fromRadio({
          case: "config",
          value: create(Config.ConfigSchema, {
            payloadVariant: { case: "lora", value: lora },
          }),
        }),
      ),
    ).toEqual({ kind: "lora", region: "EU_868" });
    const psk = new Uint8Array(32).fill(4);
    const ch = create(Channel.ChannelSchema, {
      index: 1,
      role: Channel.Channel_Role.SECONDARY,
      settings: create(Channel.ChannelSettingsSchema, {
        name: "karmyq-e1",
        psk,
      }),
    });
    expect(c.decode(fromRadio({ case: "channel", value: ch }))).toEqual({
      kind: "channel",
      index: 1,
      enabled: true,
      name: "karmyq-e1",
      psk,
    });
    const off = create(Channel.ChannelSchema, {
      index: 2,
      role: Channel.Channel_Role.DISABLED,
    });
    expect(c.decode(fromRadio({ case: "channel", value: off }))).toMatchObject({
      enabled: false,
    });
    expect(c.decode(fromRadio({ case: "configCompleteId", value: 5 }))).toEqual(
      { kind: "config_complete", id: 5 },
    );
    const data = create(Mesh.DataSchema, {
      portnum: Portnums.PortNum.PRIVATE_APP,
      payload: Uint8Array.of(1, 2),
    });
    const pkt = create(Mesh.MeshPacketSchema, {
      channel: 1,
      payloadVariant: { case: "decoded", value: data },
    });
    expect(c.decode(fromRadio({ case: "packet", value: pkt }))).toEqual({
      kind: "packet",
      port: 256,
      channel: 1,
      payload: Uint8Array.of(1, 2),
    });
    expect(c.decode(Uint8Array.of(0xff, 0xff, 0xff))).toEqual({
      kind: "other",
    });
  });

  it("changing the region keeps the rest of the radio's LoRa config, and is sent to the node itself", () => {
    const c = new MeshtasticCodec();
    expect(() => c.setRegion(7, "US", 1)).toThrow(/configuration first/);
    const lora = create(Config.Config_LoRaConfigSchema, {
      region: Config.Config_LoRaConfig_RegionCode.UNSET,
      hopLimit: 5,
      usePreset: true,
      txEnabled: true,
    });
    c.decode(
      fromRadio({
        case: "config",
        value: create(Config.ConfigSchema, {
          payloadVariant: { case: "lora", value: lora },
        }),
      }),
    );
    const p = toRadio(c.setRegion(7, "US", 1)).payloadVariant
      .value as Mesh.MeshPacket;
    expect(p.to).toBe(7);
    const d = p.payloadVariant.value as Mesh.Data;
    expect(d.portnum).toBe(Portnums.PortNum.ADMIN_APP);
    const admin = fromBinary(Admin.AdminMessageSchema, d.payload);
    expect(admin.payloadVariant.case).toBe("setConfig");
    const sent = (admin.payloadVariant.value as Config.Config).payloadVariant
      .value as Config.Config_LoRaConfig;
    expect({
      region: sent.region,
      hopLimit: sent.hopLimit,
      usePreset: sent.usePreset,
      txEnabled: sent.txEnabled,
    }).toEqual({
      region: Config.Config_LoRaConfig_RegionCode.US,
      hopLimit: 5,
      usePreset: true,
      txEnabled: true,
    });
    expect(() => c.setRegion(7, "UNSET", 1)).toThrow(/not a LoRa region/);
    expect(() => c.setRegion(7, "MARS", 1)).toThrow(/not a LoRa region/);
  });

  it("sets the community channel as a secondary channel with a 256-bit key, never the primary", () => {
    const c = new MeshtasticCodec();
    const psk = new Uint8Array(32).fill(9);
    const p = toRadio(c.setChannel(7, { index: 1, name: "karmyq-e1", psk }, 2))
      .payloadVariant.value as Mesh.MeshPacket;
    const admin = fromBinary(
      Admin.AdminMessageSchema,
      (p.payloadVariant.value as Mesh.Data).payload,
    );
    const ch = admin.payloadVariant.value as Channel.Channel;
    expect({
      index: ch.index,
      role: ch.role,
      name: ch.settings?.name,
      psk: ch.settings?.psk,
    }).toEqual({
      index: 1,
      role: Channel.Channel_Role.SECONDARY,
      name: "karmyq-e1",
      psk,
    });
    expect(() => c.setChannel(7, { index: 0, name: "x", psk }, 2)).toThrow(
      /secondary/,
    );
    expect(() =>
      c.setChannel(7, { index: 1, name: "x", psk: Uint8Array.of(1) }, 2),
    ).toThrow(/256-bit/);
  });

  it("the phone and the gateway use the same codec file", () => {
    const root = join(__dirname, "../../../..");
    expect(
      readFileSync(
        join(root, "packages/emergency-gateway/src/meshtasticCodec.ts"),
        "utf8",
      ),
    ).toBe(
      readFileSync(
        join(
          root,
          "apps/mobile/features/emergency-radio/ble/meshtasticCodec.ts",
        ),
        "utf8",
      ),
    );
  });
});

describe("community regions", () => {
  it("every region a community may choose is a Meshtastic region code the codec can set", async () => {
    const { LORA_REGIONS } = await Promise.resolve(require("@/shared/src/emergency"));
    const c = new MeshtasticCodec();
    c.decode(fromRadio({ case: "config", value: create(Config.ConfigSchema, { payloadVariant: { case: "lora", value: create(Config.Config_LoRaConfigSchema, {}) } }) }));
    for (const r of LORA_REGIONS as string[]) expect(() => c.setRegion(1, r, 1)).not.toThrow();
  });
});
