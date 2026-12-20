/**
 * The gateway's one radio (Sprint 158, plan Task 7). One process owns it; phones never reach it
 * directly. The serial adapter (radioSerial.ts) implements this over Meshtastic's serial framing;
 * tests use a fake. A send resolving means "handed to radio", never peer receipt.
 */
export interface RadioChannelReadback {
  region: string;
  channel: { enabled: boolean; name: string; psk: Uint8Array } | null;
}

export interface CommunityRadioConfig {
  region: string;
  channelIndex: number;
  channelName: string;
  channelKey: Uint8Array;
}

export interface GatewayRadio {
  readonly connected: boolean;
  readConfig(channelIndex: number): Promise<RadioChannelReadback>;
  configure(config: CommunityRadioConfig): Promise<void>;
  send(channelIndex: number, payload: Uint8Array): Promise<void>;
  onFrame(handler: (channelIndex: number, payload: Uint8Array) => void): void;
  onConnectionChange(handler: (connected: boolean) => void): void;
}
