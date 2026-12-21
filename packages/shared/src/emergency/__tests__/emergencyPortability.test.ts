import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { verifyRadioConfig } from '../index';

/**
 * The emergency core runs in Hermes on phones, in Node in services and in the gateway. It must reach
 * no Node-only module or global and no WebCrypto global: crypto and randomness are injected.
 * A Node Jest pass is not Hermes proof; this gate only stops the known traps at the source.
 */
const SOURCE = join(__dirname, '..');
const FORBIDDEN: Array<[string, RegExp]> = [
  ['a node: import', /from\s+['"]node:/],
  ['the Node crypto module', /from\s+['"]crypto['"]|require\(\s*['"](node:)?crypto['"]\s*\)/],
  ['any require call', /\brequire\s*\(/],
  ['Buffer', /\bBuffer\b/],
  ['globalThis.crypto', /globalThis\s*\.\s*crypto/],
  ['crypto.subtle', /\bcrypto\s*\.\s*subtle/],
  ['TextEncoder/TextDecoder', /\bText(En|De)coder\b/],
];

export function portabilityIssues(files: Record<string, string>): string[] {
  const issues: string[] = [];
  for (const [file, text] of Object.entries(files)) {
    const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const [name, re] of FORBIDDEN) if (re.test(code)) issues.push(`${file}: ${name}`);
  }
  return issues;
}

const sources = () => Object.fromEntries(readdirSync(SOURCE)
  .filter((f) => f.endsWith('.ts'))
  .map((f) => [f, readFileSync(join(SOURCE, f), 'utf8')]));

describe('portable emergency core', () => {
  it('reads the real source files', () => {
    expect(Object.keys(sources())).toEqual(expect.arrayContaining(['frames.ts', 'peers.ts', 'index.ts']));
  });

  it('uses no Node-only or WebCrypto module or global', () => {
    expect(portabilityIssues(sources())).toEqual([]);
  });

  it.each(FORBIDDEN.map(([name]) => name))('fails on %s', (name) => {
    const sample: Record<string, string> = {
      'a node: import': "import { x } from 'node:fs';",
      'the Node crypto module': "import { createHash } from 'crypto';",
      'any require call': "const x = require('./y');",
      Buffer: 'const b = Buffer.from([1]);',
      'globalThis.crypto': 'globalThis.crypto.getRandomValues(a);',
      'crypto.subtle': 'await crypto.subtle.digest("SHA-256", a);',
      'TextEncoder/TextDecoder': 'new TextEncoder().encode(s);',
    };
    expect(portabilityIssues({ 'bad.ts': sample[name] })).toHaveLength(1);
  });
});

describe('radio configuration check', () => {
  const psk = Uint8Array.from({ length: 32 }, (_, i) => i + 1);
  const good = { region: 'US', expectedRegion: 'US', channelName: 'kq-7f3a', psk };

  it('accepts an explicit lawful region and a private 256-bit channel key', () => {
    expect(verifyRadioConfig(good)).toEqual({ ok: true });
  });

  it.each([
    ['an unset region', { region: 'UNSET' }],
    ['a region other than the community region', { region: 'EU_868' }],
    ['no expected region', { expectedRegion: '' }],
    ['the one-byte default channel key', { psk: Uint8Array.of(1) }],
    ['a 128-bit key', { psk: psk.slice(0, 16) }],
    ['an all-zero key', { psk: new Uint8Array(32) }],
    ['the public default channel name', { channelName: 'LongFast' }],
    ['an empty channel name', { channelName: '' }],
  ])('rejects %s', (_name, change) => {
    expect(verifyRadioConfig({ ...good, ...change }).ok).toBe(false);
  });
});
