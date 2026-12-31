/**
 * Sprint 163 PR A (BUG-152): one place says how a community is joined and how many it takes.
 *
 * The bug came back each time a page or a route read the config row's copy of those two. This gate does not try to judge
 * a line of code: two versions that did were each passed by a fault they were written for (PR 379, rounds 1 and 2; the
 * same lesson as the gotcha a-list-of-ways-to-hide-something-is-never-complete). It keeps two complete lists instead:
 *  - every line that names a copy (tests/fixtures/sprint-163/copy-mentions.json), a repeated line as often as it stands;
 *  - every statement that inserts or updates a member row, by the function it stands in, below.
 * Anything new, moved to another function or repeated fails here, until someone writes down why it is right.
 *
 * What the listed code does is proven where it runs. The real-database tests give every community wrong copies on
 * purpose, and cross every way in with a founder's change; the screen tests give the pages a config that disagrees.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as ts from 'typescript';
import { WITHDRAWN_CONFIG_FIELDS } from '../../services/community-service/src/services/communityConfig';

// The list is a constant; importing it must not open a database pool.
jest.mock('../../services/community-service/src/database/db', () => ({ withTransaction: jest.fn() }));

const root = path.resolve(__dirname, '../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const COPY = /\b(?:member_cap|join_approval_required)\b/;
const MEMBER_WRITE = /\b(INSERT\s+INTO|UPDATE)\s+communities\.members\b/gi;

/** Every line that names a copy, trimmed and sorted. A line that stands twice is listed twice. */
const copyMentions = (body: string): string[] => body.split('\n').filter((line) => COPY.test(line)).map((line) => line.trim()).sort();

/** The named function, or the route, that a position stands in. */
function scopeAt(source: ts.SourceFile, position: number): string {
  let scope = 'the module';
  const visit = (node: ts.Node): void => {
    if (position < node.pos || position >= node.end) return;
    if ((ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)) && node.name) scope = node.name.getText();
    if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
      if (ts.isVariableDeclaration(node.parent)) scope = node.parent.name.getText();
      const [route] = ts.isCallExpression(node.parent) ? node.parent.arguments : [];
      if (route && ts.isStringLiteralLike(route)) scope = `${(node.parent as ts.CallExpression).expression.getText()} ${route.text}`;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return scope;
}

/** Every write of a member row in the text, comments and all, as "function: INSERT" or "function: UPDATE". */
function memberWrites(file: string, body: string): string[] {
  const source = ts.createSourceFile(file, body, ts.ScriptTarget.Latest, true);
  return [...body.matchAll(MEMBER_WRITE)].map((match) => `${scopeAt(source, match.index!)}: ${match[1].slice(0, 6).toUpperCase()}`).sort();
}

const COMMUNITY = 'services/community-service/src';
const ADMISSION_TESTS = 'tests/integration/sprint-163-community-admission.integration.test.ts';
const CAP = 'a cap lowered first refuses the %s that waited for it (their row before: %s)';
/** Each write, how often it stands in that function, and the crossing test that proves its lock, or why it needs none. */
const MEMBER_WRITES: Record<string, Array<[write: string, times: number, why: { provedBy: string } | { needsNone: string }]>> = {
  [`${COMMUNITY}/routes/members.ts`]: [
    ['admitJoin: INSERT', 1, { provedBy: CAP }],
    ['admitJoin: UPDATE', 1, { provedBy: CAP }],
    ['router.put /:communityId/members/:userId: UPDATE', 1, { provedBy: CAP }],
    ['router.delete /:communityId/members/:userId: UPDATE', 1, { needsNone: 'A departure takes someone out.' }],
  ],
  [`${COMMUNITY}/routes/communities.ts`]: [
    ['joinExistingPublic: INSERT', 1, { provedBy: CAP }],
    ['joinExistingPublic: UPDATE', 1, { provedBy: CAP }],
    ['router.post /: INSERT', 1, { needsNone: 'The founder of a community that the same transaction made.' }],
  ],
  [`${COMMUNITY}/services/fissionService.ts`]: [
    ['executeSplit: INSERT', 2, { needsNone: 'Moves members into communities that the same transaction made.' }],
  ],
  [`${COMMUNITY}/services/fusionService.ts`]: [
    ['executeFusion: INSERT', 2, { needsNone: 'Moves members into a community that the same transaction made.' }],
  ],
  [`${COMMUNITY}/database/governanceDb.ts`]: [
    ['addRatification: UPDATE', 1, { needsNone: 'Changes the role of someone who is active already.' }],
  ],
  'services/social-graph-service/src/services/invitationAcceptance.ts': [
    ['admit: INSERT', 1, { provedBy: CAP }],
    ['admit: UPDATE', 1, { provedBy: CAP }],
  ],
  'services/simulation-service/src/fixtures/curatedDemo/baselineWriter.ts': [
    ['writeBaseline: INSERT', 1, { needsNone: 'The demo\'s own fixture communities.' }],
  ],
};
const COPY_MENTIONS: Record<string, { why: string; lines: string[] }> = JSON.parse(read('tests/fixtures/sprint-163/copy-mentions.json'));
const WITHDRAWN_IN = 'apps/frontend/src/types/community-config.ts'; // optional there, for the rows that still carry them

const files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0')
  .filter((file) => /^(?:services\/[^/]+\/src|apps\/frontend\/src|apps\/mobile|packages\/[^/]+)\/.*\.[jt]sx?$/.test(file) && !/\/(?:tests|__tests__|dist)\//.test(file))
  .map((file) => ({ file, body: read(file) }));
const inventory = (of: (file: string, body: string) => string[], within = '') => Object.fromEntries(files
  .filter(({ file }) => file.startsWith(within)).map(({ file, body }) => [file, of(file, body)] as const).filter(([, found]) => found.length > 0));
const listedWrites = (file: string) => MEMBER_WRITES[file].flatMap(([write, times]) => Array.from({ length: times }, () => write)).sort();

it('names a copy of the join rule or the cap only on the lines written down in the fixture', () => {
  expect(inventory((_, body) => copyMentions(body))).toEqual(Object.fromEntries(Object.entries(COPY_MENTIONS).map(([file, { lines }]) => [file, lines])));
  expect(Object.values(COPY_MENTIONS).every(({ why }) => why.trim().length > 0)).toBe(true);
});

it('writes a member row only in the functions written down here', () => {
  expect(inventory(memberWrites, 'services/')).toEqual(Object.fromEntries(Object.keys(MEMBER_WRITES).map((file) => [file, listedWrites(file)])));
});

it('has the crossing test that each admission is proven by', () => {
  const tests = read(ADMISSION_TESTS);
  for (const [, , why] of Object.values(MEMBER_WRITES).flat()) if ('provedBy' in why) expect(tests).toContain(`('${why.provedBy}'`);
});

it('names a setting that nothing applies on no screen', () => {
  expect(files.filter(({ file, body }) => file.startsWith('apps/') && WITHDRAWN_CONFIG_FIELDS.some((field) => body.includes(field))).map(({ file }) => file)).toEqual([WITHDRAWN_IN]);
});

describe('each list can fail', () => {
  const bodyOf = (file: string) => files.find((entry) => entry.file === file)!.body;
  const config = `${COMMUNITY}/routes/config.ts`, members = `${COMMUNITY}/routes/members.ts`;
  const profile = 'apps/frontend/src/components/community/tabs/ProfileTab.tsx';

  it.each([
    [profile, 'const asks = config?.join_approval_required;'],
    [config, 'async function stale(id) { const config = await readRow(id); return config.member_cap; }'],
    [config, 'const cap = row["member_cap"];'],
    [config, 'const { member_cap: cap } = row;'],
    [config, 'const sql = `SELECT cc.member_cap FROM communities.community_configs cc`;'],
  ])('on a new line in %s, which has others: %s', (file, line) => {
    expect(copyMentions(`${bodyOf(file)}\n${line}`)).not.toEqual(COPY_MENTIONS[file].lines);
  });
  it('on a listed line that stands once more, whatever its values are by then', () => {
    for (const line of COPY_MENTIONS[config].lines) expect(copyMentions(`${bodyOf(config)}\n${line}`)).not.toEqual(COPY_MENTIONS[config].lines);
  });

  const insert = 'await q(`INSERT INTO communities.members (community_id) VALUES ($1)`, [id]);';
  it.each([
    ['a function of its own', `async function sneak(q, id) { ${insert} }`],
    ['a function that locks only inside another one it never calls', `async function sneak(q, id) { async function unused() { await lockCommunity(q, id); } ${insert} }`],
    ['a function with a listed name', `async function admitJoin(q, id) { await lockCommunity(q, id); ${insert} }`],
    ['no function', insert],
    ['an update over two lines', 'async function sneak(q) { await q(`UPDATE\n  communities.members SET status = \'active\'`); }'],
  ])('on a new member write in %s', (_, added) => {
    expect(memberWrites(members, `${bodyOf(members)}\n${added}`)).not.toEqual(listedWrites(members));
  });
});
