import { existsSync } from 'fs';
import { join } from 'path';
import { scratchDirs } from './helpers/workspaces';
import { kgFixture, put, runKgBothEnvironments, runKgInProcess, stage, subprocessIt } from './helpers/kg-cli';

/* eslint-disable @typescript-eslint/no-var-requires */
const { BLOCKING_CODES } = require('../knowledge-graph/cli');
const { buildGraph, collectInputs } = require('../knowledge-graph/build');
/* eslint-enable @typescript-eslint/no-var-requires */

const scratch = scratchDirs();
afterAll(() => scratch.cleanup());

const adr = (number: string, status: string | null) =>
  `# ADR-${number}: Title ${number}\n\n${status === null ? '' : `**Status**: ${status}\n`}**Date**: 2026-12-14\n\n## In plain words\n\nText.\n`;

// The fixture repository has no commit: staged files only, so nothing here can read Git history.
function fixture(files: Record<string, string>, untracked: Record<string, string> = {}): string {
  const root = kgFixture(prefix => scratch.make(prefix));
  for (const [name, text] of Object.entries(files)) {
    put(root, `docs/adr/${name}`, text);
    stage(root, `docs/adr/${name}`);
  }
  for (const [name, text] of Object.entries(untracked)) put(root, `docs/adr/${name}`, text);
  return root;
}

const blocking = (stderr: string) => stderr.split('\n').filter(Boolean);

describe('Sprint 154: kg check blocks on an ADR header status that is missing or unknown', () => {
  it('names the blocking codes once', () => {
    expect([...BLOCKING_CODES].sort()).toEqual(['ADR_STATUS_HEADER_MISSING', 'ADR_STATUS_UNKNOWN']);
  });

  it('exits 0 with empty stderr for valid qualified headers', () => {
    const root = fixture({
      'ADR-001-a.md': adr('001', 'Implemented (partial: the cron half)'),
      'ADR-002-b.md': adr('002', '✅ Implemented — shipped'),
      'ADR-003-c.md': adr('003', 'Superseded by ADR-001 and ADR-002'),
    });
    const result = runKgBothEnvironments(root, ['check']);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).not.toMatch(/ADR_STATUS_(UNKNOWN|HEADER_MISSING)/);
  });

  it('exits 1 naming file and status line for an unknown status', () => {
    const root = fixture({ 'ADR-001-a.md': adr('001', 'Accepted'), 'ADR-002-b.md': adr('002', 'Retired') });
    const result = runKgBothEnvironments(root, ['check']);
    expect(result.status).toBe(1);
    expect(blocking(result.stderr)).toEqual(['Knowledge graph check failed: ADR_STATUS_UNKNOWN docs/adr/ADR-002-b.md:3']);
    expect(result.stdout).toContain('WARNING ADR_STATUS_UNKNOWN ADR-002 header status is not a lifecycle status (docs/adr/ADR-002-b.md:3)');
  });

  it('exits 1 naming file and title line for a missing header', () => {
    const root = fixture({ 'ADR-001-a.md': adr('001', null) });
    const result = runKgBothEnvironments(root, ['check']);
    expect(result.status).toBe(1);
    expect(blocking(result.stderr)).toEqual(['Knowledge graph check failed: ADR_STATUS_HEADER_MISSING docs/adr/ADR-001-a.md:1']);
    expect(result.stdout).toContain('WARNING ADR_STATUS_HEADER_MISSING ADR-001 has no status in its header (docs/adr/ADR-001-a.md:1)');
  });

  it('validates before deduplication: one bad member of a duplicate pair is named, both bad are both named', () => {
    const one = fixture({ 'ADR-005-a.md': adr('005', 'Accepted'), 'ADR-005-b.md': adr('005', 'Retired') });
    const first = runKgBothEnvironments(one, ['check']);
    expect(first.status).toBe(1);
    expect(blocking(first.stderr)).toEqual(['Knowledge graph check failed: ADR_STATUS_UNKNOWN docs/adr/ADR-005-b.md:3']);
    expect(first.stdout).toContain('WARNING ADR_NUMBER_DUPLICATE');

    const missing = fixture({ 'ADR-005-a.md': adr('005', null), 'ADR-005-b.md': adr('005', 'Accepted') });
    const second = runKgBothEnvironments(missing, ['check']);
    expect(second.status).toBe(1);
    expect(blocking(second.stderr)).toEqual(['Knowledge graph check failed: ADR_STATUS_HEADER_MISSING docs/adr/ADR-005-a.md:1']);

    const both = fixture({ 'ADR-005-a.md': adr('005', 'Retired'), 'ADR-005-b.md': adr('005', null) });
    const third = runKgBothEnvironments(both, ['check']);
    expect(third.status).toBe(1);
    expect(blocking(third.stderr)).toEqual([
      // Diagnostics are ordered by code, then path (build.js), so the order is the graph's, not the file order.
      'Knowledge graph check failed: ADR_STATUS_HEADER_MISSING docs/adr/ADR-005-b.md:1',
      'Knowledge graph check failed: ADR_STATUS_UNKNOWN docs/adr/ADR-005-a.md:3',
    ]);
  });

  it('validates a tracked ADR file that has no number: a missing status at the title line, an unknown one at the status line', () => {
    const missing = fixture({ 'ADR-001-a.md': adr('001', 'Accepted'), 'ADR-foo.md': '# ADR foo\n\nNo header here.\n' });
    const first = runKgBothEnvironments(missing, ['check']);
    expect(first.status).toBe(1);
    expect(blocking(first.stderr)).toEqual(['Knowledge graph check failed: ADR_STATUS_HEADER_MISSING docs/adr/ADR-foo.md:1']);

    const unknown = fixture({ 'ADR-001-a.md': adr('001', 'Accepted'), 'ADR-foo.md': '# ADR foo\n\n**Status**: Retired\n' });
    const second = runKgBothEnvironments(unknown, ['check']);
    expect(second.status).toBe(1);
    expect(blocking(second.stderr)).toEqual(['Knowledge graph check failed: ADR_STATUS_UNKNOWN docs/adr/ADR-foo.md:3']);

    const valid = fixture({ 'ADR-foo.md': '# ADR foo\n\n**Status**: Accepted\n' });
    const third = runKgBothEnvironments(valid, ['check']);
    expect(third.status).toBe(0);
    expect(third.stderr).toBe('');
  });

  it('keeps every other finding advisory: an index mismatch alone exits 0', () => {
    const root = fixture({
      'README.md': '- [ADR-009: Wrong status](ADR-009-present.md) — **Implemented**\n',
      'ADR-009-present.md': adr('009', 'Accepted'),
    });
    const result = runKgBothEnvironments(root, ['check']);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toContain('WARNING ADR_STATUS_INDEX_MISMATCH');
  });

  it('leaves an untracked header-less ADR on disk advisory', () => {
    const root = fixture({ 'ADR-001-a.md': adr('001', 'Accepted') }, { 'ADR-002-disk.md': adr('002', null) });
    const result = runKgBothEnvironments(root, ['check']);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toContain('WARNING ADR_DISK_ONLY');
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
