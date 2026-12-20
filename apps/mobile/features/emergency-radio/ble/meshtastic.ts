/**
 * Meshtastic's BLE service (Sprint 158, plan Task 6). These are the published Meshtastic client API
 * UUIDs: the phone writes a ToRadio message to TORADIO, then reads FROMRADIO until it returns an
 * empty value; FROMNUM notifies when more is waiting. The protobuf encoding is behind
 * `MeshtasticCodec` so the transport can be tested without a radio.
 */
export const MESHTASTIC_SERVICE = "6ba1b218-15a8-461f-9fa8-5dcae273eafd";
export const TORADIO = "f75c76d2-129e-4dad-a1dd-7866124401e7";
export const FROMRADIO = "2c55e69e-4993-11ed-b878-0242ac120002";
export const FROMNUM = "ed9da18c-a800-4f66-a670-aa7547e34453";

/** Meshtastic's reserved port for private applications. */
export const PRIVATE_APP_PORT = 256;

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

export interface MeshtasticCodec {
  wantConfig(id: number): Uint8Array;
  /** A broadcast packet on the given channel index, private-app port. */
  privatePacket(
    channelIndex: number,
    payload: Uint8Array,
    packetId: number,
  ): Uint8Array;
  /** Admin messages to the connected node itself. */
  setRegion(nodeNum: number, region: string, packetId: number): Uint8Array;
  setChannel(
    nodeNum: number,
    channel: { index: number; name: string; psk: Uint8Array },
    packetId: number,
  ): Uint8Array;
  decode(bytes: Uint8Array): FromRadioEvent;
}
