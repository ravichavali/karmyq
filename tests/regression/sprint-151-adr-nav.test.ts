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
    ['the order line missing', CONVERTED.replace('\n', '\n**Nav group**: foundation\n'), ['nav order']],
    ['the group line missing', CONVERTED.replace('\n', '\n**Nav order**: 30\n'), ['nav group']],
    ['the lines below a blank line', CONVERTED.replace('\n\n', '\n\n**Nav group**: foundation\n**Nav order**: 30\n'), ['nav group', 'nav order']],
    // The order line is read where it stands (line 2, with no group line above it); the group line is not.
    ['the lines in the wrong order', CONVERTED.replace('\n', '\n**Nav order**: 30\n**Nav group**: foundation\n'), ['nav group']],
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
    expect(stripAdrNavLines(CONVERTED.replace('\n', '\n**Nav group**: foundation\n'))).toBe(CONVERTED);
    expect(stripAdrNavLines(CONVERTED.replace('\n', '\n**Nav order**: 30\n'))).toBe(CONVERTED);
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
