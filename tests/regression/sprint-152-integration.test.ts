// Sprint 152 PR B integration (Task B4, Codex R4-3): one scratch repository with an ADR, its tracked link file naming a
// path and a symbol, a service it governs and a product file importing the symbol, run through the CLI. B5 and B8 add
// their cases here, failing first.
export {}; // a module, so its top-level names do not collide with other suites'

/* eslint-disable @typescript-eslint/no-var-requires */
const { kgFixture, put, runKgBothEnvironments, runKgInProcess, stage } = require('./helpers/kg-cli');
const { scratchDirs } = require('./helpers/workspaces');
const fs = require('fs');
const pathModule = require('path');
/* eslint-enable @typescript-eslint/no-var-requires */

const scratch = scratchDirs();
afterAll(() => scratch.cleanup());

const LINK = 'docs/adr/ADR-001-request-parser.realizes.json';
const PARSER = 'apps/frontend/src/lib/requestParser.ts';
const PAGE = 'apps/frontend/src/app/page.tsx';

function repository(): string {
  const root = kgFixture(scratch.make);
  const files: Record<string, string> = {
    'docs/adr/ADR-001-request-parser.md': '# ADR-001: Request parser\n\n**Status**: Accepted\n',
    [LINK]: `${JSON.stringify({
      paths: ['apps/frontend/src/lib/'],
      symbols: [{ path: PARSER, name: 'parseRequestDescription' }],
      governs: ['service:one-service'],
      owner: 'ravichavali', checked: '2026-12-11', review_by: '2027-06-11',
    }, null, 2)}\n`,
    [PARSER]: 'export function parseRequestDescription(text: string) { return text; }\n',
    [PAGE]: "import { parseRequestDescription } from '@/lib/requestParser';\nimport React from 'react';\nexport default parseRequestDescription;\n",
    'apps/frontend/tsconfig.json': JSON.stringify({ compilerOptions: { paths: { '@/*': ['./src/*'] } } }),
  };
  for (const [path, body] of Object.entries(files)) put(root, path, body);
  stage(root, ...Object.keys(files));
  return root;
}
const graphFile = (root: string) => JSON.parse(fs.readFileSync(pathModule.join(root, 'docs/generated/knowledge-graph/graph.json'), 'utf8'));

describe('Sprint 152 integration: link files', () => {
  test('kg build gives the realized-in and governs edges; deleting the import gives ADR_SYMBOL_UNREFERENCED', () => {
    const root = repository();
    const built = runKgBothEnvironments(root, ['build']);
    expect(built.status).toBe(0);
    const edges = graphFile(root).edges.filter((edge: { from: string }) => edge.from === 'adr:001')
      .map((edge: { type: string; to: string }) => `${edge.type} ${edge.to}`);
    expect(edges).toEqual(['governs service:one-service', 'realized-in path:apps/frontend/src/lib/']);
    expect(built.stdout).not.toContain('ADR_SYMBOL');

    put(root, PAGE, "import React from 'react';\nexport default React;\n");
    stage(root, PAGE);
    const after = runKgInProcess(root, ['check']);
    expect(after.status).toBe(0);
    expect(after.stdout).toContain(`WARNING ADR_SYMBOL_UNREFERENCED ADR-001 names parseRequestDescription in ${PARSER}; no static import found in product code (${LINK}:8)\n`);
  });

  test('two builds write identical graph bytes', () => {
    const root = repository();
    expect(runKgInProcess(root, ['build']).status).toBe(0);
    const first = fs.readFileSync(pathModule.join(root, 'docs/generated/knowledge-graph/graph.json'));
    expect(runKgInProcess(root, ['build']).status).toBe(0);
    expect(fs.readFileSync(pathModule.join(root, 'docs/generated/knowledge-graph/graph.json')).equals(first)).toBe(true);
  });
});

describe('Sprint 152 integration: impact (Task B5)', () => {
  test('kg impact on the declared path lists the ADR and its governed service', () => {
    const result = runKgInProcess(repository(), ['impact', PARSER]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(`  adr:001 via realizes (start)\n`);
    expect(result.stdout).toContain(`adr:001 → governs → service:one-service (${LINK}:12)`);
  });
});

describe('Sprint 152 kg check --verbose (Codex R2-7)', () => {
  const { parseGraphArgs, USAGE } = require('../knowledge-graph/cli');

  test.each([
    [['check'], false, null],
    [['build'], false, null],
    [['check', '--verbose'], true, null],
    [['check', '--as-of', '2027-01-02', '--verbose'], true, '2027-01-02'],
    [['check', '--verbose', '--as-of', '2027-01-02'], true, '2027-01-02'],
    [['build', '--as-of', '2027-01-02'], false, '2027-01-02'],
  ])('accepts %j', (argv, verbose, asOf) => {
    const parsed = parseGraphArgs(argv);
    expect(parsed).not.toBeNull();
    expect(parsed.verbose).toBe(verbose);
    if (asOf) expect(parsed.asOf.text).toBe(asOf);
  });

  test.each([
    [['build', '--verbose']],
    [['check', '--verbose', '--verbose']],
    [['check', '--quiet']],
    [['check', '--as-of']],
    [['check', '--as-of', '2027-01-02', '--as-of', '2027-01-03']],
    [['check', '--verbose', '2027-01-02']],
  ])('rejects %j', argv => {
    expect(parseGraphArgs(argv)).toBeNull();
  });

  test('the usage text names the flag', () => {
    expect(USAGE).toContain('check [--as-of YYYY-MM-DD] [--verbose]');
  });

  test('without --verbose the output has no scan line; with it, the scan cost and each coverage note', () => {
    const root = repository();
    const plain = runKgInProcess(root, ['check']);
    const verbose = runKgInProcess(root, ['check', '--verbose']);
    expect(plain.stdout).not.toMatch(/Symbol scan/);
    expect(plain.stdout).toContain('realizes: 1 coverage note (kg check --verbose lists it)\n');
    expect(verbose.stdout).toMatch(/^Symbol scan: 2 files parsed in \d+ ms$/m);
    expect(verbose.stdout).toContain(`  coverage note: external-package ${PAGE}\n`);
    const strip = (text: string) => text.split('\n').filter(line => !/^Symbol scan:|^ {2}coverage note:/.test(line)).join('\n');
    expect(strip(verbose.stdout)).toBe(plain.stdout);
  });

  test('a tree with no symbols prints that nothing was scanned', () => {
    const root = kgFixture(scratch.make);
    expect(runKgInProcess(root, ['check', '--verbose']).stdout).toContain('Symbol scan: no link file names a symbol\n');
  });
});

describe('Sprint 152 integration: feedback:check and link file reviews (Task B8)', () => {
  /* eslint-disable @typescript-eslint/no-var-requires */
  const { FEEDBACK_MODULES, runFeedback } = require('./helpers/feedback-cli');
  const { ROOT } = require('./helpers/workspaces');
  const { execFileSync } = require('child_process');
  /* eslint-enable @typescript-eslint/no-var-requires */

  test('in the same scratch repo, feedback:check with a staged change to the declared path prints the ADR line and exits 0', () => {
    const root = repository();
    for (const file of FEEDBACK_MODULES) put(root, file, fs.readFileSync(pathModule.join(ROOT, file), 'utf8'));
    stage(root, ...FEEDBACK_MODULES);
    execFileSync('git', ['-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '--quiet', '--no-verify', '-m', 'fixture'], { cwd: root });
    put(root, PARSER, 'export function parseRequestDescription(text: string) { return text.trim(); }\n');
    stage(root, PARSER);
    expect(runFeedback(root, ['--as-of', '2027-06-11'])).toContain(
      `ADR-001 describes this code; check it still holds: ${PARSER} changed (${LINK})`);
  }, 40000);

  test('kg check lists a link file past review_by as overdue, never a failure; due on the date is not overdue (AC7)', () => {
    const root = repository();
    const due = runKgInProcess(root, ['check', '--as-of', '2027-06-11']);
    expect(due.status).toBe(0);
    expect(due.stdout).toContain('ADR link file reviews as of 2027-06-11: 0 overdue\n');
    const late = runKgBothEnvironments(root, ['check', '--as-of', '2027-06-12']);
    expect(late.status).toBe(0);
    expect(late.stdout).toContain('ADR link file reviews as of 2027-06-12: 1 overdue\n' +
      `WARNING ADR_REALIZES_REVIEW_OVERDUE ADR-001's link file was due for review by 2027-06-11 (${LINK}:1)\n`);
    // Like describes reviews, computed against --as-of outside the graph: graph.json is the same on both dates.
    expect(runKgInProcess(root, ['build', '--as-of', '2027-06-11']).status).toBe(0);
    const before = fs.readFileSync(pathModule.join(root, 'docs/generated/knowledge-graph/graph.json'), 'utf8');
    expect(runKgInProcess(root, ['build', '--as-of', '2027-06-12']).status).toBe(0);
    expect(fs.readFileSync(pathModule.join(root, 'docs/generated/knowledge-graph/graph.json'), 'utf8')).toBe(before);
  });
});
