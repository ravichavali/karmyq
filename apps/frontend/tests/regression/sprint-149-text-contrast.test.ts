/**
 * Sprint 149 (D9): the app's muted-text tokens must meet WCAG AA (4.5:1) on every app surface.
 * Tokens are parsed from the real @theme block of globals.css, never hand-listed.
 */
import fs from 'fs';
import path from 'path';

const CSS_PATH = path.resolve(__dirname, '../../src/styles/globals.css');

function parseTheme(css: string): Record<string, string> {
  const start = css.indexOf('@theme');
  if (start < 0) throw new Error('no @theme block in globals.css');
  const open = css.indexOf('{', start);
  let depth = 0;
  let end = -1;
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end < 0) throw new Error('unterminated @theme block');
  const body = css.slice(open + 1, end).replace(/\/\*[\s\S]*?\*\//g, '');
  const tokens: Record<string, string> = {};
  const re = /(--[\w-]+)\s*:\s*([^;]+);/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) tokens[m[1]] = m[2].trim();
  return tokens;
}

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`unresolvable colour (fail closed): ${hex}`);
  const n = parseInt(m[1], 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

function ratio(fg: string, bg: string): number {
  const a = luminance(fg);
  const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const round2 = (n: number) => Math.round(n * 100) / 100;

const theme = parseTheme(fs.readFileSync(CSS_PATH, 'utf8'));
const TEXT_TOKENS = ['--color-text', '--color-text-muted', '--color-text-subtle'];
const lightTokens = Object.keys(theme).filter((k) => /^--color-.+-light$/.test(k));
const SURFACES: Array<[string, string]> = [
  ['--color-surface', theme['--color-surface']],
  ['--color-surface-raised', theme['--color-surface-raised']],
  ...lightTokens.map((k): [string, string] => [k, theme[k]]),
  ['#ffffff', '#ffffff'],
];

describe('sprint 149: app text contrast (D9)', () => {
  it('pure function: the old muted value fails on cream at 3.10', () => {
    expect(round2(ratio('#b48455', '#faf8f3'))).toBe(3.1);
  });

  it('parses the tokens it needs, and at least the five light surfaces', () => {
    for (const t of TEXT_TOKENS) expect(theme[t]).toMatch(/^#[0-9a-f]{6}$/i);
    expect(lightTokens).toEqual(
      expect.arrayContaining([
        '--color-primary-light',
        '--color-accent-light',
        '--color-warn-light',
        '--color-error-light',
        '--color-success-light',
      ])
    );
  });

  it('muted and subtle have the exact ratios on cream', () => {
    expect(theme['--color-surface']).toBe('#faf8f3');
    expect(round2(ratio(theme['--color-text-muted'], theme['--color-surface']))).toBe(7.22);
    expect(round2(ratio(theme['--color-text-subtle'], theme['--color-surface']))).toBe(5.4);
  });

  const pairs = TEXT_TOKENS.flatMap((t) => SURFACES.map(([s, v]) => [t, s, theme[t], v] as const));
  it.each(pairs)('%s on %s meets 4.5:1', (_t, _s, fg, bg) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});
