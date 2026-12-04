// Sprint 149 PR A Task 8: ADR trim audit (scripts/adr-trim-audit.js).
// Lists the decision identifiers a trimmed ADR lost against its earlier text.
//
// Fixtures in tests/unit/fixtures/sprint-149-adr-trim-audit/ are FROZEN verbatim excerpts of the real
// ADRs at commit d800110c (CI's shallow checkout cannot `git show` it, so the tests never touch git
// for them). Provenance, all line numbers of docs/adr/<file> at d800110c:
//   adr-081-decision-headings.md       line 1 (title), then 57-162 (## Decision through D6)
//   adr-103-decision-headings.md       line 1 (title), then 33-75 (## Decision, ### 1.-### 3.)
//   adr-055-amendments-and-decision.md line 1 (title), then 12-114 (## Context with both amendments,
//                                      ## Decision, ### 1.-### 4., Governance Templates)
//   adr-030-decision-excerpt.md        lines 46-121 exactly (## Decision, ### 1., ### 2. with its 1-3 list)
//   adr-018-bold-list-items.md         lines 1-5, 128-140, 142, 219-227 (status, alternatives, `1. **` list)
//   adr-063-bold-numbered-decisions.md lines 1-2 (title), then 36-65 (## Decision, `**1.`-`**3.` paragraphs)
// The two synthetic-*.md files are hand-written.
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { execFileSync, spawnSync } from 'child_process';

/* eslint-disable @typescript-eslint/no-var-requires */
const { extractIdentifiers, diffIdentifiers } = require('../../scripts/adr-trim-audit.js');
/* eslint-enable @typescript-eslint/no-var-requires */

const FIXTURES = path.join(__dirname, 'fixtures', 'sprint-149-adr-trim-audit');
const SCRIPT = path.resolve(__dirname, '../../scripts/adr-trim-audit.js');
const ADR_DIR = path.resolve(__dirname, '../../docs/adr');

// Normalise line endings so a CRLF checkout (autocrlf) behaves like CI.
const fixture = (name: string): string => fs.readFileSync(path.join(FIXTURES, name), 'utf8').replace(/\r\n/g, '\n');
const keys = (md: string): string[] => [...extractIdentifiers(md)].sort();
const sorted = (xs: string[]): string[] => [...xs].sort();

/** Demote every heading below the title one level (## -> ###, ### -> ####). */
const demote = (md: string): string => md.replace(/^(#{2,6})(\s)/gm, '$1#$2');

const A081 = fixture('adr-081-decision-headings.md');
const A103 = fixture('adr-103-decision-headings.md');
const A055 = fixture('adr-055-amendments-and-decision.md');
const A030 = fixture('adr-030-decision-excerpt.md');
const A018 = fixture('adr-018-bold-list-items.md');
const A063 = fixture('adr-063-bold-numbered-decisions.md');
const SYN_INLINE = fixture('synthetic-inline-markers.md');
const SYN_SIBLING = fixture('synthetic-sibling-numbering.md');

const AMEND_142 = 'context › sprint 142 amendment — equal votes and a frozen electorate';
const AMEND_143 = 'context › sprint 143 amendment — nomination lifecycle and member rejoin (2026-11-15)';

const EXPECTED = {
  adr081: sorted([
    'decision › D1',
    'decision › D2',
    'decision › D3',
    'decision › D4',
    'decision › D5',
    'decision › D6',
    'decision › D5 › 1',
    'decision › D5 › 2',
    'decision › D5 › 3',
    'decision › D5 › 4',
  ]),
  adr103: sorted(['decision › 1', 'decision › §1', 'decision › 2', 'decision › §2', 'decision › 3', 'decision › §3']),
  adr055: sorted([
    AMEND_142,
    AMEND_143,
    'decision › 1',
    'decision › §1',
    'decision › 2',
    'decision › §2',
    'decision › 3',
    'decision › §3',
    'decision › 4',
    'decision › §4',
  ]),
  adr030: sorted([
    'decision › 1',
    'decision › §1',
    'decision › 2',
    'decision › §2',
    'decision › 2 › 1',
    'decision › 2 › 2',
    'decision › 2 › 3',
  ]),
  adr018: sorted([
    'status › accepted',
    'alternatives considered › alternative 1: unlimited community size',
    'alternatives considered › alternative 2: hard cap at 150 members',
    'alternatives considered › alternative 3: subgroups within community',
    'implementation notes › ui components › 1',
    'implementation notes › ui components › 2',
    'implementation notes › ui components › 3',
    'implementation notes › ui components › 4',
    'implementation notes › ui components › 5',
    'implementation notes › ui components › 6',
  ]),
  adr063: sorted(['decision › 1', 'decision › 2', 'decision › 3']),
  synInline: sorted([
    'status › proposed',
    'context › §3',
    'context › §12',
    'decision › §3',
    'alternatives considered › alternative 1: do nothing',
    'alternatives considered › alternative 2: a hard cap',
  ]),
  synSibling: sorted([
    'status › accepted',
    'amendment a',
    'amendment a › 1',
    'amendment a › 2',
    'decision › 1',
    'decision › §1',
    'decision › 2',
    'decision › §2',
  ]),
};

describe('extractIdentifiers: exact sets per fixture', () => {
  it('ADR-081: D1-D6 headings and the numbered list inside D5', () => {
    expect(keys(A081)).toEqual(EXPECTED.adr081);
  });

  it('ADR-103: numbered decision headings with their section-sign aliases', () => {
    expect(keys(A103)).toEqual(EXPECTED.adr103);
  });

  it('ADR-055: both amendment headings plus numbered decisions, and no numbered key under an amendment', () => {
    const got = keys(A055);
    expect(got).toEqual(EXPECTED.adr055);
    expect(got.filter((k) => /^context › .*›/.test(k.replace(AMEND_142, '').replace(AMEND_143, '')))).toEqual([]);
    expect(got.filter((k) => k.includes('amendment ›'))).toEqual([]);
  });

  it('ADR-030: decision 1 and the list item 1 inside decision 2 stay distinct keys', () => {
    const got = keys(A030);
    expect(got).toEqual(EXPECTED.adr030);
    expect(got).toContain('decision › 1');
    expect(got).toContain('decision › 2 › 1');
  });

  it('ADR-018: status, alternative headings and the 1. **label** list items', () => {
    expect(keys(A018)).toEqual(EXPECTED.adr018);
  });

  it('ADR-063: **1. label** bold-numbered decision paragraphs (no section-sign alias)', () => {
    expect(keys(A063)).toEqual(EXPECTED.adr063);
  });

  it('synthetic: inline section markers, alternatives and the status value', () => {
    expect(keys(SYN_INLINE)).toEqual(EXPECTED.synInline);
  });

  it('synthetic: sibling sections that each number from 1 stay distinct', () => {
    const got = keys(SYN_SIBLING);
    expect(got).toEqual(EXPECTED.synSibling);
    expect(got).toContain('amendment a › 1');
    expect(got).toContain('decision › 1');
  });

  it('ignores identifiers inside fenced code', () => {
    const md = '# T\n\n## Decision\n\n```\n### D9 — not real\n1. nope\n```\n\n### D1 — real\n';
    expect(keys(md)).toEqual(['decision › D1']);
  });

  it('accepts a Status heading followed by the value, and bold-colon-inside status', () => {
    expect(keys('# T\n\n## Status\n\nAccepted\n')).toEqual(['status › accepted']);
    expect(keys('# T\n\n**Status:** Implemented\n')).toEqual(['status › implemented']);
  });
});

describe('diffIdentifiers: what a trim must keep', () => {
  it('(a) demoting every heading one level loses nothing and leaves the key set identical', () => {
    for (const md of [A081, A103, A055, A030, SYN_SIBLING]) {
      expect(keys(demote(md))).toEqual(keys(md));
      expect(diffIdentifiers(md, demote(md))).toEqual([]);
    }
    // the title can stay or be demoted too
    expect(diffIdentifiers(A081, demote(demote(A081)))).toEqual([]);
  });

  it('(b) deleting the D4 heading reports exactly decision › D4', () => {
    const after = A081.replace(/^### D4 — .*\n/m, '');
    expect(after).not.toBe(A081);
    expect(diffIdentifiers(A081, after)).toEqual(['decision › D4']);
  });

  it('(b) deleting ADR-063 bold-numbered decision 3 reports exactly decision › 3', () => {
    const i3 = A063.indexOf('**3. ');
    expect(i3).toBeGreaterThan(0);
    const after = A063.slice(0, i3);
    expect(diffIdentifiers(A063, after)).toEqual(['decision › 3']);
  });

  it('(c) renumbering decision 3 to 2 and dropping the old 2 is reported', () => {
    const i2 = A103.indexOf('### 2. ');
    const i3 = A103.indexOf('### 3. ');
    expect(i2).toBeGreaterThan(0);
    expect(i3).toBeGreaterThan(i2);
    const after = (A103.slice(0, i2) + A103.slice(i3)).replace('### 3. ', '### 2. ');
    expect(sorted(diffIdentifiers(A103, after))).toEqual(['decision › 3', 'decision › §3']);
  });

  it('(d) shortening D2 heading text after the dash reports nothing', () => {
    const after = A081.replace(/^### D2 — .*$/m, '### D2 — Dead libraries');
    expect(after).not.toBe(A081);
    expect(diffIdentifiers(A081, after)).toEqual([]);
  });

  it('(d) renaming ADR-030 "2. Starter Templates" to "2. Templates" reports nothing', () => {
    const after = A030.replace('### 2. Starter Templates', '### 2. Templates');
    expect(after).not.toBe(A030);
    expect(diffIdentifiers(A030, after)).toEqual([]);
  });

  it('(e) wrapping everything under a new "## For builders" reports nothing', () => {
    for (const md of [A081, A103, A055, A018, SYN_INLINE, SYN_SIBLING]) {
      const nl = md.indexOf('\n');
      const wrapped = `${md.slice(0, nl)}\n\n## In plain words\n\nPlain text here.\n\n## For builders\n\n${demote(md.slice(nl + 1))}`;
      expect(keys(wrapped)).toEqual(keys(md));
      expect(diffIdentifiers(md, wrapped)).toEqual([]);
    }
  });

  it('reports a lost status, a lost alternative and a lost inline marker', () => {
    expect(diffIdentifiers(SYN_INLINE, SYN_INLINE.replace('Proposed', 'Accepted'))).toEqual(['status › proposed']);
    expect(diffIdentifiers(SYN_INLINE, SYN_INLINE.replace(/### Alternative 2:.*\n\nRejected\.\n/, ''))).toEqual([
      'alternatives considered › alternative 2: a hard cap',
    ]);
    expect(diffIdentifiers(SYN_INLINE, SYN_INLINE.replace('rollout in §12', 'rollout'))).toEqual(['context › §12']);
  });

  it('accepts a pre-extracted key set as either argument', () => {
    expect(diffIdentifiers(extractIdentifiers(A103), A103)).toEqual([]);
  });
});

describe('live tripwire: the real ADRs at HEAD still carry the identifiers the fixtures name', () => {
  const live = (prefix: string): string => {
    const name = fs.readdirSync(ADR_DIR).find((f) => f.startsWith(prefix) && f.endsWith('.md'));
    if (!name) throw new Error(`no docs/adr/${prefix}*.md`);
    return fs.readFileSync(path.join(ADR_DIR, name), 'utf8');
  };
  // The status value may legitimately change when a record is converted, so it is not part of the tripwire.
  const headingKeys = (md: string): string[] => keys(md).filter((k) => !k.startsWith('status › '));

  it.each([
    ['ADR-081-', A081],
    ['ADR-103-', A103],
    ['ADR-055-', A055],
    ['ADR-030-', A030],
    ['ADR-063-', A063],
  ])('%s keeps every identifier its fixture names', (prefix, frozen) => {
    const liveKeys = new Set(headingKeys(live(prefix)));
    const missing = headingKeys(frozen).filter((k) => !liveKeys.has(k));
    expect(missing).toEqual([]);
  });

  it('the live files contain no key the fixtures lack that would signal a mis-extraction: spot checks', () => {
    const k081 = new Set(headingKeys(live('ADR-081-')));
    for (const d of ['D1', 'D2', 'D3', 'D4', 'D5', 'D6']) expect(k081.has(`decision › ${d}`)).toBe(true);
    const k103 = new Set(headingKeys(live('ADR-103-')));
    for (const n of ['1', '2', '3']) expect(k103.has(`decision › §${n}`)).toBe(true);
  });
});

describe('CLI', () => {
  let dir: string;
  let sha: string;
  const file = 'docs/adr/ADR-900-synthetic.md';
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
      cwd: dir,
      encoding: 'utf8',
    }).trim();

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adr-trim-audit-'));
    git('init', '-q');
    fs.mkdirSync(path.join(dir, 'docs', 'adr'), { recursive: true });
    fs.writeFileSync(path.join(dir, file), A081);
    git('add', '.');
    git('commit', '-q', '-m', 'before');
    sha = git('rev-parse', 'HEAD');
    fs.writeFileSync(path.join(dir, file), A081.replace(/^### D4 — .*\n/m, ''));
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  const run = (...args: string[]) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: dir, encoding: 'utf8' });

  it('prints each missing identifier and exits 0', () => {
    const r = run('--before', sha, file);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('missing: decision › D4');
    expect(r.stdout).toContain('1 identifier(s) missing');
  });

  it('says so when nothing is missing, and still exits 0', () => {
    fs.writeFileSync(path.join(dir, file), demote(A081));
    const r = run('--before', sha, file);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('none missing');
  });

  it('exits 0 with a message when git cannot find the earlier text', () => {
    const r = run('--before', 'deadbeefdeadbeef', file);
    expect(r.status).toBe(0);
    expect(r.stdout + r.stderr).toMatch(/cannot read/i);
  });

  it('refuses a revision that looks like an option, without running git, and exits 0', () => {
    const r = run('--before', '--output=evil', file);
    expect(r.status).toBe(0);
    expect(r.stdout + r.stderr).toMatch(/invalid revision/i);
  });

  it('prints usage and exits 0 when arguments are missing', () => {
    const r = run();
    expect(r.status).toBe(0);
    expect(r.stdout + r.stderr).toMatch(/usage/i);
  });
});
