/**
 * Sprint 151 B3 (spec D6, ADR-109): `docs/concepts/<slug>.describes.json` sidecars declare which ADRs and concepts a
 * concept page describes. Task 6 pins the dependency-free reader and its date arithmetic; Task 7 adds the graph.
 */
export {}; // a module, so its top-level names do not collide with other suites'

/* eslint-disable @typescript-eslint/no-var-requires */
const describes = require('../../scripts/lib/describes');
/* eslint-enable @typescript-eslint/no-var-requires */

const {
  REVIEW_WINDOW_MONTHS, addMonthsClamped, isOverdue, isSidecarPath, latestReviewBy, pagePathFor, parseAsOf,
  parseDescribes,
} = describes;

const VALID = { describes: ['adr:054', 'concept:trust-score'], owner: 'ravichavali', checked: '2026-12-01', review_by: '2027-06-01' };
const text = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
const iso = (date: Date) => date.toISOString().slice(0, 10);
const codes = (result: { problems: { code: string }[] }) => result.problems.map(problem => problem.code);

describe('Sprint 151 B3: the describes sidecar reader', () => {
  it('reads a valid sidecar', () => {
    const result = parseDescribes(text(VALID));
    expect(result.problems).toEqual([]);
    expect(result.sidecar).toEqual(VALID);
  });

  it('names the sidecar paths and their pages', () => {
    expect(isSidecarPath('docs/concepts/trust-score.describes.json')).toBe(true);
    expect(isSidecarPath('docs/concepts/nested/trust-score.describes.json')).toBe(false);
    expect(isSidecarPath('docs/concepts/trust-score.json')).toBe(false);
    expect(isSidecarPath('docs/guides/trust-score.describes.json')).toBe(false);
    expect(isSidecarPath('docs/concepts/.describes.json')).toBe(false);
    expect(pagePathFor('docs/concepts/trust-score.describes.json')).toBe('docs/concepts/trust-score.md');
  });

  it('rejects malformed JSON with the line of the first error, and nothing else', () => {
    const result = parseDescribes('{\n  "describes": [,\n}\n');
    expect(result.sidecar).toBeNull();
    expect(result.problems).toEqual([{ code: 'KG_DESCRIBES_JSON_INVALID', type: 'json.SYNTAX', line: 2, field: null }]);
  });

  it.each([
    ['an array', '[]\n'],
    ['null', 'null\n'],
    ['a string', '"adr:054"\n'],
  ])('rejects %s at the top level', (_label, body) => {
    expect(codes(parseDescribes(body))).toEqual(['KG_DESCRIBES_INVALID']);
    expect(parseDescribes(body).problems[0]).toMatchObject({ type: 'schema.DESCRIBES', field: null, line: null });
  });

  it('rejects unknown keys and missing keys by name', () => {
    expect(parseDescribes(text({ ...VALID, governs: ['adr:054'] })).problems)
      .toEqual([{ code: 'KG_DESCRIBES_INVALID', type: 'schema.DESCRIBES', line: null, field: 'governs' }]);
    const { owner: _owner, ...noOwner } = VALID;
    expect(parseDescribes(text(noOwner)).problems)
      .toEqual([{ code: 'KG_DESCRIBES_INVALID', type: 'schema.DESCRIBES', line: null, field: 'owner' }]);
    expect(parseDescribes(text({ ...VALID, owner: '' })).problems.map((p: { field: string }) => p.field)).toEqual(['owner']);
  });

  it.each([
    ['an empty list', []],
    ['a non-list', 'adr:054'],
    ['a duplicate target', ['adr:054', 'adr:054']],
    ['a Service target (outside PublicPage → Concept, ADR)', ['service:request-service']],
    ['an Event target', ['event:dibs_expired']],
    ['a page target', ['page:/docs/concepts/trust-score']],
    ['an ADR number with fewer than three digits', ['adr:54']],
    ['an upper-case concept slug', ['concept:Trust-Score']],
    ['a non-string', [54]],
  ])('rejects %s in describes', (_label, value) => {
    expect(parseDescribes(text({ ...VALID, describes: value })).problems.map((p: { field: string }) => p.field)).toEqual(['describes']);
  });

  it.each([
    ['a slash date', '2026/12/01'],
    ['an impossible date', '2026-02-31'],
    ['a timestamp', '2026-12-01T00:00:00Z'],
    ['a number', 20261201],
  ])('rejects %s in checked and review_by', (_label, value) => {
    expect(parseDescribes(text({ ...VALID, checked: value })).problems.map((p: { field: string }) => p.field)).toEqual(['checked']);
    expect(parseDescribes(text({ ...VALID, review_by: value })).problems.map((p: { field: string }) => p.field)).toEqual(['review_by']);
  });

  it('reports every problem, in key order', () => {
    expect(parseDescribes(text({ describes: [], owner: 1, checked: 'x', review_by: 'y', extra: true })).problems
      .map((p: { field: string }) => p.field)).toEqual(['describes', 'owner', 'checked', 'review_by', 'extra']);
  });
});

describe('Sprint 151 D6: the review window is 6 calendar months, clamped to month end', () => {
  const at = (value: string) => new Date(`${value}T00:00:00Z`);

  it('is 6 months', () => {
    expect(REVIEW_WINDOW_MONTHS).toBe(6);
  });

  it.each([
    ['2026-12-01', '2027-06-01'],
    ['2026-08-31', '2027-02-28'],
    ['2027-08-31', '2028-02-29'],
    ['2026-03-31', '2026-09-30'],
    ['2026-07-31', '2027-01-31'],
    ['2026-01-29', '2026-07-29'],
  ])('allows %s up to %s', (checked, latest) => {
    expect(iso(latestReviewBy(at(checked)))).toBe(latest);
    expect(codes(parseDescribes(text({ ...VALID, checked, review_by: latest })))).toEqual([]);
    const dayAfter = iso(new Date(at(latest).getTime() + 86400000));
    expect(parseDescribes(text({ ...VALID, checked, review_by: dayAfter })).problems)
      .toEqual([{ code: 'KG_DESCRIBES_INVALID', type: 'schema.DESCRIBES', line: null, field: 'review_by' }]);
  });

  it('adds months in UTC, whatever the local time zone', () => {
    expect(iso(addMonthsClamped(at('2026-12-31'), 2))).toBe('2027-02-28');
    expect(iso(addMonthsClamped(at('2026-12-31'), 0))).toBe('2026-12-31');
  });

  it('rejects review_by before checked, and allows the same day', () => {
    expect(parseDescribes(text({ ...VALID, checked: '2026-12-01', review_by: '2026-11-30' })).problems
      .map((p: { field: string }) => p.field)).toEqual(['review_by']);
    expect(codes(parseDescribes(text({ ...VALID, checked: '2026-12-01', review_by: '2026-12-01' })))).toEqual([]);
  });

  it('is overdue only after review_by: not the day before, not the day itself', () => {
    const sidecar = { ...VALID, review_by: '2027-06-01' };
    expect(isOverdue(sidecar, at('2027-05-31'))).toBe(false);
    expect(isOverdue(sidecar, at('2027-06-01'))).toBe(false);
    expect(isOverdue(sidecar, at('2027-06-02'))).toBe(true);
  });

  it('parses --as-of as a UTC date and defaults to today in UTC', () => {
    expect(parseAsOf('2027-06-02')).toEqual({ date: at('2027-06-02'), text: '2027-06-02' });
    expect(parseAsOf(undefined, new Date('2027-06-02T23:59:59-08:00'))).toEqual({ date: at('2027-06-03'), text: '2027-06-03' });
    expect(parseAsOf('2027-02-30')).toBeNull();
    expect(parseAsOf('tomorrow')).toBeNull();
  });
});
