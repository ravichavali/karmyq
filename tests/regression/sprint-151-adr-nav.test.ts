/**
 * Sprint 151 B5 (ADR-109): ADR navigation comes from two lines under each ADR's H1, `**Nav group**:` and
 * `**Nav order**:`, and from `docs/adr/nav-groups.json`. Task 6 pins the contract on fixture ADRs; Task 10 adds the
 * live ADRs, the derived menu and the published output.
 */
export {}; // a module, so its top-level names do not collide with other suites'

/* eslint-disable @typescript-eslint/no-var-requires */
const { deriveAdrNavigation, parseNavGroups, readAdrNav, stripAdrNavLines, validateAdrNav } = require('../../scripts/lib/adr-nav');
/* eslint-enable @typescript-eslint/no-var-requires */

type Problem = { code: string; path: string | null; line: number | null; field: string | null };

const GROUPS = { groups: [{ key: 'foundation', label: '— Foundation —' }, { key: 'infrastructure', label: '— Infrastructure —' }] };
const groupsText = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
const groups = parseNavGroups(groupsText(GROUPS)).groups;

const CONVERTED = [
  '# ADR-120: Converted decision',
  '',
  '**Status**: Accepted',
  '**Date**: 2026-12-11',
  '',
  '## In plain words',
  '',
  'Plain words.',
  '',
  '## Context',
  '',
  'Context.',
  '',
].join('\n');
const UNCONVERTED = '# ADR-121: Unconverted decision\n\n**Status**: Accepted\n\n## Context\n\nOld style.\n';
const withNav = (text: string, group: string, order: string, eol = '\n') => {
  const [h1, ...rest] = text.split(eol);
  return [h1, `**Nav group**: ${group}`, `**Nav order**: ${order}`, ...rest].join(eol);
};
const adr = (number: number, group: string, order: string, base = CONVERTED) => ({
  path: `docs/adr/ADR-${number}-fixture.md`,
  slug: `adr-${number}-fixture`,
  text: withNav(base.replace('ADR-120', `ADR-${number}`), group, order),
});
const codes = (problems: Problem[]) => problems.map(problem => `${problem.code} ${problem.path ?? '-'}:${problem.line ?? '-'} ${problem.field ?? '-'}`);

// Insert `lines` right after the first `marker` (the first line break, or the first blank line). A deliberate single
// insertion, written with indexOf so it does not read as an incomplete global replace.
function insertAfter(text: string, marker: string, lines: string): string {
  const at = text.indexOf(marker) + marker.length;
  return `${text.slice(0, at)}${lines}${text.slice(at)}`;
}

describe('Sprint 151 B5: nav-groups.json', () => {
  it('reads keys, labels and order', () => {
    expect(parseNavGroups(groupsText(GROUPS))).toEqual({ groups: GROUPS.groups, problems: [] });
  });

  it('reports malformed JSON with its line', () => {
    expect(parseNavGroups('{\n  "groups": [,\n}\n')).toEqual({
      groups: null,
      problems: [{ code: 'KG_ADR_NAV_GROUPS_INVALID', type: 'json.SYNTAX', path: 'docs/adr/nav-groups.json', line: 2, field: null }],
    });
  });

  it.each([
    ['a non-object', []],
    ['no groups', {}],
    ['an empty list', { groups: [] }],
    ['an unknown top-level key', { groups: GROUPS.groups, order: [] }],
    ['a duplicate key', { groups: [GROUPS.groups[0], { key: 'foundation', label: 'Other' }] }],
    ['a duplicate label', { groups: [GROUPS.groups[0], { key: 'other', label: '— Foundation —' }] }],
    ['a key that is not lower-case kebab', { groups: [{ key: 'Foundation', label: 'x' }] }],
    ['an empty label', { groups: [{ key: 'foundation', label: '' }] }],
    ['an unknown group field', { groups: [{ key: 'foundation', label: 'x', order: 1 }] }],
    ['a non-object group', { groups: ['foundation'] }],
  ])('rejects %s', (_label, value) => {
    const result = parseNavGroups(groupsText(value));
    expect(result.groups).toBeNull();
    expect(result.problems.length).toBeGreaterThan(0);
    for (const problem of result.problems) {
      expect(problem).toMatchObject({ code: 'KG_ADR_NAV_GROUPS_INVALID', type: 'schema.ADR_NAV', path: 'docs/adr/nav-groups.json', line: null });
    }
  });
});

describe('Sprint 151 B5: the two navigation lines', () => {
  it('reads the group and order directly under the H1', () => {
    expect(readAdrNav(withNav(CONVERTED, 'foundation', '30'))).toEqual({ group: 'foundation', order: 30, problems: [] });
    const crlf = CONVERTED.split('\n').join('\r\n');
    expect(readAdrNav(withNav(crlf, 'foundation', '30', '\r\n'))).toEqual({ group: 'foundation', order: 30, problems: [] });
  });

  it.each([
    ['both lines missing', CONVERTED, ['nav group', 'nav order']],
    ['the order line missing', insertAfter(CONVERTED, '\n', '**Nav group**: foundation\n'), ['nav order']],
    ['the group line missing', insertAfter(CONVERTED, '\n', '**Nav order**: 30\n'), ['nav group']],
    ['the lines below a blank line', insertAfter(CONVERTED, '\n\n', '**Nav group**: foundation\n**Nav order**: 30\n'), ['nav group', 'nav order']],
    // The order line is read where it stands (line 2, with no group line above it); the group line is not.
    ['the lines in the wrong order', insertAfter(CONVERTED, '\n', '**Nav order**: 30\n**Nav group**: foundation\n'), ['nav group']],
    ['no H1 on the first line', `\n${withNav(CONVERTED, 'foundation', '30')}`, ['nav group', 'nav order']],
  ])('names a missing line: %s', (_label, text, fields) => {
    const result = readAdrNav(text);
    expect(result.problems.map((p: Problem) => `${p.code} ${p.field}`)).toEqual(fields.map(field => `ADR_NAV_MISSING ${field}`));
  });

  it.each(['0', '-1', '1.5', '01', '', ' 3', '3 ', 'ten', '1e2'])('rejects nav order %j', order => {
    const result = readAdrNav(withNav(CONVERTED, 'foundation', order));
    expect(result.problems.map((p: Problem) => `${p.code} ${p.field}`)).toEqual(['ADR_NAV_ORDER_INVALID nav order']);
    expect(result.problems[0].line).toBe(3);
  });
});

describe('Sprint 151 B5: stripAdrNavLines', () => {
  it.each([
    ['a converted ADR', CONVERTED],
    ['an unconverted ADR', UNCONVERTED],
  ])('restores the exact bytes of %s', (_label, text) => {
    expect(stripAdrNavLines(withNav(text, 'foundation', '30'))).toBe(text);
  });

  it('restores CRLF files byte for byte', () => {
    const crlf = CONVERTED.split('\n').join('\r\n');
    expect(stripAdrNavLines(withNav(crlf, 'foundation', '30', '\r\n'))).toBe(crlf);
  });

  it('leaves a file without the lines, and lines anywhere else, unchanged', () => {
    expect(stripAdrNavLines(CONVERTED)).toBe(CONVERTED);
    const elsewhere = CONVERTED.replace('Plain words.', '**Nav group**: foundation\n**Nav order**: 30');
    expect(stripAdrNavLines(elsewhere)).toBe(elsewhere);
    const tags = '# ADR-024: Tags\n\n**Status**: Accepted\n**Tags**: #demo #testing #automation\n';
    expect(stripAdrNavLines(withNav(tags, 'foundation', '30'))).toBe(tags);
  });

  it('removes each navigation line under the H1, even when only one is present', () => {
    expect(stripAdrNavLines(insertAfter(CONVERTED, '\n', '**Nav group**: foundation\n'))).toBe(CONVERTED);
    expect(stripAdrNavLines(insertAfter(CONVERTED, '\n', '**Nav order**: 30\n'))).toBe(CONVERTED);
  });

  it('keeps a one-line file without a final newline', () => {
    expect(stripAdrNavLines('# ADR-122: Short\n**Nav group**: foundation\n**Nav order**: 30')).toBe('# ADR-122: Short\n');
    expect(stripAdrNavLines('# ADR-122: Short')).toBe('# ADR-122: Short');
  });
});

describe('Sprint 151 B5: validation and derived navigation', () => {
  it('derives groups in nav-groups order and ADRs in nav order', () => {
    const adrs = [adr(130, 'infrastructure', '20'), adr(131, 'foundation', '20'), adr(132, 'infrastructure', '5'), adr(133, 'foundation', '10')];
    expect(validateAdrNav(groups, adrs)).toEqual([]);
    expect(deriveAdrNavigation(groups, adrs)).toEqual([
      { key: 'foundation', label: '— Foundation —', slugs: ['adr-133-fixture', 'adr-131-fixture'] },
      { key: 'infrastructure', label: '— Infrastructure —', slugs: ['adr-132-fixture', 'adr-130-fixture'] },
    ]);
  });

  it('orders by the number, not the text, of nav order', () => {
    const adrs = [adr(140, 'foundation', '100'), adr(141, 'foundation', '20'), adr(142, 'foundation', '3')];
    expect(deriveAdrNavigation(groups, adrs)[0].slugs).toEqual(['adr-142-fixture', 'adr-141-fixture', 'adr-140-fixture']);
  });

  it('leaves out a group with no ADRs', () => {
    expect(deriveAdrNavigation(groups, [adr(150, 'infrastructure', '10')]).map((g: { key: string }) => g.key)).toEqual(['infrastructure']);
  });

  it('names an unknown group, a duplicate order within a group, a missing line and an invalid order', () => {
    const adrs = [
      adr(160, 'foundation', '10'),
      adr(161, 'foundation', '10'),
      adr(162, 'infrastructure', '10'),
      adr(163, 'trust', '20'),
      { path: 'docs/adr/ADR-164-fixture.md', slug: 'adr-164-fixture', text: CONVERTED },
      adr(165, 'foundation', 'x'),
    ];
    expect(codes(validateAdrNav(groups, adrs))).toEqual([
      'ADR_NAV_ORDER_DUPLICATE docs/adr/ADR-161-fixture.md:3 nav order',
      'ADR_NAV_GROUP_UNKNOWN docs/adr/ADR-163-fixture.md:2 nav group',
      'ADR_NAV_MISSING docs/adr/ADR-164-fixture.md:- nav group',
      'ADR_NAV_MISSING docs/adr/ADR-164-fixture.md:- nav order',
      'ADR_NAV_ORDER_INVALID docs/adr/ADR-165-fixture.md:3 nav order',
    ]);
    expect(() => deriveAdrNavigation(groups, adrs)).toThrow('ADR navigation is invalid: 5 problems; first: ADR_NAV_ORDER_DUPLICATE docs/adr/ADR-161-fixture.md:3');
  });

  it('reports a duplicate order once per later ADR, after the first in path order', () => {
    const adrs = [adr(172, 'foundation', '10'), adr(170, 'foundation', '10'), adr(171, 'foundation', '10')];
    expect(codes(validateAdrNav(groups, adrs))).toEqual([
      'ADR_NAV_ORDER_DUPLICATE docs/adr/ADR-171-fixture.md:3 nav order',
      'ADR_NAV_ORDER_DUPLICATE docs/adr/ADR-172-fixture.md:3 nav order',
    ]);
  });
});

// ─── Task 10: the live ADRs, the generator and the graph ─────────────────────────────────────────────────────────────

/* eslint-disable @typescript-eslint/no-var-requires */
const fs = require('fs');
const os = require('os');
const pathModule = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { ROOT, scratchDirs } = require('./helpers/workspaces');
const { kgFixture, put, stage } = require('./helpers/kg-cli');
const { listSources } = require('../knowledge-graph/io');
const { buildGraph, collectInputs } = require('../knowledge-graph/build');
const { main: kgMain } = require('../knowledge-graph/cli');
const { buildAdrPage, deriveAdrGroups, splitAdr } = require('../../scripts/generate-docs');
const NAV_BASELINE = require('../fixtures/sprint-151/adr-nav-baseline.json');
const JSON_BASELINE = require('../fixtures/sprint-151/adr-json-baseline.json');
/* eslint-enable @typescript-eslint/no-var-requires */

type Group = { key?: string; label: string; slugs: string[] };
const ADR_109 = 'adr-109-knowledge-graph-impact-and-page-freshness';
// Sprint 152 B11: ADR-110 (Nav order 3) lists first in Infrastructure, above ADR-109 (Nav order 5).
const ADR_110 = 'adr-110-adr-and-demo-links-to-code';
// Sprint 153: ADR-111 (Nav order 320) lists last in Trust & Reputation, after ADR-086 (Nav order 310).
const ADR_111 = 'adr-111-member-data-disclosure';
const ADR_112 = 'adr-112-community-decay-settings';
// Sprint 157: ADR-113 (Nav order 320) lists last in Infrastructure, after ADR-098 (Nav order 310).
const ADR_113 = 'adr-113-android-emergency-drill-release-exclusion';
// Sprint 158: ADR-114 (Nav order 330) lists after ADR-113.
const ADR_114 = 'adr-114-community-emergency-radio-mode';
// Sprint 164: ADR-115 (Nav order 200) lists last in Foundation.
const ADR_115 = 'adr-115-account-email-and-signing-out-everywhere';
const NAV_TEXT = /Nav group|Nav order/;

describe('Sprint 151 B5: the live ADR menu', () => {
  const expected = (NAV_BASELINE.groups as Group[]).map(group => ({
    label: group.label,
    slugs: group.label === '— Infrastructure —' ? [ADR_110, ADR_109, ...group.slugs, ADR_113, ADR_114]
      : group.label === '— Trust & Reputation —' ? [...group.slugs, ADR_111, ADR_112]
      : group.label === '— Foundation —' ? [...group.slugs, ADR_115]
      : group.slugs,
  }));
  const live = () => (deriveAdrGroups() as Group[]).map(({ label, slugs }) => ({ label, slugs }));

  it('equals the ee0840f4 menu plus ADR-110 then ADR-109 first in Infrastructure, ADR-113 then ADR-114 last in Infrastructure, ADR-111 then ADR-112 last in Trust & Reputation, and ADR-115 last in Foundation', () => {
    expect(live()).toEqual(expected);
    const infrastructure = live().find(group => group.label === '— Infrastructure —')!;
    expect(infrastructure.slugs.slice(0, 3)).toEqual([ADR_110, ADR_109, 'adr-108-repository-knowledge-graph']);
    expect(infrastructure.slugs.slice(-3)).toEqual(['adr-098-trusted-proxy-and-rate-limit-keys', ADR_113, ADR_114]);
    const trust = live().find(group => group.label === '— Trust & Reputation —')!;
    expect(trust.slugs.slice(-3)).toEqual(['adr-086-scale-answers-one-question-per-zoom-level', ADR_111, ADR_112]);
  });

  it('has teeth: ordering Foundation by ADR number does not match the baseline', () => {
    const foundation = live()[0].slugs;
    expect([...foundation].sort()).not.toEqual(foundation);
    expect(foundation.slice(0, 3)).toEqual(['adr-107-plain-language-decision-records', 'adr-004-microservices-event-driven', 'adr-010-jwt-multi-community-auth']);
  });

  it('puts every tracked ADR in exactly one group', () => {
    const slugs = live().flatMap(group => group.slugs);
    const files = fs.readdirSync(pathModule.join(ROOT, 'docs', 'adr')).filter((f: string) => /^ADR-\d+-.*\.md$/.test(f));
    expect(new Set(slugs).size).toBe(slugs.length);
    expect([...slugs].sort()).toEqual(files.map((f: string) => f.replace(/\.md$/, '').toLowerCase()).sort());
  });

  it('keeps the two lines directly under every H1, and ADR-024 keeps its Tags line', () => {
    for (const file of fs.readdirSync(pathModule.join(ROOT, 'docs', 'adr')).filter((f: string) => /^ADR-\d+-.*\.md$/.test(f))) {
      const lines = fs.readFileSync(pathModule.join(ROOT, 'docs', 'adr', file), 'utf8').split('\n');
      expect([file, /^# /.test(lines[0]), /^\*\*Nav group\*\*: /.test(lines[1]), /^\*\*Nav order\*\*: /.test(lines[2]), lines[3]]).toEqual([file, true, true, true, '']);
    }
    const adr024 = fs.readFileSync(pathModule.join(ROOT, 'docs', 'adr', 'ADR-024-synthetic-user-simulation.md'), 'utf8');
    expect(adr024).toContain('**Tags**: #demo #testing #automation\n');
  });
});

describe('Sprint 151 B5: published ADR pages', () => {
  const scratch = scratchDirs();
  afterAll(() => scratch.cleanup());
  let outDir = '';
  const sha = (file: string) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  const generated = (name: string) => pathModule.join(outDir, 'concepts', name);

  beforeAll(() => {
    // Generate into a scratch directory inside the OS temp directory, the only override the generator accepts.
    outDir = fs.mkdtempSync(pathModule.join(fs.realpathSync(os.tmpdir()), 'karmyq-adr-nav-'));
    execFileSync(process.execPath, [pathModule.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'scripts/generate-docs.ts'], {
      cwd: ROOT, stdio: 'pipe', env: { ...process.env, KARMYQ_DOCS_OUT_DIR: outDir },
    });
  }, 60000);
  afterAll(() => fs.rmSync(outDir, { recursive: true, force: true }));

  it('writes every existing ADR byte for byte as the committed baseline records, except ADR-108', () => {
    const differing = Object.entries(JSON_BASELINE.files as Record<string, string>)
      .filter(([name, hash]) => !fs.existsSync(generated(name)) || sha(generated(name)) !== hash)
      .map(([name]) => name);
    expect(differing.filter(name => name !== 'adr-108-repository-knowledge-graph.json')).toEqual([]);
    expect(sha(generated('adr-107-plain-language-decision-records.json'))).toBe(JSON_BASELINE.files['adr-107-plain-language-decision-records.json']);
    expect(Object.keys(JSON_BASELINE.files)).toHaveLength(106);
  });

  it('publishes ADR-109 and no navigation line in any field of any ADR page', () => {
    const names = fs.readdirSync(pathModule.join(outDir, 'concepts')).filter((n: string) => /^adr-.*\.json$/.test(n));
    expect(names).toContain(`${ADR_109}.json`);
    for (const name of names) {
      const page = JSON.parse(fs.readFileSync(generated(name), 'utf8'));
      for (const field of ['description', 'meta', 'plain', 'builders', 'content']) {
        expect([name, field, NAV_TEXT.test(String(page[field]))]).toEqual([name, field, false]);
      }
    }
  });

  it('keeps ADR-024 Tags line on its page', () => {
    const page = JSON.parse(fs.readFileSync(generated('adr-024-synthetic-user-simulation.json'), 'utf8'));
    expect(page.meta).toContain('**Tags**: #demo #testing #automation');
    expect(page.content).toContain('**Tags**: #demo #testing #automation');
  });

  it('keeps meta null for a synthetic unconverted ADR, with no navigation text anywhere', () => {
    const raw = withNav(UNCONVERTED, 'foundation', '10');
    const page = buildAdrPage(raw, 'ADR-121-unconverted-decision.md', (markdown: string) => markdown);
    expect(page.meta).toBeNull();
    expect(page.plain).toBeNull();
    expect(page.content).toBe(UNCONVERTED);
    expect(page).toEqual({
      slug: 'adr-121-unconverted-decision', number: '121', title: 'ADR-121: Unconverted decision', status: 'accepted',
      description: splitAdr(UNCONVERTED).description, meta: null, plain: null, builders: splitAdr(UNCONVERTED).builders,
      content: UNCONVERTED, filename: 'ADR-121-unconverted-decision.md',
    });
    expect(NAV_TEXT.test(JSON.stringify(page))).toBe(false);
  });

  it('strips the lines before the description, so a description never starts with them', () => {
    const raw = withNav(CONVERTED, 'foundation', '10');
    expect(buildAdrPage(raw, 'ADR-120-converted-decision.md', (markdown: string) => markdown))
      .toEqual(buildAdrPage(CONVERTED, 'ADR-120-converted-decision.md', (markdown: string) => markdown));
  });
});

describe('Sprint 151 B5: the graph reads nav-groups.json and validates the lines', () => {
  const scratch = scratchDirs();
  afterAll(() => scratch.cleanup());
  const GROUPS_TEXT = groupsText(GROUPS);
  const ADR_A = withNav('# ADR-054: Trust\n\n**Status**: Accepted\n', 'foundation', '10');
  const ADR_B = withNav('# ADR-055: Scale\n\n**Status**: Accepted\n', 'infrastructure', '10');
  const output = (slug: string, content: string) => JSON.stringify({ slug, title: slug, content }, null, 2);

  function fixture({ groupsFile = GROUPS_TEXT as string | null, a = ADR_A, b = ADR_B, published = 'stripped' } = {}): string {
    const root = kgFixture(scratch.make);
    for (const [file, slug, text] of [['ADR-054-trust.md', 'adr-054-trust', a], ['ADR-055-scale.md', 'adr-055-scale', b]]) {
      put(root, `docs/adr/${file}`, text);
      put(root, `apps/landing/src/data/docs/concepts/${slug}.json`, output(slug, published === 'stripped' ? stripAdrNavLines(text) : text));
      stage(root, `docs/adr/${file}`, `apps/landing/src/data/docs/concepts/${slug}.json`);
    }
    if (groupsFile !== null) {
      put(root, 'docs/adr/nav-groups.json', groupsFile);
      stage(root, 'docs/adr/nav-groups.json');
    }
    return root;
  }

  function run(root: string, args: string[]) {
    let stdout = '';
    let stderr = '';
    const status = kgMain(args, {
      rootDir: root, env: {},
      stdout: { write: (chunk: string) => { stdout += chunk; return true; } },
      stderr: { write: (chunk: string) => { stderr += chunk; return true; } },
    });
    return { status, stdout, stderr };
  }
  const stale = (root: string) => buildGraph(collectInputs(root)).diagnostics
    .filter((d: { code: string }) => d.code === 'PUBLIC_OUTPUT_STALE').map((d: { evidence: { path: string }[] }) => d.evidence[0].path);

  it('lists docs/adr/nav-groups.json as a source when it is tracked', () => {
    expect(listSources('.', ['docs/adr/nav-groups.json', 'docs/adr/other.json', 'docs/adr/ADR-001-x.md', 'docs/nav-groups.json']))
      .toEqual(['docs/adr/ADR-001-x.md', 'docs/adr/nav-groups.json']);
  });

  it('compares published ADR content with the lines stripped, so current output is not stale', () => {
    expect(stale(fixture())).toEqual([]);
  });

  it('reports output that still shows the lines as stale', () => {
    expect(stale(fixture({ published: 'raw' }))).toEqual([
      'apps/landing/src/data/docs/concepts/adr-054-trust.json',
      'apps/landing/src/data/docs/concepts/adr-055-scale.json',
    ]);
  });

  it('keeps ADR evidence on the original lines, two below the H1 for the Status', () => {
    const graph = buildGraph(collectInputs(fixture()));
    const node = graph.nodes.find((n: { id: string }) => n.id === 'adr:054');
    expect(node.attributes.status).toBe('accepted');
    expect(JSON.stringify(node.evidence)).toContain('"line":5');
  });

  it('accepts a repository with neither the groups file nor any navigation line (a pre-B5 tree)', () => {
    const root = fixture({ groupsFile: null, a: stripAdrNavLines(ADR_A), b: stripAdrNavLines(ADR_B) });
    expect(run(root, ['check']).status).toBe(0);
  });

  const failures: Array<[string, Parameters<typeof fixture>[0], string]> = [
    ['an ADR without the lines', { a: stripAdrNavLines(ADR_A) }, 'KG_ADR_NAV_MISSING docs/adr/ADR-054-trust.md:- (schema.ADR_NAV)'],
    ['an unknown group', { b: withNav('# ADR-055: Scale\n\n**Status**: Accepted\n', 'trust', '10') }, 'KG_ADR_NAV_GROUP_UNKNOWN docs/adr/ADR-055-scale.md:2 (schema.ADR_NAV)'],
    ['an invalid order', { a: withNav('# ADR-054: Trust\n\n**Status**: Accepted\n', 'foundation', '07') }, 'KG_ADR_NAV_ORDER_INVALID docs/adr/ADR-054-trust.md:3 (schema.ADR_NAV)'],
    ['a duplicate order in one group', { b: withNav('# ADR-055: Scale\n\n**Status**: Accepted\n', 'foundation', '10') }, 'KG_ADR_NAV_ORDER_DUPLICATE docs/adr/ADR-055-scale.md:3 (schema.ADR_NAV)'],
    ['lines with no groups file', { groupsFile: null }, 'KG_ADR_NAV_GROUPS_MISSING docs/adr/nav-groups.json:- (input.MISSING)'],
    ['a malformed groups file', { groupsFile: '{\n  "groups": [\n' }, 'KG_ADR_NAV_GROUPS_INVALID docs/adr/nav-groups.json:3 (json.SYNTAX)'],
    ['a groups file with an unknown key', { groupsFile: groupsText({ ...GROUPS, extra: 1 }) }, 'KG_ADR_NAV_GROUPS_INVALID docs/adr/nav-groups.json:- (schema.ADR_NAV)'],
  ];
  it.each(failures)('fails kg check with exit 1 for %s, naming only code, path, line and type', (_name, options, line) => {
    const result = run(fixture(options), ['check']);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe(`Knowledge graph failed: ${line}\n`);
  });
});
