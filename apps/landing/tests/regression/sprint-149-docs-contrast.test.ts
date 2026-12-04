/**
 * Sprint 149 — docs contrast gate (blocking once promoted to regression/).
 *
 * Every text colour class that can reach the karmyq.org docs pages must resolve through the landing's own
 * `@theme` block in globals.css and reach WCAG AA (4.5:1) against its background. It fails CLOSED: a colour
 * the theme cannot resolve (Tailwind default palette, `/opacity`, `[arbitrary]`) is itself a violation.
 *
 * Scope: every string literal in every .ts/.tsx under src/app/docs and src/components/docs (found with the
 * TypeScript parser, so badge maps and ternary branches are seen, not just className="..."), plus every
 * `@apply` line of a `.docs-prose` rule in globals.css.
 *
 * PAIRING RULE (checkClassList, per state): the states are the base state plus every variant prefix
 * (`hover:`, `focus:`, ...) on a text or `bg-*` colour token in the literal. In each state the text is that
 * state's own text tokens, else the base text tokens (a state that changes only the background keeps the base
 * text; PR #347 review), and the background is that state's own `bg-*` tokens, else the base `bg-*` tokens,
 * else each docs surface (karmyq-warmWhite, white, karmyq-brown-50). Every text is checked against every
 * background of the same state. Combined states (`hover:` text with a `focus:` bg) are not modelled. A paired bg that does not resolve is
 * a violation. A literal that holds a text colour and any unresolvable bg token fails too, so a hover
 * background such as `hover:bg-x/50` cannot hide.
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as ts from 'typescript';

const LANDING = path.resolve(__dirname, '..', '..');
const GLOBALS_CSS = path.join(LANDING, 'src', 'app', 'globals.css');
const SCOPE_DIRS = [
  path.join(LANDING, 'src', 'app', 'docs'),
  path.join(LANDING, 'src', 'components', 'docs'),
];
const AA = 4.5;
const SURFACES = ['karmyq-warmWhite', 'white', 'karmyq-brown-50'];

/** Non-colour `text-*` utilities: sizes and alignment/wrapping. Nothing else is skipped. */
const NON_COLOUR_TEXT = new Set([
  'xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl', '7xl', '8xl', '9xl',
  'left', 'center', 'right', 'justify', 'start', 'end',
  'wrap', 'nowrap', 'balance', 'pretty', 'ellipsis', 'clip',
]);

// ---------- theme + WCAG ----------

export function parseTheme(css: string): Map<string, string> {
  const map = new Map<string, string>();
  const start = css.indexOf('@theme');
  if (start < 0) throw new Error('no @theme block in globals.css');
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  const body = css.slice(open + 1, close);
  for (const m of Array.from(body.matchAll(/--color-([A-Za-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g))) {
    map.set(m[1], m[2].toLowerCase());
  }
  map.set('white', '#ffffff');
  map.set('black', '#000000');
  return map;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// ---------- tokens and pairing ----------

interface Token {
  variant: string; // '' or e.g. 'hover:' / 'group-hover:'
  utility: string; // e.g. 'text-karmyq-brown-700'
}

function parseToken(raw: string): Token {
  const i = raw.lastIndexOf(':');
  return { variant: i < 0 ? '' : raw.slice(0, i + 1), utility: i < 0 ? raw : raw.slice(i + 1) };
}

function isTextColour(t: Token): boolean {
  return t.utility.startsWith('text-') && !NON_COLOUR_TEXT.has(t.utility.slice(5));
}

/** The tokens a state shows: that state's own tokens, else the base ones it inherits. */
function inState(tokens: Token[], state: string): Token[] {
  const own = tokens.filter((t) => t.variant === state);
  return own.length > 0 ? own : tokens.filter((t) => t.variant === '');
}

/** Violation strings (without the file prefix) for one class list. */
export function checkClassList(classList: string, theme: Map<string, string>): string[] {
  const tokens = classList.split(/\s+/).filter(Boolean).map(parseToken);
  const texts = tokens.filter(isTextColour);
  if (texts.length === 0) return [];
  const bgs = tokens.filter((t) => t.utility.startsWith('bg-'));
  const out: string[] = [];

  for (const b of bgs) {
    if (!theme.has(b.utility.slice(3))) out.push(`${b.variant}${b.utility} unresolvable`);
  }
  for (const t of texts) {
    if (!theme.has(t.utility.slice(5))) out.push(`${t.variant}${t.utility} unresolvable`);
  }

  // Every state the list colours: the base state plus each variant on a text or bg colour token.
  const states = [''];
  for (const t of texts.concat(bgs)) if (states.indexOf(t.variant) < 0) states.push(t.variant);

  for (const state of states) {
    const stateBgs = inState(bgs, state);
    const targets =
      stateBgs.length > 0
        ? stateBgs.map((b) => ({ label: `${b.variant}${b.utility}`, name: b.utility.slice(3) }))
        : SURFACES.map((s) => ({ label: s, name: s }));
    for (const t of inState(texts, state)) {
      const fg = theme.get(t.utility.slice(5));
      if (!fg) continue; // already reported above as unresolvable
      for (const target of targets) {
        const bg = theme.get(target.name);
        if (!bg) continue; // already reported above as an unresolvable bg
        const ratio = contrast(fg, bg);
        const v = `${t.variant}${t.utility} on ${target.label} = ${ratio.toFixed(2)}`;
        if (ratio < AA && out.indexOf(v) < 0) out.push(v);
      }
    }
  }
  return out;
}

// ---------- discovery ----------

/** Every string literal (quoted, and each template literal's static parts, incl. inside `${}`). */
export function collectLiterals(fileName: string, text: string): string[] {
  const kind = fileName.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, kind);
  const out: string[] = [];
  const visit = (n: ts.Node) => {
    if (
      ts.isStringLiteral(n) ||
      ts.isNoSubstitutionTemplateLiteral(n) ||
      ts.isTemplateHead(n) ||
      ts.isTemplateMiddle(n) ||
      ts.isTemplateTail(n)
    ) {
      out.push(n.text);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** `@apply` class lists of every rule whose selector starts with `.docs-prose`. */
export function collectDocsProseApplies(css: string): string[] {
  const out: string[] = [];
  for (const rule of Array.from(css.matchAll(/(^|[}\s])(\.docs-prose[^{}]*)\{([^{}]*)\}/g))) {
    for (const ap of Array.from(rule[3].matchAll(/@apply\s+([^;]+);/g))) out.push(ap[1]);
  }
  return out;
}

export function scanSources(
  files: { label: string; text: string }[],
  css: { label: string; text: string },
  theme: Map<string, string>
): string[] {
  const violations: string[] = [];
  for (const f of files) {
    for (const lit of collectLiterals(f.label, f.text)) {
      for (const v of checkClassList(lit, theme)) violations.push(`${f.label}: ${v}`);
    }
  }
  for (const ap of collectDocsProseApplies(css.text)) {
    for (const v of checkClassList(ap, theme)) violations.push(`${css.label}: ${v}`);
  }
  return violations;
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

function realScope(): { label: string; text: string }[] {
  return SCOPE_DIRS.flatMap(walk).map((p) => ({
    label: path.relative(LANDING, p).replace(/\\/g, '/'),
    text: fs.readFileSync(p, 'utf8'),
  }));
}

const theme = parseTheme(fs.readFileSync(GLOBALS_CSS, 'utf8'));

// ---------- tests ----------

describe('docs contrast: helpers', () => {
  it('resolves the theme from the live globals.css', () => {
    expect(theme.get('karmyq-brown-700')).toBe('#8b5b3f');
    expect(theme.get('karmyq-warmWhite')).toBe('#fdfcf9');
    expect(theme.get('white')).toBe('#ffffff');
    expect(theme.get('black')).toBe('#000000');
  });

  it('computes WCAG ratios (black on white is 21)', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
  });

  it('fixture: text-karmyq-brown-500 fails at 3.21 on warmWhite', () => {
    expect(checkClassList('text-karmyq-brown-500', theme)).toContain(
      'text-karmyq-brown-500 on karmyq-warmWhite = 3.21'
    );
  });

  it('fixture: text-gray-500 fails as unresolvable', () => {
    expect(checkClassList('text-gray-500', theme)).toEqual(['text-gray-500 unresolvable']);
  });

  it('fixture: bg-karmyq-green-50 text-karmyq-green-800 passes', () => {
    expect(checkClassList('bg-karmyq-green-50 text-karmyq-green-800', theme)).toEqual([]);
  });

  it('fixture: hover:text-karmyq-brown-400 fails', () => {
    const v = checkClassList('hover:text-karmyq-brown-400', theme);
    expect(v.length).toBeGreaterThan(0);
    expect(v[0]).toMatch(/^hover:text-karmyq-brown-400 on karmyq-warmWhite = \d\.\d\d$/);
  });

  it('fixture: opacity and arbitrary colours are unresolvable', () => {
    expect(checkClassList('text-karmyq-brown-800/70', theme)).toEqual([
      'text-karmyq-brown-800/70 unresolvable',
    ]);
    expect(checkClassList('text-[#333]', theme)).toEqual(['text-[#333] unresolvable']);
    expect(checkClassList('text-karmyq-green-800 bg-karmyq-green-50/50', theme)).toEqual([
      'bg-karmyq-green-50/50 unresolvable',
    ]);
  });

  it('fixture: size and alignment utilities are skipped, not colours', () => {
    expect(checkClassList('text-sm text-left text-xs md:text-lg', theme)).toEqual([]);
  });

  it('pairing: variant text pairs with the same-variant bg, else base bg, else surfaces', () => {
    // same variant: hover text on hover bg (green-800 on green-50 passes) even though the base bg is dark
    expect(
      checkClassList('bg-karmyq-green-900 hover:bg-karmyq-green-50 hover:text-karmyq-green-800', theme)
    ).toEqual([]);
    // no hover bg: falls back to the base bg (brown-300 on brown-900 passes; on a surface it would fail)
    expect(checkClassList('bg-karmyq-brown-900 hover:text-karmyq-brown-300', theme)).toEqual([]);
    // no bg at all: surfaces
    expect(checkClassList('hover:text-karmyq-brown-300', theme).length).toBe(3);
    // base text with a bg that fails
    expect(checkClassList('bg-karmyq-green-50 text-karmyq-green-300', theme)).toEqual([
      expect.stringMatching(/^text-karmyq-green-300 on bg-karmyq-green-50 = \d\.\d\d$/),
    ]);
  });

  it('pairing: a state that changes only the background keeps the base text (PR #347 review P2-4)', () => {
    // hovering swaps the bg to white and keeps text-white: 1:1
    expect(checkClassList('bg-karmyq-green-900 text-white hover:bg-white', theme)).toEqual([
      'text-white on hover:bg-white = 1.00',
    ]);
    expect(checkClassList('bg-karmyq-green-900 text-white focus:bg-white', theme)).toEqual([
      'text-white on focus:bg-white = 1.00',
    ]);
    // the state's own text colour replaces the base text in that state, so this passes
    expect(checkClassList('bg-karmyq-green-900 text-white hover:bg-white hover:text-karmyq-green-900', theme)).toEqual(
      [],
    );
  });
});

describe('docs contrast: the real docs scope', () => {
  const css = { label: 'apps/landing/src/app/globals.css', text: fs.readFileSync(GLOBALS_CSS, 'utf8') };
  const scope = realScope();

  it('finds the docs files, the badge maps and the .docs-prose applies', () => {
    const files = scope;
    expect(files.map((f) => f.label)).toEqual(
      expect.arrayContaining([
        'src/components/docs/adrStatus.ts',
        'src/components/docs/methodColors.ts',
        'src/components/docs/DocsSidebar.tsx',
        'src/app/docs/api/page.tsx',
      ])
    );
    expect(collectDocsProseApplies(css.text).length).toBeGreaterThan(10);
  });

  it('every text colour in docs scope resolves and reaches 4.5:1', () => {
    expect(scanSources(scope, css, theme)).toEqual([]);
  });

  it('adrStatus badge pairs all pass', () => {
    const src = fs.readFileSync(path.join(LANDING, 'src', 'components', 'docs', 'adrStatus.ts'), 'utf8');
    const pairs = collectLiterals('adrStatus.ts', src).filter((s) => /\btext-karmyq/.test(s));
    expect(pairs).toEqual([
      'bg-karmyq-green-50 text-karmyq-green-800',
      'bg-karmyq-teal-50 text-karmyq-teal-800',
      'bg-karmyq-orange-50 text-karmyq-orange-800',
      'bg-karmyq-brown-100 text-karmyq-brown-800',
    ]);
    for (const p of pairs) expect(checkClassList(p, theme)).toEqual([]);
  });
});

describe('docs contrast: discovery proof on copies of real files', () => {
  const REAL = {
    'DocsSidebar.tsx': path.join(LANDING, 'src', 'components', 'docs', 'DocsSidebar.tsx'),
    'services-page.tsx': path.join(LANDING, 'src', 'app', 'docs', 'services', 'page.tsx'),
    'method-colors.ts': path.join(LANDING, 'src', 'components', 'docs', 'methodColors.ts'),
    'concepts-page.tsx': path.join(LANDING, 'src', 'app', 'docs', 'concepts', 'page.tsx'),
    'globals.css': GLOBALS_CSS,
  };
  let dir: string;
  const original: Record<string, string> = {};
  const BAD = 'text-karmyq-brown-400';

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'karmyq-contrast-'));
    for (const [name, src] of Object.entries(REAL)) {
      fs.copyFileSync(src, path.join(dir, name));
      original[name] = fs.readFileSync(path.join(dir, name), 'utf8');
    }
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  function scanTemp(): string[] {
    const files = ['DocsSidebar.tsx', 'services-page.tsx', 'method-colors.ts', 'concepts-page.tsx'].map((n) => ({
      label: n,
      text: fs.readFileSync(path.join(dir, n), 'utf8'),
    }));
    return scanSources(files, { label: 'globals.css', text: fs.readFileSync(path.join(dir, 'globals.css'), 'utf8') }, theme);
  }

  function inject(name: string, pattern: RegExp, replacement: string): void {
    const before = original[name];
    const after = before.replace(pattern, replacement);
    expect(after).not.toBe(before); // the injection point exists in the real source
    fs.writeFileSync(path.join(dir, name), after);
  }

  /** The injected class fails on each of the 3 docs surfaces, all reported at `file`, nothing elsewhere. */
  function expectOneClassAt(file: string): void {
    const v = scanTemp();
    expect(v).toHaveLength(SURFACES.length);
    for (const line of v) expect(line.startsWith(`${file}: ${BAD} on `)).toBe(true);
  }

  afterEach(() => {
    for (const [name, text] of Object.entries(original)) fs.writeFileSync(path.join(dir, name), text);
  });

  it('copies of the real files scan clean (baseline)', () => {
    expect(scanTemp()).toEqual([]);
  });

  it('(a) a Record map value is reported at its file', () => {
    inject('method-colors.ts', /(const methodColors: Record<string, string> = \{)/, `$1\n  ZZZ: '${BAD}',`);
    expectOneClassAt("method-colors.ts");
  });

  it('(b) the inactive ternary branch in DocsSidebar is reported at its file', () => {
    inject('DocsSidebar.tsx', /: 'text-karmyq-brown-\d+/, `: '${BAD}`);
    expectOneClassAt("DocsSidebar.tsx");
  });

  it('(c) a plain className literal is reported at its file', () => {
    inject('concepts-page.tsx', /className="heading-2 mb-2"/, `className="heading-2 mb-2 ${BAD}"`);
    expectOneClassAt("concepts-page.tsx");
  });

  it('(d) an @apply line of a .docs-prose rule is reported at the css file', () => {
    inject('globals.css', /(\.docs-prose p \{\s*@apply mb-4)/, `$1 ${BAD}`);
    expectOneClassAt("globals.css");
  });

  it('(f) a hover that changes only the background is checked against the inherited text (PR #347 review)', () => {
    inject(
      'DocsSidebar.tsx',
      /hover:text-karmyq-green-600 hover:bg-karmyq-green-50/,
      'hover:bg-karmyq-brown-700',
    );
    expect(scanTemp()).toEqual(['DocsSidebar.tsx: text-karmyq-brown-700 on hover:bg-karmyq-brown-700 = 1.00']);
  });

  it('(e) a Tailwind default-palette colour in a copy is reported as unresolvable', () => {
    inject('services-page.tsx', /(const criticalityColors: Record<string, string> = \{)/, `$1\n  zzz: 'text-gray-500',`);
    expect(scanTemp()).toEqual(['services-page.tsx: text-gray-500 unresolvable']);
  });
});
