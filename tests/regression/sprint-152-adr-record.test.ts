/**
 * Sprint 152 PR A (Codex R5-1, R5-2, R6-2, R7-2): the ADR record says what the code does.
 *
 * Built from the live repository graph (`buildGraph(collectInputs(ROOT))`, as `sprint-151-adr-nav.test.ts` does).
 * Each reconciled ADR's `adr:<n>` node carries its intended full Status line and base status, its
 * `docs/adr/README.md` index row carries the same status text, and no `ADR_STATUS_INDEX_MISMATCH` names it. Each
 * finding the audit logged (spec D2) maps to an open `bug:<id>` node whose BUGS.md section names its ADR(s) and
 * Sprint 152. The status table holds exactly the A3 ledger's verified rows; the evidence for each is in the
 * Sprint 152 handoff's A3 ledger.
 */
export {}; // a module, so its top-level names do not collide with other suites'

import { readFileSync } from 'fs';
import { join } from 'path';

/* eslint-disable @typescript-eslint/no-var-requires */
const { ROOT } = require('./helpers/workspaces');
const { buildGraph, collectInputs } = require('../knowledge-graph/build');
const { parseAdrIndex } = require('../knowledge-graph/documents');
/* eslint-enable @typescript-eslint/no-var-requires */

type Node = { id: string; type: string; attributes: Record<string, unknown> };
type Diagnostic = { code: string; evidence: { path: string; line: number }[] };

// [ADR number, intended full Status line (statusRaw), intended base status]
const STATUS: [string, string, string][] = [
  ['001', 'Superseded by ADR-032 (Sprint 35 request wizard, `1841fd76`; the free-text location parser is no longer used)', 'superseded'],
  ['002', 'Implemented (in place before this record was written; amended by ADR-080)', 'implemented'],
  ['003', 'Accepted', 'accepted'],
  ['004', 'Implemented (amended by ADR-071 and ADR-101)', 'implemented'],
  ['005', 'Superseded by ADR-066 (dashboard redesigned in Sprint 34, `50879c89`, and Sprint 35, `1841fd76`)', 'superseded'],
  ['009', 'Implemented (partial: expiry and deletion since `62424be7`, v5.1.0; match and session limits not built; amended by ADR-069)', 'implemented'],
  ['010', 'Implemented (amended by ADR-102)', 'implemented'],
  ['011', 'Implemented', 'implemented'],
  ['012', 'Implemented', 'implemented'],
  ['013', 'Implemented', 'implemented'],
  ['021', 'Superseded by ADR-022 (per-user trust-path limit, `160ca2e1`) and ADR-030 (community hop limit)', 'superseded'],
  ['022', 'Implemented (backend, `160ca2e1`, 2026-02-12)', 'implemented'],
  ['023', 'Deprecated (never built; the demo runs on one host)', 'deprecated'],
  ['027', 'Superseded by ADR-028 (multi-stage Dockerfiles since `2f088353`, 2026-01-20)', 'superseded'],
  ['028', 'Implemented (`4f716025`, 2026-01-23)', 'implemented'],
  ['030', 'Implemented (Phase 1, `35b0ff63`, 2026-02-02)', 'implemented'],
  ['031', 'Implemented (backend, `160ca2e1`, 2026-02-12)', 'implemented'],
  ['032', 'Implemented (partial: Phases 1 and 2, `483ae889` and `e15ef5fc`; Phases 3 and 4 not built)', 'implemented'],
  ['036', 'Implemented (`ba634616`, 2026-02-25)', 'implemented'],
  ['041', 'Implemented (`89d2cbe2`, 2026-02-27)', 'implemented'],
  ['053', 'Implemented (Sprint 64, `b637e7dc`, v9.40.0; amended by ADR-066)', 'implemented'],
  ['073', 'Implemented (Sprint 93, `1c843da6`, v11.2.0)', 'implemented'],
  ['074', 'Implemented (partial: shared helpers and middleware, Sprint 94, `4d3e7f20`; the direct-route sweep stays out of scope)', 'implemented'],
  ['075', 'Implemented (Sprint 95, `bceb0343`, v11.4.0)', 'implemented'],
  ['076', 'Implemented (Sprint 96, `9fb3308a`, v11.5.0; review access Sprint 103, `124caea3`)', 'implemented'],
  ['078', 'Implemented (Sprint 100, `4c2af914`, v11.9.0)', 'implemented'],
  ['083', 'Implemented (Sprint 115, `e7880f00`, v11.22.0)', 'implemented'],
  ['084', 'Implemented (Sprint 116 PR A, `89ccf4d7`)', 'implemented'],
  ['095', 'Implemented (Sprint 125, `f1197a17`)', 'implemented'],
  ['096', 'Implemented (Sprint 126, `9083a79a`)', 'implemented'],
  ['098', 'Implemented (Sprint 131, #257 `96ffa619`, v11.64.0)', 'implemented'],
  ['102', 'Implemented (Sprint 134 PR K v11.100.0 `dd585016`, deployed 2026-10-27, CI/CD 40441255956); Sprint 147 amendment Implemented (#344 `d00212f8`, v11.120.0, deployed 2026-12-02)', 'implemented'],
  ['103', 'Implemented (Sprint 140 PR A, #334 `24bed69b`, v11.113.0, deployed 2026-11-11)', 'implemented'],
  ['106', 'Implemented (Sprint 144, v11.117.0; deployed 2026-11-23); Sprint 147 amendment Implemented (#344 `d00212f8`, v11.120.0, deployed 2026-12-02)', 'implemented'],
  ['108', 'Implemented (Sprint 150, #350 `ee0840f`, v11.124.0, deployed 2026-12-11, CI/CD 48679812325)', 'implemented'],
  ['109', 'Implemented (Sprint 151, #351 `a39ae1f`, v11.125.0, deployed 2026-12-11, CI/CD 48801928499)', 'implemented'],
];

// [finding, BUG id, ADRs its section must name, severity, area]; filled in Task A5 before BUGS.md is edited.
const BUGS: [string, string, string[], string, string][] = [
  ['ADR-003 database isolation claim', 'BUG-116', ['ADR-003'], 'medium', 'security'],
  ['ADR-019 inviter shown to any signed-in user', 'BUG-117', ['ADR-019'], 'medium', 'community'],
  ['ADR-011 and ADR-044 half-life setting not read', 'BUG-118', ['ADR-011', 'ADR-044'], 'low', 'reputation'],
  ['ADR-058 fusion bond carry lost', 'BUG-119', ['ADR-058'], 'low', 'community'],
];

const graph = buildGraph(collectInputs(ROOT));
const nodes = new Map<string, Node>(graph.nodes.map((node: Node) => [node.id, node]));
const index = parseAdrIndex(readFileSync(join(ROOT, 'docs/adr/README.md'), 'utf8'));
const bugsText = readFileSync(join(ROOT, 'docs/BUGS.md'), 'utf8');

function bugSection(id: string): string {
  const lines = bugsText.split(/\r?\n/);
  const start = lines.findIndex(line => new RegExp(`^##\\s+${id}\\b`).test(line));
  if (start < 0) return '';
  const rest = lines.slice(start + 1);
  const end = rest.findIndex(line => /^##\s+BUG-\d+\b/.test(line));
  return [lines[start], ...(end < 0 ? rest : rest.slice(0, end))].join('\n');
}

describe('Sprint 152 PR A: ADR statuses match the evidence', () => {
  it('holds one row per ADR, with no duplicates', () => {
    const ids = STATUS.map(([n]) => n);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBe(36);
  });

  it.each(STATUS)('ADR-%s has the intended Status line', (n, statusRaw, status) => {
    const node = nodes.get(`adr:${n}`);
    expect(node).toBeDefined();
    expect(node!.attributes.statusRaw).toBe(statusRaw);
    expect(node!.attributes.status).toBe(status);
  });

  it.each(STATUS)('ADR-%s has the same status in the README index', (n, statusRaw) => {
    const row = index.get(n);
    expect(row).toBeDefined();
    expect(row.statusRaw).toBe(statusRaw);
  });

  it('reports no status mismatch between an ADR and its index row for any reconciled ADR', () => {
    const files = new Set(STATUS.map(([n]) => n));
    const named = (graph.diagnostics as Diagnostic[])
      .filter(d => d.code === 'ADR_STATUS_INDEX_MISMATCH')
      .flatMap(d => d.evidence.map(e => /ADR-(\d+)/.exec(e.path)?.[1]))
      .filter((n): n is string => Boolean(n) && files.has(n!));
    expect(named).toEqual([]);
  });
});

// Sprint 153 fixed BUG-117 (ADR-111); Sprint 155 fixed BUG-118 and BUG-119 (ADR-112). BUG-116 stays open.
const FIXED_LATER: Record<string, RegExp> = { 'BUG-117': /\bfixed in Sprint 153\b/i, 'BUG-118': /\bfixed in Sprint 155\b/i, 'BUG-119': /\bfixed in Sprint 155\b/i };

describe('Sprint 152 PR A: each audit finding is a bug record, open unless a later sprint fixed it', () => {
  const rows = BUGS.length ? BUGS : [['none', 'none', [], 'none', 'none'] as [string, string, string[], string, string]];
  it.each(rows)('%s maps to %s', (finding, id, adrs, severity, area) => {
    expect(BUGS.length).toBe(4);
    const node = nodes.get(`bug:${id}`);
    expect(node).toBeDefined();
    expect(node!.attributes.severity).toBe(severity);
    expect(node!.attributes.area).toBe(area);
    expect(String(node!.attributes.statusRaw)).toMatch(FIXED_LATER[id] ?? /\bopen\b/i);
    const section = bugSection(id);
    for (const adr of adrs) expect(section).toContain(adr);
    expect(section).toContain('Sprint 152');
  });
});
