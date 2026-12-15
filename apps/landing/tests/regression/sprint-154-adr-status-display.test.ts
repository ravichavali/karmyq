/**
 * Sprint 154 Task 5: ADR status taxonomy on the public docs data. The generator publishes the legend and the
 * per-entry qualifiers in concepts.json only; the landing helpers render from that data.
 */
import { execSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  adrStatusClasses,
  adrStatusLabel,
  adrStatusMeaning,
  adrStatusSummary,
  type StatusLegendRow,
} from '../../src/components/docs/adrStatus';

const LANDING_DIR = path.resolve(__dirname, '..', '..');
const ROOT = path.resolve(LANDING_DIR, '..', '..');
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'karmyq-s154-display-'));

interface Successor { number: string; slug: string; title: string }
interface Entry {
  slug: string; number: string; title: string; status: string; filename: string;
  statusDetail: string | null; statusPartial: boolean; statusSuccessors: Successor[];
}
let index: { statusLegend: StatusLegendRow[]; concepts: Entry[] };

beforeAll(() => {
  execSync('npm run generate-docs', { cwd: LANDING_DIR, stdio: 'pipe', env: { ...process.env, KARMYQ_DOCS_OUT_DIR: OUT } });
  index = JSON.parse(fs.readFileSync(path.join(OUT, 'concepts.json'), 'utf8'));
});
afterAll(() => fs.rmSync(OUT, { recursive: true, force: true }));

const entry = (number: string): Entry => {
  const found = index.concepts.filter((c) => c.number === number);
  expect(found).toHaveLength(1);
  return found[0];
};

describe('generator output: the status legend and the index-only fields', () => {
  it('statusLegend equals the ADR index Status Lifecycle table, in vocabulary order', () => {
    const readme = fs.readFileSync(path.join(ROOT, 'docs', 'adr', 'README.md'), 'utf8').replace(/\r\n/g, '\n');
    const section = readme.split('## Status Lifecycle')[1].split('\n## ')[0];
    // Parsed here with its own pattern on purpose: an independent oracle for the generator's adrStatusLegend.
    const rows = Array.from(section.matchAll(/^\| \*\*(\w+)\*\* \| (.+) \|$/gm)).map((m) => ({
      status: m[1].toLowerCase(), label: m[1], meaning: m[2],
    }));
    expect(index.statusLegend).toEqual(rows);
    expect(index.statusLegend.map((r) => r.status)).toEqual(['proposed', 'accepted', 'implemented', 'superseded', 'deprecated']);
    expect(index.statusLegend.find((r) => r.status === 'deprecated')).toEqual({
      status: 'deprecated', label: 'Deprecated', meaning: 'No longer relevant',
    });
  });

  // Which records are partial is corpus content, and completing one is a valid change, so no test names them. The
  // partial rule is pinned on synthetic statuses in tests/regression/sprint-154-adr-status.test.ts, and every entry
  // here is checked against its own ADR header by tests/regression/sprint-154-adr-parity.test.ts.
  it('qualifies only Implemented records as partial and resolves every successor in the index', () => {
    for (const c of index.concepts.filter((x) => x.statusPartial)) expect(c.status).toBe('implemented');
    const bySlug = new Map(index.concepts.map((c) => [c.slug, c]));
    for (const c of index.concepts) {
      for (const s of c.statusSuccessors) expect(bySlug.get(s.slug)).toMatchObject({ number: s.number, title: s.title });
    }
  });

  // Only the final facts are named: ADR-021 is superseded by ADR-022 and ADR-030, and ADR-023 is deprecated. Titles,
  // slugs and qualifier wording can still be edited, so they come from the index entries themselves.
  it('shows the plan examples, whose statuses are final: both ADR-021 successors and ADR-023 as Deprecated', () => {
    expect(entry('021').status).toBe('superseded');
    expect(entry('021').statusSuccessors).toEqual(['022', '030'].map((number) => {
      const successor = entry(number);
      return { number, slug: successor.slug, title: successor.title };
    }));
    expect(entry('023')).toMatchObject({ status: 'deprecated', statusPartial: false, statusSuccessors: [] });
  });

  it('adds the taxonomy to the index only: per-ADR files keep their exact keys', () => {
    const keys = Object.keys(JSON.parse(fs.readFileSync(path.join(OUT, 'concepts', 'adr-021-trust-path-filtering.json'), 'utf8')));
    expect(keys).toEqual(['slug', 'number', 'title', 'status', 'description', 'meta', 'plain', 'builders', 'content', 'filename']);
    expect(Object.keys(entry('021'))).toEqual([
      'slug', 'number', 'title', 'status', 'description', 'filename', 'statusDetail', 'statusPartial', 'statusSuccessors',
    ]);
  });
});

describe('landing status helpers', () => {
  const legend: StatusLegendRow[] = [
    { status: 'implemented', label: 'Implemented', meaning: 'Code shipped and deployed' },
    { status: 'superseded', label: 'Superseded', meaning: 'Replaced by a newer ADR' },
  ];

  it('labels from the legend and marks a partial qualifier in visible text', () => {
    expect(adrStatusLabel('implemented', legend)).toBe('Implemented');
    expect(adrStatusLabel('implemented', legend, true)).toBe('Implemented (partial)');
    expect(adrStatusLabel('superseded', legend)).toBe('Superseded');
  });

  it('falls back to the raw status for anything outside the legend', () => {
    expect(adrStatusLabel('frozen', legend)).toBe('frozen');
    expect(adrStatusLabel('frozen', legend, true)).toBe('frozen (partial)');
    expect(adrStatusMeaning('frozen', legend)).toBeNull();
    expect(adrStatusMeaning('superseded', legend)).toBe('Replaced by a newer ADR');
  });

  it('summarises in legend order with counts, partial counts and an other bucket', () => {
    const concepts = [
      { status: 'superseded', statusPartial: false },
      { status: 'implemented', statusPartial: true },
      { status: 'implemented', statusPartial: false },
      { status: 'frozen', statusPartial: false },
    ];
    expect(adrStatusSummary(concepts, legend)).toEqual([
      { status: 'implemented', label: 'Implemented', count: 2, partialCount: 1 },
      { status: 'superseded', label: 'Superseded', count: 1, partialCount: 0 },
      { status: 'other', label: 'other', count: 1, partialCount: 0 },
    ]);
    expect(adrStatusSummary([], legend)).toEqual([]);
  });

  it('keeps one badge colour pair per status, with a neutral pair for the rest', () => {
    expect(adrStatusClasses('superseded')).toBe(adrStatusClasses('deprecated'));
    expect(adrStatusClasses('other')).toBe(adrStatusClasses('superseded'));
  });
});
