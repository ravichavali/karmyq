// Sprint 152 PR B (ADR-110): the demo link file `docs/demo/curated-stories.demonstrates.json`. Task B3 tests the reader;
// Task B7 adds the graph edges, the DEMONSTRATES_* warnings and `kg demos`.
const { parseDemonstrates } = require('../../scripts/lib/demonstrates') as {
  parseDemonstrates(text: string): {
    links: null | { stories: { key: string; line: number; targets: { value: string; line: number }[] }[]; owner: string; checked: string; review_by: string };
    problems: { code: string; type: string; line: number | null; field: string | null }[];
  };
};

const VALID = {
  stories: {
    'onehop.maria': ['concept:trust-network', 'adr:035'],
    'privacy.ordinary': ['concept:privacy'],
  },
  owner: 'ravichavali',
  checked: '2026-12-11',
  review_by: '2027-06-11',
};
const text = (value: unknown) => JSON.stringify(value, null, 2);
const fields = (overrides: Record<string, unknown>) => parseDemonstrates(text({ ...VALID, ...overrides })).problems.map(p => p.field);

describe('Sprint 152 B3 demo link reader', () => {
  test('a valid file parses with a line for each story and target', () => {
    const { links, problems } = parseDemonstrates(text(VALID));
    expect(problems).toEqual([]);
    expect(links!.stories).toEqual([
      { key: 'onehop.maria', line: 3, targets: [{ value: 'concept:trust-network', line: 4 }, { value: 'adr:035', line: 5 }] },
      { key: 'privacy.ordinary', line: 7, targets: [{ value: 'concept:privacy', line: 8 }] },
    ]);
  });

  test.each([
    ['an empty target list', { 'onehop.maria': [] }],
    ['a duplicate target', { 'onehop.maria': ['adr:035', 'adr:035'] }],
    ['a target of the wrong type', { 'onehop.maria': ['service:request-service'] }],
    ['a malformed story key', { 'One Hop': ['adr:035'] }],
    ['a non-array value', { 'onehop.maria': 'adr:035' }],
  ])('stories with %s are rejected', (_name, stories) => {
    expect(fields({ stories })).toEqual(['stories']);
  });

  test('an empty stories map is rejected; one story is enough', () => {
    expect(fields({ stories: {} })).toEqual(['stories']);
    expect(fields({ stories: { 'skills.visible': ['adr:035'] } })).toEqual([]);
  });

  test('owner and the review window are checked as in a link file', () => {
    expect(fields({ owner: '' })).toEqual(['owner']);
    expect(fields({ review_by: '2027-06-12' })).toEqual(['review_by']);
  });

  test('an unknown key is the fixed label only; invalid JSON reports its line', () => {
    const result = parseDemonstrates(text({ ...VALID, private_note: 'x' }));
    expect(result.problems).toEqual([{ code: 'KG_DEMONSTRATES_INVALID', type: 'schema.DEMONSTRATES', line: 14, field: 'unknown-key' }]);
    expect(JSON.stringify(result)).not.toContain('private_note');
    expect(parseDemonstrates('{\n  "stories": {,\n}').problems)
      .toEqual([{ code: 'KG_DEMONSTRATES_JSON_INVALID', type: 'json.SYNTAX', line: 2, field: null }]);
  });
});
