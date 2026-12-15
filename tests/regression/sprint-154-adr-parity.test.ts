/**
 * Sprint 154 ruling R3: the CLI (`kg adrs --json`) and the published docs index read ADR status through one
 * normalizer, so for every ADR file their status, partial flag, detail and successor numbers must agree. This runs
 * the real CLI and the real generator on this repository; `parityProblems` is the predicate, shown able to fail. The
 * knowledge graph's ADR nodes are the third reader: `graphParityProblems` compares them with the CLI records the same way.
 */
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { ROOT } from './helpers/workspaces';

/* eslint-disable @typescript-eslint/no-var-requires */
const { buildGraph, collectInputs } = require('../knowledge-graph/build');
/* eslint-enable @typescript-eslint/no-var-requires */

interface CliRecord {
  path: string; number: number | null; status: string; statusDetail: string | null; statusPartial: boolean; statusSuccessors: string[];
}
interface IndexEntry {
  filename: string; number: string; status: string; statusDetail: string | null; statusPartial: boolean;
  statusSuccessors: Array<{ number: string }>;
}

/** Every disagreement between the CLI records and the generated index, one line each. Empty means parity. */
export function parityProblems(records: CliRecord[], concepts: IndexEntry[]): string[] {
  const problems: string[] = [];
  const byFile = new Map(concepts.map(c => [c.filename, c]));
  for (const record of records) {
    const file = path.posix.basename(record.path);
    const entry = byFile.get(file);
    if (!entry) { problems.push(`${file}: in the CLI report but not in concepts.json`); continue; }
    const same = (field: string, a: unknown, b: unknown) => {
      if (JSON.stringify(a) !== JSON.stringify(b)) problems.push(`${file}: ${field} cli=${JSON.stringify(a)} concepts=${JSON.stringify(b)}`);
    };
    same('status', record.status, entry.status);
    same('statusPartial', record.statusPartial, entry.statusPartial);
    same('statusDetail', record.statusDetail, entry.statusDetail);
    same('statusSuccessors', record.statusSuccessors, entry.statusSuccessors.map(s => s.number));
  }
  const seen = new Set(records.map(r => path.posix.basename(r.path)));
  for (const entry of concepts) if (!seen.has(entry.filename)) problems.push(`${entry.filename}: in concepts.json but not in the CLI report`);
  return problems;
}

interface GraphAttributes {
  path: string; status: string; statusRaw: string; statusDetail: string | null; statusPartial: boolean; statusSuccessors: string[];
}

/**
 * Every disagreement between the CLI records and the graph's ADR nodes (matched by path), one line each. A numbered
 * record whose number is carried by several files has no node (the graph drops duplicate-numbered ADRs), and an
 * unnumbered file is never a node; neither is a disagreement.
 */
export function graphParityProblems(records: Array<CliRecord & { statusRaw: string }>, nodes: GraphAttributes[]): string[] {
  const problems: string[] = [];
  const byPath = new Map(nodes.map(n => [n.path, n]));
  const carriers = new Map<number, number>();
  for (const record of records) if (record.number !== null) carriers.set(record.number, (carriers.get(record.number) ?? 0) + 1);
  const expected = new Set<string>();
  for (const record of records) {
    if (record.number === null || carriers.get(record.number) !== 1) continue;
    expected.add(record.path);
    const node = byPath.get(record.path);
    if (!node) { problems.push(`${record.path}: in the CLI report but not a graph node`); continue; }
    const fields = ['status', 'statusRaw', 'statusDetail', 'statusPartial', 'statusSuccessors'] as const;
    for (const field of fields) {
      if (JSON.stringify(record[field]) !== JSON.stringify(node[field])) {
        problems.push(`${record.path}: ${field} cli=${JSON.stringify(record[field])} graph=${JSON.stringify(node[field])}`);
      }
    }
  }
  for (const node of nodes) if (!expected.has(node.path)) problems.push(`${node.path}: a graph node but not in the CLI report`);
  return problems;
}

describe('Sprint 154 parity predicate (fixtures)', () => {
  const record: CliRecord = { path: 'docs/adr/ADR-021-a.md', number: 21, status: 'superseded', statusDetail: 'by ADR-022', statusPartial: false, statusSuccessors: ['022'] };
  const entry: IndexEntry = { filename: 'ADR-021-a.md', number: '021', status: 'superseded', statusDetail: 'by ADR-022', statusPartial: false, statusSuccessors: [{ number: '022' }] };

  it('accepts agreement', () => {
    expect(parityProblems([record], [entry])).toEqual([]);
  });

  it('reports a synthetic disagreement in every compared field and in membership', () => {
    const drift = { ...entry, status: 'deprecated', statusPartial: true, statusDetail: null, statusSuccessors: [] };
    expect(parityProblems([record], [drift])).toEqual([
      'ADR-021-a.md: status cli="superseded" concepts="deprecated"',
      'ADR-021-a.md: statusPartial cli=false concepts=true',
      'ADR-021-a.md: statusDetail cli="by ADR-022" concepts=null',
      'ADR-021-a.md: statusSuccessors cli=["022"] concepts=[]',
    ]);
    expect(parityProblems([record], [])).toEqual([
      'ADR-021-a.md: in the CLI report but not in concepts.json',
    ]);
    expect(parityProblems([], [entry])).toEqual(['ADR-021-a.md: in concepts.json but not in the CLI report']);
  });

  it('compares an unnumbered file (number null) by file name like any other', () => {
    const unnumbered: CliRecord = { path: 'docs/adr/ADR-foo.md', number: null, status: 'accepted', statusDetail: null, statusPartial: false, statusSuccessors: [] };
    const published: IndexEntry = { filename: 'ADR-foo.md', number: '000', status: 'accepted', statusDetail: null, statusPartial: false, statusSuccessors: [] };
    expect(parityProblems([unnumbered], [published])).toEqual([]);
    expect(parityProblems([unnumbered], [{ ...published, status: 'unknown' }])).toEqual(['ADR-foo.md: status cli="accepted" concepts="unknown"']);
  });
});

describe('Sprint 154 graph parity predicate (fixtures)', () => {
  const record = { path: 'docs/adr/ADR-021-a.md', number: 21, status: 'superseded', statusRaw: 'Superseded by ADR-022', statusDetail: 'by ADR-022', statusPartial: false, statusSuccessors: ['022'] };
  const node: GraphAttributes = { path: record.path, status: 'superseded', statusRaw: 'Superseded by ADR-022', statusDetail: 'by ADR-022', statusPartial: false, statusSuccessors: ['022'] };

  it('accepts agreement, a duplicate-number pair with no node and an unnumbered file', () => {
    expect(graphParityProblems([record], [node])).toEqual([]);
    const pair = [{ ...record, path: 'docs/adr/ADR-030-a.md', number: 30 }, { ...record, path: 'docs/adr/ADR-030-b.md', number: 30 }];
    expect(graphParityProblems(pair, [])).toEqual([]);
    expect(graphParityProblems([{ ...record, number: null }], [])).toEqual([]);
  });

  it('reports a changed value in every compared field, a missing node and an extra node', () => {
    const drift = { ...node, status: 'deprecated', statusRaw: 'x', statusDetail: null, statusPartial: true, statusSuccessors: [] };
    expect(graphParityProblems([record], [drift])).toEqual([
      'docs/adr/ADR-021-a.md: status cli="superseded" graph="deprecated"',
      'docs/adr/ADR-021-a.md: statusRaw cli="Superseded by ADR-022" graph="x"',
      'docs/adr/ADR-021-a.md: statusDetail cli="by ADR-022" graph=null',
      'docs/adr/ADR-021-a.md: statusPartial cli=false graph=true',
      'docs/adr/ADR-021-a.md: statusSuccessors cli=["022"] graph=[]',
    ]);
    expect(graphParityProblems([record], [])).toEqual(['docs/adr/ADR-021-a.md: in the CLI report but not a graph node']);
    expect(graphParityProblems([], [node])).toEqual(['docs/adr/ADR-021-a.md: a graph node but not in the CLI report']);
  });
});

describe('Sprint 154: the CLI and the published index agree on every ADR in this repository', () => {
  let outDir = '';
  beforeAll(() => {
    outDir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'karmyq-adr-parity-'));
    execFileSync(process.execPath, [path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'scripts/generate-docs.ts'], {
      cwd: ROOT, stdio: 'pipe', env: { ...process.env, KARMYQ_DOCS_OUT_DIR: outDir },
    });
  }, 60000);
  afterAll(() => fs.rmSync(outDir, { recursive: true, force: true }));

  it('has no disagreement in status, partial, detail or successor numbers', () => {
    const cli = JSON.parse(execFileSync(process.execPath, ['scripts/kg-build.js', 'adrs', '--json'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }));
    const concepts: IndexEntry[] = JSON.parse(fs.readFileSync(path.join(outDir, 'concepts.json'), 'utf8')).concepts;
    expect(cli.records.length).toBeGreaterThan(100);
    expect(parityProblems(cli.records, concepts)).toEqual([]);
  }, 60000);

  it('has the graph ADR nodes agree with the CLI records in status, raw text, detail, partial and successors', () => {
    const cli = JSON.parse(execFileSync(process.execPath, ['scripts/kg-build.js', 'adrs', '--json'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }));
    const graph = buildGraph(collectInputs(ROOT));
    const nodes: GraphAttributes[] = graph.nodes.filter((n: { type: string }) => n.type === 'ADR').map((n: { attributes: GraphAttributes }) => n.attributes);
    expect(nodes.length).toBeGreaterThan(100);
    expect(graphParityProblems(cli.records, nodes)).toEqual([]);
  }, 60000);
});
