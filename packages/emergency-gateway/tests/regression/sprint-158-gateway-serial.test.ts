/** Sprint 158 (plan Task 7): Meshtastic serial framing and the serial radio, on a fake pipe and codec. */
import { MAX_STREAM_FRAME, SerialMeshtasticRadio, StreamFrameReader, encodeStreamFrame, openSerialRadio, type FromRadioEvent, type MeshtasticCodec, type SerialPipe } from '../../src/radioSerial';

const enc = (o: unknown) => new Uint8Array(Buffer.from(JSON.stringify(o, (_k, v) => (v instanceof Uint8Array ? { b: Array.from(v) } : v))));
const dec = (b: Uint8Array) => JSON.parse(Buffer.from(b).toString(), (_k, v) => (v && Array.isArray(v.b) ? Uint8Array.from(v.b) : v));
const codec: MeshtasticCodec = {
  wantConfig: (id) => enc({ t: 'want', id }),
  privatePacket: (channel, payload) => enc({ t: 'packet', channel, payload }),
  setRegion: (_n, region) => enc({ t: 'region', region }),
  setChannel: (_n, ch) => enc({ t: 'channel', ...ch }),
  decode: (b) => dec(b) as FromRadioEvent,
};

describe('serial stream framing', () => {
  it('round-trips frames split across chunks and skips the radio\'s log text between them', () => {
    const r = new StreamFrameReader();
    const a = encodeStreamFrame(Uint8Array.of(1, 2, 3));
    const b = encodeStreamFrame(Uint8Array.of(4));
    const stream = Buffer.concat([Buffer.from('INFO boot\r\n'), a, Buffer.from('\x94junk'), b]);
    expect([...r.push(stream.subarray(0, 14)), ...r.push(stream.subarray(14))]).toEqual([Uint8Array.of(1, 2, 3), Uint8Array.of(4)]);
  });

  it('refuses to write an empty or oversized frame and skips an oversized length on read', () => {
    expect(() => encodeStreamFrame(new Uint8Array(0))).toThrow(/size/);
    expect(() => encodeStreamFrame(new Uint8Array(MAX_STREAM_FRAME + 1))).toThrow(/size/);
    const r = new StreamFrameReader();
    expect(r.push(Buffer.concat([Buffer.of(0x94, 0xc3, 0x7f, 0xff), encodeStreamFrame(Uint8Array.of(9))]))).toEqual([Uint8Array.of(9)]);
  });
});

function fakePipe() {
  const written: Array<Record<string, unknown>> = [];
  let data: ((c: Uint8Array) => void) | null = null;
  let close: (() => void) | null = null;
  const pipe: SerialPipe = {
    write: async (bytes) => {
      const [m] = new StreamFrameReader().push(bytes);
      const msg = dec(m);
      written.push(msg);
      if (msg.t === 'want') {
        for (const e of [{ kind: 'my_info', nodeNum: 7 }, { kind: 'lora', region: 'US' }, { kind: 'channel', index: 1, enabled: true, name: 'karmyq-e1', psk: new Uint8Array(32).fill(1) }, { kind: 'config_complete', id: msg.id }]) {
          setImmediate(() => data?.(encodeStreamFrame(enc(e))));
        }
      }
    },
    onData: (h) => { data = h; },
    onClose: (h) => { close = h; },
  };
  return { pipe, written, emit: (e: unknown) => data?.(encodeStreamFrame(enc(e))), drop: () => close?.() };
}

describe('serial radio', () => {
  it('reads back region and the community channel, then configures and sends on it', async () => {
    const f = fakePipe();
    const radio = new SerialMeshtasticRadio(f.pipe, codec);
    expect(await radio.readConfig(1)).toEqual({ region: 'US', channel: { enabled: true, name: 'karmyq-e1', psk: new Uint8Array(32).fill(1) } });
    await radio.configure({ region: 'US', channelIndex: 1, channelName: 'karmyq-e1', channelKey: new Uint8Array(32).fill(1) });
    await radio.send(1, Uint8Array.of(5));
    // The region already matches, so only the channel is written.
    expect(f.written.map((w) => w.t)).toEqual(['want', 'channel', 'packet']);
    await radio.configure({ region: 'EU_868', channelIndex: 1, channelName: 'karmyq-e1', channelKey: new Uint8Array(32).fill(1) });
    expect(f.written.map((w) => w.t).slice(-2)).toEqual(['region', 'channel']);
  });

  it('passes on private-app packets only, and stops sending once the port closes', async () => {
    const f = fakePipe();
    const radio = new SerialMeshtasticRadio(f.pipe, codec);
    const got: Array<[number, Uint8Array]> = [];
    radio.onFrame((ch, p) => got.push([ch, p]));
    f.emit({ kind: 'packet', port: 256, channel: 1, payload: Uint8Array.of(1) });
    f.emit({ kind: 'packet', port: 1, channel: 1, payload: Uint8Array.of(2) });
    expect(got).toEqual([[1, Uint8Array.of(1)]]);
    f.drop();
    await expect(radio.send(1, Uint8Array.of(1))).rejects.toThrow(/not connected/);
  });

  it('opens only a serial device path, never an arbitrary file', async () => {
    for (const path of ['/etc/passwd', '../dev/ttyUSB0', '/dev/ttyUSB0; rm -rf /', '/tmp/x']) {
      await expect(openSerialRadio(path, codec)).rejects.toThrow(/serial device path/);
    }
  });
});

describe('serialport is loaded only when a radio is opened', () => {
  /* eslint-disable @typescript-eslint/no-var-requires */
  const ts = require('typescript') as typeof import('typescript');
  const { readFileSync, readdirSync } = require('fs') as typeof import('fs');
  const { join } = require('path') as typeof import('path');
  /* eslint-enable @typescript-eslint/no-var-requires */

  /** Every place a source file loads serialport as a value, and whether it waits for a function call. */
  const loads = (file: string, text: string): Array<{ file: string; deferred: boolean }> => {
    const out: Array<{ file: string; deferred: boolean }> = [];
    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    const deferred = (node: import('typescript').Node): boolean => {
      for (let n = node.parent; n; n = n.parent) {
        if (ts.isFunctionLike(n)) {
          let outer: import('typescript').Node = n.parent;
          while (outer && ts.isParenthesizedExpression(outer)) outer = outer.parent;
          if (!(outer && ts.isCallExpression(outer))) return true;
        }
      }
      return false;
    };
    const visit = (node: import('typescript').Node): void => {
      const isLib = (e?: import('typescript').Node) => !!e && ts.isStringLiteralLike(e) && e.text === 'serialport';
      if ((ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly && isLib(node.moduleSpecifier))
        || (ts.isExportDeclaration(node) && !node.isTypeOnly && isLib(node.moduleSpecifier))) out.push({ file, deferred: false });
      if (ts.isCallExpression(node) && ((ts.isIdentifier(node.expression) && node.expression.text === 'require')
        || node.expression.kind === ts.SyntaxKind.ImportKeyword) && isLib(node.arguments[0])) out.push({ file, deferred: deferred(node) });
      ts.forEachChild(node, visit);
    };
    visit(sf);
    return out;
  };

  it('only openSerialRadio in radioSerial.ts loads it, inside the function', () => {
    const dir = join(__dirname, '../../src');
    const found = readdirSync(dir).filter((f) => f.endsWith('.ts')).flatMap((f) => loads(f, readFileSync(join(dir, f), 'utf8')));
    expect(found).toEqual([{ file: 'radioSerial.ts', deferred: true }]);
  });

  it.each([
    ['a top-level import', "import { SerialPort } from 'serialport';"],
    ['an indented multiline require', "  const S =\n    require(\n 'serialport');"],
    ['a require run as the module loads', "const S = (() => require('serialport'))();"],
  ])('catches %s', (_n, src) => {
    expect(loads('x.ts', src).every((l) => l.deferred)).toBe(false);
  });
});
