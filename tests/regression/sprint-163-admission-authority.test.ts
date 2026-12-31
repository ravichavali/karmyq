/**
 * Sprint 163 PR A (BUG-152): one place says how a community is joined and how many it takes.
 *
 * The bug came back each time a page or a route read the config row's copy of those two. So three things are pinned
 * here, read from the syntax tree and not from whole files (a file that may read the rule in one place could otherwise
 * read the copy in another):
 *  - every expression that reads a value named like a copy, with where that value comes from;
 *  - every setting that nothing applies, which no screen names;
 *  - every statement that can make someone an active member, whose own function must lock the community first.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as ts from 'typescript';
import { WITHDRAWN_CONFIG_FIELDS } from '../../services/community-service/src/services/communityConfig';

// The list is a constant; importing it must not open a database pool.
jest.mock('../../services/community-service/src/database/db', () => ({ withTransaction: jest.fn() }));

const root = path.resolve(__dirname, '../..');
const COPIES = ['member_cap', 'join_approval_required'];
const COPY = new RegExp(`(?:\\w+\\.)?\\b(?:${COPIES.join('|')})\\b`, 'g');

const parse = (file: string, body: string) =>
  ts.createSourceFile(file, body, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
function walk(node: ts.Node, visit: (node: ts.Node) => void): void {
  visit(node);
  ts.forEachChild(node, (child) => walk(child, visit));
}
const text = (node: ts.Node) => node.getText().replace(/\?\./g, '.').replace(/\s+/g, ' ');
const isText = (node: ts.Node): node is ts.LiteralLikeNode => ts.isStringLiteralLike(node)
  || node.kind === ts.SyntaxKind.TemplateHead || node.kind === ts.SyntaxKind.TemplateMiddle || node.kind === ts.SyntaxKind.TemplateTail;

/** Each distinct read of a copy: `x.member_cap`, a destructured one with its source, or one named in SQL or a list. */
function copyReads(file: string, body: string): string[] {
  const reads = new Set<string>();
  walk(parse(file, body), (node) => {
    if (ts.isPropertyAccessExpression(node) && COPIES.includes(node.name.text)) reads.add(text(node));
    if (ts.isBindingElement(node) && COPIES.includes((node.propertyName ?? node.name).getText())) {
      const holder = node.parent.parent;
      const source = (ts.isVariableDeclaration(holder) || ts.isParameter(holder)) && (holder.initializer ?? holder.type);
      reads.add(`{ ${(node.propertyName ?? node.name).getText()} } of ${source ? text(source) : 'its caller'}`);
    }
    // A key that is being written ({ 'member_cap': … }) or a type's own name is not a read.
    if (isText(node) && !ts.isPropertyAssignment(node.parent) && !ts.isLiteralTypeNode(node.parent)) {
      for (const [name] of node.text.matchAll(COPY)) reads.add(`"${name}"`);
    }
  });
  return [...reads].sort();
}

const ADMITS = /INSERT INTO communities\.members|UPDATE communities\.members\s+SET(?!\s+role\s*=\s*\$\d+\s+WHERE)/i;
const isLock = (node: ts.Node) =>
  (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'lockCommunity')
  || (isText(node) && (/^FOR NO KEY UPDATE$/.test(node.text) || /FROM communities\.communities\b[^;]*FOR NO KEY UPDATE/.test(node.text)));

const scopeName = (fn: ts.Node): string | undefined => {
  if (ts.isFunctionDeclaration(fn) || ts.isMethodDeclaration(fn)) return fn.name?.getText();
  if (!ts.isArrowFunction(fn) && !ts.isFunctionExpression(fn)) return undefined;
  if (ts.isVariableDeclaration(fn.parent)) return fn.parent.name.getText();
  const [route] = ts.isCallExpression(fn.parent) ? fn.parent.arguments : [];
  return route && ts.isStringLiteralLike(route) ? `${(fn.parent as ts.CallExpression).expression.getText()} ${route.text}` : undefined;
};

/** The named functions (or routes) that can admit someone before, or without, locking the community themselves. */
function unlockedAdmissions(file: string, body: string): string[] {
  const found = new Set<string>();
  const source = parse(file, body);
  // A helper of the same file whose own body takes the lock, such as lockActiveOpen, counts as the lock where it is called.
  const lockers = new Set<string>();
  for (const fn of source.statements) {
    if (ts.isFunctionDeclaration(fn) && fn.name && !ADMITS.test(fn.getText())) walk(fn, (node) => { if (isLock(node)) lockers.add(fn.name!.text); });
  }
  const locks = (node: ts.Node) => isLock(node) || (ts.isCallExpression(node) && lockers.has(node.expression.getText()));
  walk(source, (node) => {
    if (!isText(node) || !ADMITS.test(node.text)) return;
    let fn: ts.Node = node;
    while (!ts.isSourceFile(fn) && !scopeName(fn)) fn = fn.parent;
    let locked = false;
    walk(fn, (other) => { if (locks(other) && other.end <= node.pos) locked = true; });
    if (!locked) found.add(scopeName(fn) ?? 'the module');
  });
  return [...found].sort();
}

const FRONTEND = 'apps/frontend/src';
const COMMUNITY = 'services/community-service/src';
/** Where each file's values come from, and every read it may make. A read that is not here fails, wherever it stands. */
const READS: Record<string, [reason: string, ...reads: string[]]> = {
  [`${FRONTEND}/components/community/tabs/ProfileTab.tsx`]: ['The join form is filled by joinRuleOf(community), and a proposal is only what the setup answers suggest.',
    'configErrors.member_cap', 'errors.member_cap', 'form.join_approval_required', 'form.member_cap', 'joinBase.current.member_cap',
    'joinForm.member_cap', 'joinRule.join_approval_required', 'joinRule.member_cap',
    '{ join_approval_required } of Partial<CommunityConfig>', '{ member_cap } of Partial<CommunityConfig>'],
  [`${FRONTEND}/components/community/JoinRuleFields.tsx`]: ['The two controls themselves.', 'value.join_approval_required', 'value.member_cap'],
  [`${FRONTEND}/lib/config-validation.ts`]: ['Checks the cap a founder types.', 'config.member_cap'],
  [`${FRONTEND}/pages/communities/new.tsx`]: ['The founder\'s own choice, or what a template or the setup answers suggest.',
    'configErrors.member_cap', 'errors.member_cap', 'joinRule.join_approval_required', 'joinRule.member_cap', 'rule.join_approval_required',
    'rule.member_cap', '{ join_approval_required } of Partial<CommunityConfig>', '{ member_cap } of Partial<CommunityConfig>', '{ member_cap } of its caller'],
  [`${FRONTEND}/pages/communities/config-templates.tsx`]: ['A template suggests a cap; no community is involved.', 'config.member_cap'],
  [`${FRONTEND}/pages/communities/configs/public.tsx`]: ['The listing\'s values, which the server takes from the community.',
    'community.config.join_approval_required', 'community.config.member_cap', 'config.member_cap'],
  [`${COMMUNITY}/routes/communities.ts`]: ['Creation: what the founder or a template chose, and the names of the columns it writes.',
    '"join_approval_required"', '"member_cap"', 'chosen.join_approval_required', 'chosen.member_cap'],
  [`${COMMUNITY}/routes/config.ts`]: ['What the founder sent, and a template\'s preview.',
    'config.member_cap', '{ join_approval_required } of configUpdates', '{ member_cap } of configUpdates'],
  [`${COMMUNITY}/services/config-validator.ts`]: ['Checks a cap before it is stored.', 'config.member_cap'],
  [`${COMMUNITY}/services/decaySettings.ts`]: ['Derives both in SQL from the community row when it makes a config row.', '"join_approval_required"', '"member_cap"'],
};
/** Admissions that need no lock on a community that others can already join, or that admit nobody. */
const UNLOCKED: Record<string, Record<string, string>> = {
  [`${COMMUNITY}/routes/communities.ts`]: { 'router.post /': 'The founder of a community that the same transaction made.' },
  [`${COMMUNITY}/routes/members.ts`]: { 'router.delete /:communityId/members/:userId': 'A departure: it only takes members out.' },
  'services/simulation-service/src/fixtures/curatedDemo/baselineWriter.ts': { writeBaseline: 'The demo\'s own fixture communities.' },
};
const WITHDRAWN_IN = `${FRONTEND}/types/community-config.ts`; // optional there, for the rows that still carry them

const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0')
  .filter((file) => /^(?:services\/[^/]+\/src|apps\/frontend\/src|apps\/mobile|packages\/[^/]+)\/.*\.tsx?$/.test(file) && !/\/(?:tests|__tests__)\//.test(file));
const files = tracked.map((file) => ({ file, body: readFileSync(path.join(root, file), 'utf8') }));
const namesWithdrawn = (body: string) => WITHDRAWN_CONFIG_FIELDS.some((field) => body.includes(field));

it('no code reads the join rule or the cap from anywhere but the sources written down here', () => {
  const found = files.map(({ file, body }) => [file, copyReads(file, body)] as const).filter(([, reads]) => reads.length > 0);
  expect(Object.fromEntries(found)).toEqual(Object.fromEntries(Object.entries(READS).map(([file, [, ...reads]]) => [file, [...reads].sort()])));
});

it('no screen names a setting that nothing applies', () => {
  expect(files.filter(({ file, body }) => file.startsWith('apps/') && namesWithdrawn(body)).map(({ file }) => file)).toEqual([WITHDRAWN_IN]);
});

it('every statement that can admit someone comes after the community lock in its own function, or says why it needn\'t', () => {
  const found = files.filter(({ file }) => file.startsWith('services/'))
    .map(({ file, body }) => [file, unlockedAdmissions(file, body)] as const).filter(([, scopes]) => scopes.length > 0);
  expect(Object.fromEntries(found)).toEqual(Object.fromEntries(Object.entries(UNLOCKED).map(([file, scopes]) => [file, Object.keys(scopes).sort()])));
});

describe('each rule can fail', () => {
  const source = (file: string) => files.find((entry) => entry.file === file)!.body;
  const profile = `${FRONTEND}/components/community/tabs/ProfileTab.tsx`, config = `${COMMUNITY}/routes/config.ts`, members = `${COMMUNITY}/routes/members.ts`;

  it.each<[string, string, string]>([
    ['a new page', `${FRONTEND}/components/Badge.tsx`, 'const b = <i>{config?.join_approval_required && "Ask"}</i>;'],
    ['a list of columns', 'services/feed-service/src/db.ts', 'const sql = `SELECT cc.member_cap FROM communities.community_configs cc`;'],
    ['a key in brackets', 'services/feed-service/src/db.ts', "const cap = row['member_cap'];"],
  ])('a copy read in %s', (_, file, body) => expect(copyReads(file, body)).toHaveLength(1));

  it.each([
    [profile, 'const asks = config?.join_approval_required;', 'config.join_approval_required'],
    [profile, 'const { member_cap: size } = editedConfig;', '{ member_cap } of editedConfig'],
    [config, 'const cap = stored.member_cap;', 'stored.member_cap'],
    [config, 'const sql = `SELECT cc.member_cap FROM communities.community_configs cc`;', '"cc.member_cap"'],
  ])('a copy read added to %s, which may read other things: %s', (file, added, read) => {
    const [, ...allowed] = READS[file];
    expect(copyReads(file, `${source(file)}\n${added}`).filter((found) => !allowed.includes(found))).toEqual([read]);
  });

  const insert = 'await q(`INSERT INTO communities.members (community_id) VALUES ($1)`, [id]);';
  it('an insert with no lock, beside a function that locks, and before its own lock', () => {
    expect(unlockedAdmissions('services/x/src/a.ts', `async function join(q, id) { ${insert} }`)).toEqual(['join']);
    expect(unlockedAdmissions(members, `${source(members)}\nasync function sneak(q, id) { ${insert} }`))
      .toEqual([...Object.keys(UNLOCKED[members]), 'sneak'].sort());
    expect(unlockedAdmissions('services/x/src/a.ts', `async function late(q, id) { ${insert} await lockCommunity(q, id); }`)).toEqual(['late']);
    expect(unlockedAdmissions('services/x/src/a.ts', `async function wrong(q, id) { await q(\`SELECT 1 FROM communities.members FOR NO KEY UPDATE\`); ${insert} }`)).toEqual(['wrong']);
  });
  it('and a rejoin or an approval with no lock', () => {
    expect(unlockedAdmissions('services/x/src/a.ts', "router.put('/x', async () => { await q(`UPDATE communities.members SET status = 'active'`); });")).toEqual(['router.put /x']);
  });
  it('but not one that locks first', () => {
    expect(unlockedAdmissions('services/x/src/a.ts', `async function join(q, id) { await lockCommunity(q, id); ${insert} }`)).toEqual([]);
  });
});
