/**
 * The gateway's radio over USB serial (Sprint 158, plan Task 7), using Meshtastic's documented stream
 * framing: 0x94 0xC3, a 2-byte big-endian length (at most 512), then one protobuf message. Bytes that
 * are not part of a frame are the radio's debug log and are skipped.
 *
 * serialport is required only inside `openSerialRadio`, which the caller reaches only after the
 * forwarding gate allowed `attachRadio`. The protobuf encoding sits behind `MeshtasticCodec`.
 * Hardware run: not run in Sprint 158 (no radio in the build environment).
 */
import type { CommunityRadioConfig, GatewayRadio, RadioChannelReadback } from './radio';

export const STREAM_START = [0x94, 0xc3] as const;
export const MAX_STREAM_FRAME = 512;
export const PRIVATE_APP_PORT = 256;

export type FromRadioEvent =
  | { kind: 'my_info'; nodeNum: number }
  | { kind: 'lora'; region: string }
  | { kind: 'channel'; index: number; enabled: boolean; name: string; psk: Uint8Array }
  | { kind: 'config_complete'; id: number }
  | { kind: 'packet'; port: number; channel: number; payload: Uint8Array }
  | { kind: 'other' };

export interface MeshtasticCodec {
  wantConfig(id: number): Uint8Array;
  privatePacket(channelIndex: number, payload: Uint8Array, packetId: number): Uint8Array;
  setRegion(nodeNum: number, region: string, packetId: number): Uint8Array;
  setChannel(nodeNum: number, channel: { index: number; name: string; psk: Uint8Array }, packetId: number): Uint8Array;
  decode(bytes: Uint8Array): FromRadioEvent;
}

export function encodeStreamFrame(message: Uint8Array): Uint8Array {
  if (message.length === 0 || message.length > MAX_STREAM_FRAME) throw new Error('stream frame size');
  const out = new Uint8Array(4 + message.length);
  out.set([STREAM_START[0], STREAM_START[1], message.length >> 8, message.length & 255]);
  out.set(message, 4);
  return out;
}

/** Splits the serial byte stream into protobuf messages, skipping log text and bad lengths. */
export class StreamFrameReader {
  private buffer = Buffer.alloc(0);

  push(chunk: Uint8Array): Uint8Array[] {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    const out: Uint8Array[] = [];
    for (;;) {
      const start = this.buffer.indexOf(STREAM_START[0]);
      if (start < 0) { this.buffer = Buffer.alloc(0); break; }
      if (start > 0) this.buffer = this.buffer.subarray(start);
      if (this.buffer.length < 4) break;
      if (this.buffer[1] !== STREAM_START[1]) { this.buffer = this.buffer.subarray(1); continue; }
      const length = (this.buffer[2] << 8) | this.buffer[3];
      if (length === 0 || length > MAX_STREAM_FRAME) { this.buffer = this.buffer.subarray(1); continue; }
      if (this.buffer.length < 4 + length) break;
      out.push(new Uint8Array(this.buffer.subarray(4, 4 + length)));
      this.buffer = this.buffer.subarray(4 + length);
    }
    return out;
  }
}

/** The byte pipe the serial radio needs; serialport in production, a fake in tests. */
export interface SerialPipe {
  write(bytes: Uint8Array): Promise<void>;
  onData(handler: (chunk: Uint8Array) => void): void;
  onClose(handler: () => void): void;
}

const CONFIG_TIMEOUT_MS = 15_000;

export class SerialMeshtasticRadio implements GatewayRadio {
  connected = true;
  private readonly reader = new StreamFrameReader();
  private nodeNum: number | null = null;
  private lastRegion: string | null = null;
  private packetId = Math.floor(Math.random() * 0x7fffffff);
  private frameHandler: ((channel: number, payload: Uint8Array) => void) | null = null;
  private connectionHandler: ((connected: boolean) => void) | null = null;
  private waiting: { id: number; channelIndex: number; result: RadioChannelReadback; done: (r: RadioChannelReadback) => void } | null = null;

  constructor(private readonly pipe: SerialPipe, private readonly codec: MeshtasticCodec) {
    pipe.onData((chunk) => { for (const m of this.reader.push(chunk)) this.handle(this.codec.decode(m)); });
    pipe.onClose(() => { this.connected = false; this.connectionHandler?.(false); });
  }

  private nextId(): number {
    this.packetId = (this.packetId + 1) & 0x7fffffff || 1;
    return this.packetId;
  }

  private handle(e: FromRadioEvent): void {
    const w = this.waiting;
    if (e.kind === 'my_info') this.nodeNum = e.nodeNum;
    else if (e.kind === 'lora') { this.lastRegion = e.region; if (w) w.result.region = e.region; }
    else if (e.kind === 'channel' && w && e.index === w.channelIndex) w.result.channel = { enabled: e.enabled, name: e.name, psk: e.psk };
    else if (e.kind === 'config_complete' && w && e.id === w.id) { this.waiting = null; w.done(w.result); }
    else if (e.kind === 'packet' && e.port === PRIVATE_APP_PORT) this.frameHandler?.(e.channel, e.payload);
  }

  async readConfig(channelIndex: number): Promise<RadioChannelReadback> {
    if (this.waiting) throw new Error('configuration read already running');
    const id = this.nextId();
    const result: RadioChannelReadback = { region: '', channel: null };
    const done = new Promise<RadioChannelReadback>((resolve, reject) => {
      const timer = setTimeout(() => { this.waiting = null; reject(new Error('radio did not send its configuration')); }, CONFIG_TIMEOUT_MS);
      this.waiting = { id, channelIndex, result, done: (r) => { clearTimeout(timer); resolve(r); } };
    });
    await this.pipe.write(encodeStreamFrame(this.codec.wantConfig(id)));
    return done;
  }

  async configure(c: CommunityRadioConfig): Promise<void> {
    if (this.nodeNum === null) throw new Error('radio did not identify itself');
    // Changing the region restarts the radio, so it is written only when it differs.
    if (this.lastRegion !== c.region) await this.pipe.write(encodeStreamFrame(this.codec.setRegion(this.nodeNum, c.region, this.nextId())));
    await this.pipe.write(encodeStreamFrame(this.codec.setChannel(this.nodeNum, { index: c.channelIndex, name: c.channelName, psk: c.channelKey }, this.nextId())));
  }

  async send(channelIndex: number, payload: Uint8Array): Promise<void> {
    if (!this.connected) throw new Error('radio not connected');
    await this.pipe.write(encodeStreamFrame(this.codec.privatePacket(channelIndex, payload, this.nextId())));
  }

  onFrame(handler: (channel: number, payload: Uint8Array) => void): void { this.frameHandler = handler; }
  onConnectionChange(handler: (connected: boolean) => void): void { this.connectionHandler = handler; }
}

/** Open the radio on one serial device the operator named (for example /dev/ttyACM0). */
export async function openSerialRadio(path: string, codec: MeshtasticCodec): Promise<SerialMeshtasticRadio> {
  if (!/^(\/dev\/tty[A-Za-z0-9]+|\/dev\/cu\.[A-Za-z0-9._-]+|COM[0-9]{1,3})$/.test(path)) throw new Error('not a serial device path');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { SerialPort } = require('serialport') as typeof import('serialport');
  const port = new SerialPort({ path, baudRate: 115200, autoOpen: false });
  await new Promise<void>((resolve, reject) => port.open((err) => (err ? reject(err) : resolve())));
  return new SerialMeshtasticRadio(serialPipe(port), codec);
}

/** The serialport calls the pipe uses, so a fake port can stand in for it in tests. */
export interface SerialPortLike {
  write(data: Buffer, callback: (err: Error | null | undefined) => void): unknown;
  drain(callback: (err: Error | null | undefined) => void): unknown;
  on(event: 'data', listener: (chunk: Buffer) => void): unknown;
  on(event: 'close', listener: () => void): unknown;
}

/**
 * A write resolves only after the bytes were written and drained to the device. A write or drain
 * error rejects, so the gateway keeps a frame queued rather than treating it as handed to the radio.
 */
export function serialPipe(port: SerialPortLike): SerialPipe {
  return {
    write: (bytes) => new Promise((resolve, reject) => {
      port.write(Buffer.from(bytes), (err) => {
        if (err) { reject(err); return; }
        port.drain((drainErr) => (drainErr ? reject(drainErr) : resolve()));
      });
    }),
    onData: (h) => { port.on('data', (chunk: Buffer) => h(new Uint8Array(chunk))); },
    onClose: (h) => { port.on('close', h); },
  };
}
