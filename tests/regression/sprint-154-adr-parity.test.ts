/**
 * Sprint 154 ruling R3: the CLI (`kg adrs --json`) and the published docs index read ADR status through one
 * normalizer, so for every ADR file their status, partial flag, detail and successor numbers must agree. This runs
 * the real CLI and the real generator on this repository; `parityProblems` is the predicate, shown able to fail.
 */
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { ROOT } from './helpers/workspaces';

interface CliRecord {
  path: string; number: number; status: string; statusDetail: string | null; statusPartial: boolean; statusSuccessors: string[];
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
});
