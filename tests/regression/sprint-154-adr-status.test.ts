import { join } from 'path';
import { readFileSync } from 'fs';
import { ROOT, scratchDirs } from './helpers/workspaces';
import { kgFixture, put, runKgInProcess, stage } from './helpers/kg-cli';

/* eslint-disable @typescript-eslint/no-var-requires */
const {
  ADR_LIFECYCLE, adrFileNumber, adrStatusLegend, adrStatusVocabulary, normalizeAdrStatus, readAdrHeaderStatus, resolveSuccessors,
} = require('../knowledge-graph/adr-status');
const { buildGraph, collectInputs } = require('../knowledge-graph/build');
const { adrReport, renderAdrReport } = require('../knowledge-graph/adrs');
/* eslint-enable @typescript-eslint/no-var-requires */

const scratch = scratchDirs();
afterAll(() => scratch.cleanup());

const adr = (number: string, status: string, extra = '') =>
  `# ADR-${number}: Title ${number}\n\n**Status**: ${status}\n**Date**: 2026-12-14\n\n## In plain words\n\nText.\n${extra}`;

describe('Sprint 154: the shared ADR status normalizer', () => {
  it('declares the lifecycle once, frozen', () => {
    expect(ADR_LIFECYCLE).toEqual(['proposed', 'accepted', 'implemented', 'superseded', 'deprecated']);
    expect(Object.isFrozen(ADR_LIFECYCLE)).toBe(true);
  });

  it('preserves base, detail and raw for the existing forms', () => {
    expect(normalizeAdrStatus('✅ **Accepted** — phase 1 of 2')).toEqual({
      base: 'accepted', detail: 'phase 1 of 2', raw: '✅ **Accepted** — phase 1 of 2', partial: false, successors: [],
    });
    expect(normalizeAdrStatus('**Partially Implemented** (phase 2 pending)')).toEqual({
      base: 'implemented', detail: '(phase 2 pending)', raw: '**Partially Implemented** (phase 2 pending)', partial: true, successors: [],
    });
    expect(normalizeAdrStatus('something-new')).toEqual({
      base: 'unknown', detail: 'something-new', raw: 'something-new', partial: false, successors: [],
    });
    expect(normalizeAdrStatus('')).toEqual({ base: 'unknown', detail: null, raw: '', partial: false, successors: [] });
  });

  it('accepts a leading check mark with its variation selector and nothing else decorative', () => {
    expect(normalizeAdrStatus('✅️ Implemented').base).toBe('implemented');
    expect(normalizeAdrStatus('→ Implemented')).toMatchObject({ base: 'unknown', detail: '→ Implemented' });
    expect(normalizeAdrStatus('\u{1F680} Implemented').base).toBe('unknown');
    expect(normalizeAdrStatus('(Implemented)').base).toBe('unknown');
  });

  it('lets only the leading word decide the base', () => {
    expect(normalizeAdrStatus('Accepted (Sprint 147 amendment Implemented)')).toMatchObject({
      base: 'accepted', detail: '(Sprint 147 amendment Implemented)',
    });
  });

  it('marks partial only for the structured qualifier', () => {
    expect(normalizeAdrStatus('Implemented (partial: the cron half)').partial).toBe(true);
    expect(normalizeAdrStatus('Implemented — partial: cron half').partial).toBe(true);
    expect(normalizeAdrStatus('Implemented (partially, pending)').partial).toBe(true);
    expect(normalizeAdrStatus('Implemented (part 1 shipped; parts 2–4 shipped)').partial).toBe(false);
    expect(normalizeAdrStatus('Implemented (Phase 1, not partial)').partial).toBe(false);
    expect(normalizeAdrStatus('Accepted (partial: x)').partial).toBe(false);
  });

  it('lists every explicit successor outside parenthesised notes, padded, in order, once', () => {
    const live = 'Superseded by ADR-022 (per-user trust-path limit, `160ca2e1`) and ADR-030 (community hop limit)';
    expect(normalizeAdrStatus(live).successors).toEqual(['022', '030']);
    expect(normalizeAdrStatus('Superseded by ADR-7 and ADR-007 (not ADR-9 (nested ADR-10))').successors).toEqual(['007']);
    expect(normalizeAdrStatus('Accepted (replaces ADR-022)').successors).toEqual([]);
  });

  it('narrows to the vocabulary argument', () => {
    const narrow = ADR_LIFECYCLE.filter((status: string) => status !== 'deprecated');
    expect(normalizeAdrStatus('Deprecated', narrow).base).toBe('unknown');
    expect(normalizeAdrStatus('Deprecated').base).toBe('deprecated');
    expect(normalizeAdrStatus('Partially implemented', ['accepted']).base).toBe('unknown');
  });

  it('reads the header status: both label forms, CRLF, first section boundary, undeclared', () => {
    expect(readAdrHeaderStatus('# T\r\n\r\n**Status:** Accepted — x\r\n## S\r\n')).toEqual({ declared: true, raw: 'Accepted — x', line: 3 });
    expect(readAdrHeaderStatus('# T\n**Status**: Implemented\n')).toEqual({ declared: true, raw: 'Implemented', line: 2 });
    expect(readAdrHeaderStatus('# T\n\n## S\n\n**Status**: Implemented\n')).toEqual({ declared: false, raw: '', line: 1 });
  });
});

describe('Sprint 154: the ontology vocabulary', () => {
  const real = readFileSync(join(ROOT, 'docs/ontology.yaml'), 'utf8');

  it('reads the real vocabulary, equal to the lifecycle', () => {
    expect(adrStatusVocabulary(real)).toEqual(ADR_LIFECYCLE);
  });

  it('rejects an unknown entry, a duplicate, an empty list and invalid YAML', () => {
    expect(() => adrStatusVocabulary('vocabularies:\n  adrStatuses:\n    - proposed\n    - bogus\n')).toThrow('unknown vocabulary entry');
    expect(() => adrStatusVocabulary('vocabularies:\n  adrStatuses:\n    - proposed\n    - proposed\n')).toThrow('unique');
    expect(() => adrStatusVocabulary('vocabularies:\n  adrStatuses: []\n')).toThrow('non-empty');
    expect(() => adrStatusVocabulary('vocabularies: [unclosed\n')).toThrow('Invalid ontology YAML');
  });
});

describe('Sprint 154: the graph and the adrs report', () => {
  function fixture(files: Record<string, string>): string {
    const root = kgFixture(prefix => scratch.make(prefix));
    for (const [name, text] of Object.entries(files)) {
      put(root, `docs/adr/${name}`, text);
      stage(root, `docs/adr/${name}`);
    }
    return root;
  }

  const graphOf = (root: string) => buildGraph(collectInputs(root));
  type GraphNode = { id: string; attributes: Record<string, unknown> };
  type GraphEdge = { from: string; type: string; to: string };

  it('projects the partial qualifier and every resolved successor onto the ADR nodes and edges', () => {
    const root = fixture({
      'ADR-001-old.md': adr('001', 'Superseded by ADR-002 and ADR-003 (ADR-004 is only mentioned)'),
      'ADR-002-two.md': adr('002', 'Implemented (partial: half shipped)'),
      'ADR-003-three.md': adr('003', 'Accepted'),
    });
    const graph = graphOf(root);
    const node = (id: string) => graph.nodes.find((n: GraphNode) => n.id === id).attributes;
    expect(node('adr:001')).toMatchObject({ status: 'superseded', statusPartial: false, statusSuccessors: ['002', '003'] });
    expect(node('adr:002')).toMatchObject({ status: 'implemented', statusPartial: true, statusSuccessors: [] });
    expect(node('adr:003')).toMatchObject({ status: 'accepted', statusPartial: false, statusSuccessors: [] });
    const supersedes = graph.edges.filter((e: GraphEdge) => e.type === 'supersedes').map((e: GraphEdge) => `${e.from}>${e.to}`).sort();
    expect(supersedes).toEqual(['adr:002>adr:001', 'adr:003>adr:001']);
  });

  it('keeps the duplicate-number files in the adrs report records, each with its own status', () => {
    const root = fixture({
      'ADR-001-a.md': adr('001', 'Accepted'),
      'ADR-002-first.md': adr('002', 'Implemented (partial: x)'),
      'ADR-002-second.md': adr('002', 'Superseded by ADR-001 and ADR-009'),
    });
    const result = runKgInProcess(root, ['adrs', '--json']);
    expect(result.status).toBe(0);
    const report = JSON.parse(result.stdout);
    expect(report.duplicates).toEqual([{ number: 2, files: ['docs/adr/ADR-002-first.md', 'docs/adr/ADR-002-second.md'] }]);
    expect(report.records).toEqual([
      { path: 'docs/adr/ADR-001-a.md', number: 1, line: 3, status: 'accepted', statusRaw: 'Accepted', statusDetail: null, statusPartial: false, statusSuccessors: [] },
      { path: 'docs/adr/ADR-002-first.md', number: 2, line: 3, status: 'implemented', statusRaw: 'Implemented (partial: x)', statusDetail: '(partial: x)', statusPartial: true, statusSuccessors: [] },
      { path: 'docs/adr/ADR-002-second.md', number: 2, line: 3, status: 'superseded', statusRaw: 'Superseded by ADR-001 and ADR-009', statusDetail: 'by ADR-001 and ADR-009', statusPartial: false, statusSuccessors: ['001'] },
    ]);
  });

  it('adds one status line to the text report and leaves the number lines as they were', () => {
    const root = fixture({ 'ADR-001-a.md': adr('001', 'Accepted'), 'ADR-002-b.md': adr('002', 'Accepted'), 'ADR-003-c.md': adr('003', 'Implemented') });
    const lines = runKgInProcess(root, ['adrs']).stdout.split('\n');
    expect(lines.slice(0, 4)).toEqual(['ADR numbers in use: 3 (001–003)', 'Highest: 003', 'Gaps: none', 'Duplicates: none']);
    expect(lines[4]).toBe('Statuses: accepted 2, implemented 1');
  });

  it('keeps adrReport pure and the number report unchanged without texts', () => {
    expect(Object.keys(adrReport(['docs/adr/ADR-001-a.md']))).toEqual(['numbers', 'highest', 'gaps', 'duplicates', 'unnumbered', 'caveat']);
    expect(renderAdrReport(adrReport([]))).not.toContain('Statuses');
  });

  it('narrows the graph to the ontology vocabulary', () => {
    const root = fixture({ 'ADR-001-a.md': adr('001', 'Deprecated') });
    const ontology = readFileSync(join(root, 'docs/ontology.yaml'), 'utf8');
    expect(graphOf(root).nodes.find((n: GraphNode) => n.id === 'adr:001').attributes.status).toBe('deprecated');
    put(root, 'docs/ontology.yaml', ontology.replace(/\n {4}- deprecated/, ''));
    const narrowed = graphOf(root).nodes.find((n: GraphNode) => n.id === 'adr:001').attributes;
    expect(narrowed).toMatchObject({ status: 'unknown', statusRaw: 'Deprecated', statusDetail: 'Deprecated' });
  });

  it('exits 1 in the operational format when the ontology cannot be read', () => {
    const root = kgFixture(prefix => scratch.make(prefix));
    put(root, 'docs/adr/ADR-001-a.md', adr('001', 'Accepted'));
    stage(root, 'docs/adr/ADR-001-a.md');
    put(root, 'docs/ontology.yaml', 'vocabularies: [unclosed\n');
    const result = runKgInProcess(root, ['adrs', '--json']);
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/^Knowledge graph failed: /);
    expect(result.stdout).toBe('');
  });
});

describe('Sprint 154: the ADR index Status Lifecycle legend parser', () => {
  const table = (rows: string[]) =>
    ['# ADRs', '', '## Status Lifecycle', '', '| Status | Meaning |', '|--------|---------|', ...rows, '', 'Trailing prose.', '', '## Index', '', '| **Other** | not a legend row |'].join('\n');
  const rows = [
    '| **Proposed** | Under discussion |',
    '| **Accepted** | Decision made |',
    '| **Implemented** | Code shipped |',
    '| **Superseded** | Replaced by a newer ADR |',
    '| **Deprecated** | No longer relevant |',
  ];

  it('returns one row per vocabulary status, in vocabulary order, with the meaning verbatim', () => {
    expect(adrStatusLegend(table(rows), ADR_LIFECYCLE)).toEqual([
      { status: 'proposed', label: 'Proposed', meaning: 'Under discussion' },
      { status: 'accepted', label: 'Accepted', meaning: 'Decision made' },
      { status: 'implemented', label: 'Implemented', meaning: 'Code shipped' },
      { status: 'superseded', label: 'Superseded', meaning: 'Replaced by a newer ADR' },
      { status: 'deprecated', label: 'Deprecated', meaning: 'No longer relevant' },
    ]);
    expect(adrStatusLegend(table([...rows].reverse()), [...ADR_LIFECYCLE].reverse()).map((row: { status: string }) => row.status))
      .toEqual([...ADR_LIFECYCLE].reverse());
  });

  it('fails clearly for a missing row, a duplicate row, an unknown status and a missing section', () => {
    expect(() => adrStatusLegend(table(rows.slice(1)), ADR_LIFECYCLE)).toThrow(/exactly one row for proposed/);
    expect(() => adrStatusLegend(table([...rows, '| **Accepted** | again |']), ADR_LIFECYCLE)).toThrow(/exactly one row for accepted/);
    expect(() => adrStatusLegend(table([...rows, '| **Frozen** | made up |']), ADR_LIFECYCLE)).toThrow(/frozen.*not in the vocabulary/);
    expect(() => adrStatusLegend('# ADRs\n\n## Index\n', ADR_LIFECYCLE)).toThrow(/Status Lifecycle/);
  });
});

describe('Sprint 154: the one successor rule and ADR file number', () => {
  const counts = new Map<number, number>([[21, 1], [22, 1], [30, 1], [31, 2], [40, 1]]);

  it('keeps only numbers carried by exactly one file, drops the ADR itself, keeps order', () => {
    expect(resolveSuccessors(['030', '022', '040'], 21, counts)).toEqual(['030', '022', '040']);
    expect(resolveSuccessors(['022', '021', '030'], 21, counts)).toEqual(['022', '030']);
    expect(resolveSuccessors(['031', '022'], 21, counts)).toEqual(['022']);
    expect(resolveSuccessors(['099', '022'], 21, counts)).toEqual(['022']);
    expect(resolveSuccessors([], 21, counts)).toEqual([]);
  });

  it('reads the number from a file base name and returns null for an unnumbered file', () => {
    expect(adrFileNumber('ADR-021-trust-path-filtering.md')).toBe(21);
    expect(adrFileNumber('ADR-7.md')).toBe(7);
    expect(adrFileNumber('ADR-021x.md')).toBeNull();
    expect(adrFileNumber('README.md')).toBeNull();
  });
});
