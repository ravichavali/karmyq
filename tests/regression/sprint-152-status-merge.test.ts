// Sprint 152 PR B, Task B6 (spec B5, proposal P2; AC8, AC12; Codex R1-8, R2-10, R3-6): the ADR status lead. Fixture Git
// repositories with commits dated relative to the as-of date; the lead is printed by `kg check`, never stored.
export {}; // a module, so its top-level names do not collide with other suites'

/* eslint-disable @typescript-eslint/no-var-requires */
const { execFileSync } = require('child_process');
const fs = require('fs');
const pathModule = require('path');
const { kgFixture, put, runKgInProcess, stage } = require('./helpers/kg-cli');
const { scratchDirs } = require('./helpers/workspaces');
const { readFirstParentLog, sprintNumbers } = require('../knowledge-graph/status-merge');
/* eslint-enable @typescript-eslint/no-var-requires */

const scratch = scratchDirs();
afterAll(() => scratch.cleanup());

const AS_OF = '2027-01-31';
const DAY = 24 * 60 * 60 * 1000;
const dateBefore = (days: number) => new Date(Date.parse(`${AS_OF}T12:00:00Z`) - days * DAY).toISOString();

function git(root: string, args: string[], date?: string) {
  return execFileSync('git', args, {
    cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env, GIT_AUTHOR_NAME: 'Fixture', GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
      GIT_COMMITTER_NAME: 'Fixture', GIT_COMMITTER_EMAIL: 'fixture@example.invalid',
      ...(date ? { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : {}),
    },
  });
}

function commit(root: string, subject: string, days: number) {
  put(root, `notes/${subject.replace(/[^A-Za-z0-9]/g, '_')}.txt`, subject);
  git(root, ['add', '-A']);
  git(root, ['commit', '--quiet', '-m', subject], dateBefore(days));
}

const ADR_PATH = 'docs/adr/ADR-081-thing.md';
function repository(status = 'Accepted', sprint: string | null = '110 (research) → 111 (implementation)'): string {
  const root = kgFixture(scratch.make);
  put(root, ADR_PATH, `# ADR-081: Thing\n\n**Status**: ${status}\n${sprint === null ? '' : `**Sprint**: ${sprint}\n`}`);
  stage(root, ADR_PATH);
  git(root, ['commit', '--quiet', '-m', 'Initial'], dateBefore(60));
  return root;
}
const check = (root: string) => runKgInProcess(root, ['check', '--as-of', AS_OF]);
const leadLines = (root: string) => check(root).stdout.split('\n').filter((line: string) => line.includes('ADR_STATUS_SHIP_LEAD'));
const shaOf = (root: string, ref = 'HEAD') => git(root, ['rev-parse', '--short', ref]).trim();

describe('Sprint 152 B6 sprint numbers come from the **Sprint**: line only', () => {
  test.each([
    ['110 (research) → 111 (implementation)', [110, 111]],
    ['104 (research) → implemented in 105', [104, 105]],
    ['133 — PR Q (BUG-060 regression)', [133]],
    ['151 (Knowledge graph B)', [151]],
    ['140 -> 141, PR #352, ADR-109, 2026-12-11', [140, 141]],
    ['v11.125.0 shipped in 150', [150]],
    // Code review, PR B: a number inside a parenthesised note is prose, and a range names every sprint in it.
    ['149 (PR A built the mechanism and converted twelve records; PR B converted the other 92)', [149]],
    ['144 (BUG-103, with 2 follow-ups (see 145))', [144]],
    ['45-46', [45, 46]],
    ['45–47 (three sprints)', [45, 46, 47]],
    ['12-99', [12, 99]],
  ])('%s', (line, expected) => {
    expect(sprintNumbers(`# ADR-001: X\n\n**Status**: Accepted\n**Sprint**: ${line}\n\n## Context\n\nSprint 999.\n`)).toEqual(expected);
  });

  test('no **Sprint**: line, or one in a later section, gives none', () => {
    expect(sprintNumbers('# ADR-001: X\n\n**Status**: Accepted\n\nSprint 110 in prose.\n')).toEqual([]);
    expect(sprintNumbers('# ADR-001: X\n\n## Context\n\n**Sprint**: 110\n')).toEqual([]);
  });
});

describe('Sprint 152 B6 ADR_STATUS_SHIP_LEAD (AC8)', () => {
  test('an ordinary merge commit naming the ADR 15 days before --as-of: a lead naming the adr-id rule', () => {
    const root = repository();
    git(root, ['checkout', '--quiet', '-b', 'topic']);
    commit(root, 'Topic work', 16);
    git(root, ['checkout', '--quiet', '-']);
    git(root, ['merge', '--quiet', '--no-ff', '-m', 'Merge ADR-081 work', 'topic'], dateBefore(15));
    expect(leadLines(root)).toEqual([
      `WARNING ADR_STATUS_SHIP_LEAD ADR-081 is Accepted; ${shaOf(root)} (adr-id): a commit subject names ADR-081 15 days ago; ` +
      `check whether it shipped (${ADR_PATH}:3)`,
    ]);
  });

  test('a squash-merge subject naming the ADR and a PR number: same', () => {
    const root = repository();
    commit(root, 'Thing: build it per ADR-081 (#412)', 15);
    expect(leadLines(root)).toHaveLength(1);
  });

  test('13 or 14 days: no lead', () => {
    const thirteen = repository();
    commit(thirteen, 'ADR-081 thing', 13);
    expect(leadLines(thirteen)).toEqual([]);
    const fourteen = repository();
    commit(fourteen, 'ADR-081 thing', 14);
    expect(leadLines(fourteen)).toEqual([]);
  });

  test.each(['Implemented', 'Superseded by ADR-090', 'Deprecated'])('a %s ADR: no lead', status => {
    const root = repository(status);
    commit(root, 'ADR-081 thing', 20);
    expect(leadLines(root)).toEqual([]);
  });

  test('a Proposed ADR gets a lead too', () => {
    const root = repository('Proposed');
    commit(root, 'ADR-081 thing', 20);
    expect(leadLines(root)[0]).toContain('ADR-081 is Proposed;');
  });

  test('a subject naming the ADR\'s sprint with a PR number and no ADR id: the sprint-pr wording (Codex R2-10)', () => {
    const root = repository();
    commit(root, 'Sprint 111: knowledge graph (#350)', 20);
    expect(leadLines(root)).toEqual([
      `WARNING ADR_STATUS_SHIP_LEAD ADR-081 is Accepted; ${shaOf(root)} (sprint-pr): a commit subject names Sprint 111, this ` +
      `ADR's sprint, with PR #350, 20 days ago; check whether this ADR shipped in it (${ADR_PATH}:3)`,
    ]);
  });

  test('the research sprint matches too, and the lead names the number that matched', () => {
    const root = repository();
    commit(root, 'Sprint 110 research (#349)', 20);
    expect(leadLines(root)[0]).toContain('names Sprint 110, this ADR\'s sprint, with PR #349');
  });

  test.each([
    ['the sprint without a PR number', 'Sprint 111: unrelated work'],
    ['only BUG-110', 'Fix BUG-110 (#351)'],
    ['only ADR-110', 'Write ADR-110 (#352)'],
    ['another sprint', 'Sprint 112 work (#353)'],
  ])('%s: no lead', (_label, subject) => {
    const root = repository();
    commit(root, subject, 20);
    expect(leadLines(root)).toEqual([]);
  });

  test('an ADR with no **Sprint**: line gets no sprint-pr rule', () => {
    const root = repository('Accepted', null);
    commit(root, 'Sprint 111: knowledge graph (#350)', 20);
    expect(leadLines(root)).toEqual([]);
  });

  test('two matching subjects: one lead listing both short SHAs with their rules', () => {
    const root = repository();
    commit(root, 'Sprint 111: knowledge graph (#350)', 30);
    const first = shaOf(root);
    commit(root, 'Close ADR-081', 20);
    const second = shaOf(root);
    const lines = leadLines(root);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain(`${second} (adr-id): a commit subject names ADR-081 20 days ago`);
    expect(lines[0]).toContain(`${first} (sprint-pr): a commit subject names Sprint 111`);
  });

  test('a commit reachable only through a merge\'s second parent is ignored', () => {
    const root = repository();
    git(root, ['checkout', '--quiet', '-b', 'topic']);
    commit(root, 'ADR-081 on a side branch', 30);
    git(root, ['checkout', '--quiet', '-']);
    git(root, ['merge', '--quiet', '--no-ff', '-m', 'Merge topic', 'topic'], dateBefore(29));
    expect(leadLines(root)).toEqual([]);
  });

  test('a shallow clone prints one coverage-gap line and exits 0', () => {
    const origin = repository();
    commit(origin, 'ADR-081 thing', 20);
    const clone = scratch.make('kg-shallow-');
    fs.rmSync(clone, { recursive: true, force: true });
    execFileSync('git', ['clone', '--quiet', '--depth', '1', `file://${origin}`, clone], { stdio: 'ignore' });
    const result = check(clone);
    expect(result.status).toBe(0);
    expect(result.stdout.split('\n').filter((line: string) => line.startsWith('ADR status leads')))
      .toEqual([`ADR status leads as of ${AS_OF}: coverage gap, the clone is shallow`]);
    expect(result.stdout).not.toContain('ADR_STATUS_SHIP_LEAD');
  });

  test('a Git failure is a coverage gap, with no Git stderr passed through', () => {
    expect(readFirstParentLog('/nonexistent-directory-for-kg-test')).toEqual({ gap: 'Git history could not be read' });
    const root = kgFixture(scratch.make); // a repository with no commit: HEAD does not resolve
    const result = check(root);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(`ADR status leads as of ${AS_OF}: coverage gap, Git history could not be read\n`);
    expect(result.stderr).toBe('');
  });

  test('the count line prints with the date used, and graph.json never holds the lead (AC12)', () => {
    const root = repository();
    commit(root, 'ADR-081 thing', 20);
    expect(check(root).stdout).toContain(`ADR status leads as of ${AS_OF}: 1 lead\n`);
    expect(runKgInProcess(root, ['build', '--as-of', AS_OF]).status).toBe(0);
    const graph = fs.readFileSync(pathModule.join(root, 'docs/generated/knowledge-graph/graph.json'), 'utf8');
    expect(graph).not.toContain('ADR_STATUS_SHIP_LEAD');
    expect(runKgInProcess(root, ['build', '--as-of', '2027-06-30']).status).toBe(0);
    expect(fs.readFileSync(pathModule.join(root, 'docs/generated/knowledge-graph/graph.json'), 'utf8')).toBe(graph);
  });

  test('the wording is a lead, never a verdict', () => {
    const root = repository();
    commit(root, 'ADR-081 thing (#1)', 20);
    const text = leadLines(root).join('\n');
    expect(text).not.toMatch(/behind|deployed|should be Implemented/i);
  });
});
