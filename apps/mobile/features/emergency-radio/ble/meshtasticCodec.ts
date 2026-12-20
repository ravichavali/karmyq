/**
 * Meshtastic protobuf codec (Sprint 158, plan Tasks 6 and 7) on the official schemas
 * (@meshtastic/protobufs 2.8.3, @bufbuild/protobuf 2.17.0; both approved by Ravi, 2026-12-20).
 *
 * The same file is used by the phone (apps/mobile/features/emergency-radio/ble/meshtasticCodec.ts) and
 * the gateway (packages/emergency-gateway/src/meshtasticCodec.ts); a test keeps the two identical.
 *
 * Changing the region rewrites the whole LoRa config, so the codec keeps the radio's last reported
 * LoRa config and changes only the region in it. Admin messages go to the connected node itself.
 * Hardware run: not run in Sprint 158.
 */
import { create, fromBinary, toBinary } from "@bufbuild/protobuf";
import { Admin, Channel, Config, Mesh, Portnums } from "@meshtastic/protobufs";

export type FromRadioEvent =
  | { kind: "my_info"; nodeNum: number }
  | { kind: "lora"; region: string }
  | {
      kind: "channel";
      index: number;
      enabled: boolean;
      name: string;
      psk: Uint8Array;
    }
  | { kind: "config_complete"; id: number }
  | { kind: "packet"; port: number; channel: number; payload: Uint8Array }
  | { kind: "other" };

const BROADCAST = 0xffffffff;
const RegionCode = Config.Config_LoRaConfig_RegionCode;

export class MeshtasticCodec {
  private lora: Config.Config_LoRaConfig | null = null;

  wantConfig(id: number): Uint8Array {
    return toBinary(
      Mesh.ToRadioSchema,
      create(Mesh.ToRadioSchema, {
        payloadVariant: { case: "wantConfigId", value: id },
      }),
    );
  }

  private packet(
    to: number,
    channel: number,
    port: Portnums.PortNum,
    payload: Uint8Array,
    id: number,
    wantResponse: boolean,
  ): Uint8Array {
    const data = create(Mesh.DataSchema, {
      portnum: port,
      payload,
      wantResponse,
    });
    const packet = create(Mesh.MeshPacketSchema, {
      to,
      channel,
      id,
      payloadVariant: { case: "decoded", value: data },
    });
    return toBinary(
      Mesh.ToRadioSchema,
      create(Mesh.ToRadioSchema, {
        payloadVariant: { case: "packet", value: packet },
      }),
    );
  }

  /** A broadcast on the community channel, private-app port. */
  privatePacket(
    channelIndex: number,
    payload: Uint8Array,
    packetId: number,
  ): Uint8Array {
    return this.packet(
      BROADCAST,
      channelIndex,
      Portnums.PortNum.PRIVATE_APP,
      payload,
      packetId,
      false,
    );
  }

  private admin(
    nodeNum: number,
    message: Admin.AdminMessage,
    packetId: number,
  ): Uint8Array {
    return this.packet(
      nodeNum,
      0,
      Portnums.PortNum.ADMIN_APP,
      toBinary(Admin.AdminMessageSchema, message),
      packetId,
      true,
    );
  }

  setRegion(nodeNum: number, region: string, packetId: number): Uint8Array {
    const code = (RegionCode as unknown as Record<string, number>)[region];
    if (typeof code !== "number" || code === RegionCode.UNSET)
      throw new Error("not a LoRa region");
    if (!this.lora) throw new Error("read the radio's configuration first");
    const lora = create(Config.Config_LoRaConfigSchema, {
      ...this.lora,
      region: code,
    });
    const config = create(Config.ConfigSchema, {
      payloadVariant: { case: "lora", value: lora },
    });
    return this.admin(
      nodeNum,
      create(Admin.AdminMessageSchema, {
        payloadVariant: { case: "setConfig", value: config },
      }),
      packetId,
    );
  }

  setChannel(
    nodeNum: number,
    channel: { index: number; name: string; psk: Uint8Array },
    packetId: number,
  ): Uint8Array {
    if (channel.index < 1 || channel.index > 7)
      throw new Error("community channel must be a secondary channel");
    if (channel.psk.length !== 32)
      throw new Error("channel key must be 256-bit");
    const settings = create(Channel.ChannelSettingsSchema, {
      name: channel.name,
      psk: channel.psk,
    });
    const value = create(Channel.ChannelSchema, {
      index: channel.index,
      role: Channel.Channel_Role.SECONDARY,
      settings,
    });
    return this.admin(
      nodeNum,
      create(Admin.AdminMessageSchema, {
        payloadVariant: { case: "setChannel", value },
      }),
      packetId,
    );
  }

  decode(bytes: Uint8Array): FromRadioEvent {
    let m: Mesh.FromRadio;
    try {
      m = fromBinary(Mesh.FromRadioSchema, bytes);
    } catch {
      return { kind: "other" };
    }
    const v = m.payloadVariant;
    switch (v.case) {
      case "myInfo":
        return { kind: "my_info", nodeNum: v.value.myNodeNum };
      case "config":
        if (v.value.payloadVariant.case !== "lora") return { kind: "other" };
        this.lora = v.value.payloadVariant.value;
        return {
          kind: "lora",
          region: RegionCode[this.lora.region] ?? "UNSET",
        };
      case "channel":
        return {
          kind: "channel",
          index: v.value.index,
          enabled: v.value.role !== Channel.Channel_Role.DISABLED,
          name: v.value.settings?.name ?? "",
          psk: v.value.settings?.psk ?? new Uint8Array(0),
        };
      case "configCompleteId":
        return { kind: "config_complete", id: v.value };
      case "packet": {
        const p = v.value;
        if (p.payloadVariant.case !== "decoded") return { kind: "other" };
        return {
          kind: "packet",
          port: p.payloadVariant.value.portnum,
          channel: p.channel,
          payload: p.payloadVariant.value.payload,
        };
      }
      default:
        return { kind: "other" };
    }
  }
}
