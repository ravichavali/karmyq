import { existsSync } from 'fs';
import { join } from 'path';
import { scratchDirs } from './helpers/workspaces';
import { adrFixture, adrText as adr, put, runKgBothEnvironments, runKgInProcess, stage, subprocessIt } from './helpers/kg-cli';

/* eslint-disable @typescript-eslint/no-var-requires */
const { BLOCKING_CODES } = require('../knowledge-graph/cli');
const { buildGraph, collectInputs } = require('../knowledge-graph/build');
/* eslint-enable @typescript-eslint/no-var-requires */

const scratch = scratchDirs();
afterAll(() => scratch.cleanup());

// The fixture repository has no commit: staged files only, so nothing here can read Git history.
const fixture = (files: Record<string, string>, untracked: Record<string, string> = {}) =>
  adrFixture(prefix => scratch.make(prefix), files, untracked);

const blocking = (stderr: string) => stderr.split('\n').filter(Boolean);
const failed = (code: string, location: string) => `Knowledge graph check failed: ${code} ${location}`;

type BlockingCase = [name: string, files: Record<string, string>, stderrLines: string[], stdoutHas: string[]];
type AdvisoryCase = [name: string, files: Record<string, string>, untracked: Record<string, string>, stdoutHas: string[]];

describe('Sprint 154: kg check blocks on an ADR header status that is missing or unknown', () => {
  it('names the blocking codes once', () => {
    expect([...BLOCKING_CODES].sort()).toEqual(['ADR_STATUS_HEADER_MISSING', 'ADR_STATUS_UNKNOWN']);
  });

  // Each case runs with and without GITHUB_ACTIONS (the two must differ only by annotation lines), exits 1, and prints
  // exactly these stderr lines.
  it.each<BlockingCase>([
    ['an unknown status, naming file and status line',
      { 'ADR-001-a.md': adr('001', 'Accepted'), 'ADR-002-b.md': adr('002', 'Retired') },
      [failed('ADR_STATUS_UNKNOWN', 'docs/adr/ADR-002-b.md:3')],
      ['WARNING ADR_STATUS_UNKNOWN ADR-002 header status is not a lifecycle status (docs/adr/ADR-002-b.md:3)']],
    ['a missing header, naming file and title line',
      { 'ADR-001-a.md': adr('001', null) },
      [failed('ADR_STATUS_HEADER_MISSING', 'docs/adr/ADR-001-a.md:1')],
      ['WARNING ADR_STATUS_HEADER_MISSING ADR-001 has no status in its header (docs/adr/ADR-001-a.md:1)']],
    // Validation precedes deduplication, so either member of a duplicate-number pair is named.
    ['one unknown member of a duplicate pair',
      { 'ADR-005-a.md': adr('005', 'Accepted'), 'ADR-005-b.md': adr('005', 'Retired') },
      [failed('ADR_STATUS_UNKNOWN', 'docs/adr/ADR-005-b.md:3')],
      ['WARNING ADR_NUMBER_DUPLICATE']],
    ['one missing member of a duplicate pair',
      { 'ADR-005-a.md': adr('005', null), 'ADR-005-b.md': adr('005', 'Accepted') },
      [failed('ADR_STATUS_HEADER_MISSING', 'docs/adr/ADR-005-a.md:1')],
      []],
    // Diagnostics are ordered by code, then path (build.js), so the order is the graph's, not the file order.
    ['both members of a duplicate pair',
      { 'ADR-005-a.md': adr('005', 'Retired'), 'ADR-005-b.md': adr('005', null) },
      [failed('ADR_STATUS_HEADER_MISSING', 'docs/adr/ADR-005-b.md:1'), failed('ADR_STATUS_UNKNOWN', 'docs/adr/ADR-005-a.md:3')],
      []],
    ['a tracked ADR file with no number and no status, at the title line',
      { 'ADR-001-a.md': adr('001', 'Accepted'), 'ADR-foo.md': '# ADR foo\n\nNo header here.\n' },
      [failed('ADR_STATUS_HEADER_MISSING', 'docs/adr/ADR-foo.md:1')],
      []],
    ['a tracked ADR file with no number and an unknown status, at the status line',
      { 'ADR-001-a.md': adr('001', 'Accepted'), 'ADR-foo.md': '# ADR foo\n\n**Status**: Retired\n' },
      [failed('ADR_STATUS_UNKNOWN', 'docs/adr/ADR-foo.md:3')],
      []],
  ])('exits 1 for %s', (_name, files, stderrLines, stdoutHas) => {
    const result = runKgBothEnvironments(fixture(files), ['check']);
    expect(result.status).toBe(1);
    expect(blocking(result.stderr)).toEqual(stderrLines);
    for (const text of stdoutHas) expect(result.stdout).toContain(text);
  });

  it.each<AdvisoryCase>([
    ['valid qualified headers',
      {
        'ADR-001-a.md': adr('001', 'Implemented (partial: the cron half)'),
        'ADR-002-b.md': adr('002', '✅ Implemented — shipped'),
        'ADR-003-c.md': adr('003', 'Superseded by ADR-001 and ADR-002'),
      }, {}, []],
    ['a valid tracked ADR file with no number',
      { 'ADR-foo.md': '# ADR foo\n\n**Status**: Accepted\n' }, {}, []],
    ['an index mismatch alone (every other finding stays advisory)',
      {
        'README.md': '- [ADR-009: Wrong status](ADR-009-present.md) — **Implemented**\n',
        'ADR-009-present.md': adr('009', 'Accepted'),
      }, {}, ['WARNING ADR_STATUS_INDEX_MISMATCH']],
    ['an untracked header-less ADR on disk',
      { 'ADR-001-a.md': adr('001', 'Accepted') }, { 'ADR-002-disk.md': adr('002', null) }, ['WARNING ADR_DISK_ONLY']],
  ])('exits 0 with empty stderr for %s', (_name, files, untracked, stdoutHas) => {
    const result = runKgBothEnvironments(fixture(files, untracked), ['check']);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).not.toMatch(/ADR_STATUS_(UNKNOWN|HEADER_MISSING)/);
    for (const text of stdoutHas) expect(result.stdout).toContain(text);
  });

  it('does not block build: a bad tracked header exits 0 and writes the graph', () => {
    const root = fixture({ 'ADR-001-a.md': adr('001', 'Retired'), 'ADR-002-b.md': adr('002', null) });
    const result = runKgBothEnvironments(root, ['build']);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toContain('WARNING ADR_STATUS_UNKNOWN');
    expect(result.stdout).toContain('WARNING ADR_STATUS_HEADER_MISSING');
    expect(existsSync(join(root, 'docs/generated/knowledge-graph/graph.json'))).toBe(true);
  });

  it('reports each blocking finding once, not once per source of the check', () => {
    const root = fixture({ 'ADR-001-a.md': adr('001', 'Retired') });
    const result = runKgInProcess(root, ['check']);
    expect(result.stdout.split('\n').filter(line => line.startsWith('WARNING ADR_STATUS_UNKNOWN'))).toHaveLength(1);
  });

  it('emits one ::error annotation per blocking finding under GITHUB_ACTIONS, besides the warning annotations', () => {
    const root = fixture({ 'ADR-001-a.md': adr('001', 'Retired'), 'ADR-002-b.md': adr('002', null) });
    const result = runKgInProcess(root, ['check'], { GITHUB_ACTIONS: 'true' });
    expect(result.status).toBe(1);
    const errors = result.stdout.split('\n').filter(line => line.startsWith('::error'));
    expect(errors).toEqual([
      '::error file=docs/adr/ADR-002-b.md,line=1::ADR_STATUS_HEADER_MISSING ADR-002 has no status in its header',
      '::error file=docs/adr/ADR-001-a.md,line=3::ADR_STATUS_UNKNOWN ADR-001 header status is not a lifecycle status',
    ]);
    expect(result.stdout).toMatch(/^::warning file=docs\/adr\/ADR-00[12]-[ab]\.md,line=\d::ADR_STATUS_/m);
    expect(runKgInProcess(root, ['check'], {}).stdout).not.toContain('::error');
  });

  it('adds no resolved self successor to a status or a supersedes edge', () => {
    const root = fixture({
      'ADR-001-a.md': adr('001', 'Superseded by ADR-001 and ADR-002'),
      'ADR-002-b.md': adr('002', 'Accepted'),
    });
    const graph = buildGraph(collectInputs(root));
    const node = graph.nodes.find((n: { id: string }) => n.id === 'adr:001');
    expect(node.attributes.statusSuccessors).toEqual(['002']);
    const edges = graph.edges.filter((e: { type: string }) => e.type === 'supersedes').map((e: { from: string; to: string }) => `${e.from}>${e.to}`);
    expect(edges).toEqual(['adr:002>adr:001']);
  });

  subprocessIt('exits 1 through the real launcher for a bad header and 0 once it is fixed', 2, run => {
    const root = fixture({ 'ADR-001-a.md': adr('001', 'Retired') });
    const bad = run(root, ['check']);
    expect(bad.status).toBe(1);
    expect(blocking(bad.stderr)).toEqual(['Knowledge graph check failed: ADR_STATUS_UNKNOWN docs/adr/ADR-001-a.md:3']);
    put(root, 'docs/adr/ADR-001-a.md', adr('001', 'Deprecated'));
    stage(root, 'docs/adr/ADR-001-a.md');
    const good = run(root, ['check']);
    expect(good.status).toBe(0);
    expect(good.stderr).toBe('');
  });
});
