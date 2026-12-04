// Sprint 149 PR A Task 8: warn-only readability check (scripts/readability-check.js).
// Maintainer decisions D10/D11 (2026-12-03): sentences over 25 words; acronym allowlist
// OK, US, UK, PDF, FAQ, ASAP, ID, TBD, RSVP, ADR plus the emphasis and filename rules.
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { spawnSync } from 'child_process';

/* eslint-disable @typescript-eslint/no-var-requires */
const {
  findLongSentences,
  findUnexplainedAcronyms,
  extractCheckedText,
  checkFile,
  listChangedFiles,
} = require('../../scripts/readability-check.js');
const { analyzeChanges, generateFeedbackReport, detectReadability } = require('../../scripts/feedback-loop.js');
/* eslint-enable @typescript-eslint/no-var-requires */

const SCRIPT = path.resolve(__dirname, '../../scripts/readability-check.js');

const words = (n: number): string => Array.from({ length: n }, (_, i) => `w${i}`).join(' ');
const shape = (findings: Array<{ line: number; words: number }>) =>
  findings.map((f) => ({ line: f.line, words: f.words }));
const acronyms = (text: string): string[] =>
  findUnexplainedAcronyms(text).map((f: { acronym: string }) => f.acronym);

describe('findLongSentences', () => {
  it('flags a 26-word sentence with its line and word count', () => {
    expect(shape(findLongSentences(`${words(26)}.`, 25))).toEqual([{ line: 1, words: 26 }]);
  });

  it('does not flag a 25-word sentence', () => {
    expect(findLongSentences(`${words(25)}.`, 25)).toEqual([]);
  });

  it('reports the line the sentence starts on', () => {
    expect(shape(findLongSentences(`Short one.\n\n${words(26)}.`, 25))).toEqual([{ line: 3, words: 26 }]);
  });

  it('splits on period, question mark and exclamation mark followed by space or end', () => {
    expect(findLongSentences(`${words(20)}. ${words(20)}? ${words(20)}!`, 25)).toEqual([]);
    expect(shape(findLongSentences(`${words(26)}?`, 25))).toEqual([{ line: 1, words: 26 }]);
    expect(shape(findLongSentences(`Ok. ${words(26)}!`, 25))).toEqual([{ line: 1, words: 26 }]);
  });

  it('counts a sentence that wraps across lines as one sentence starting on its first line', () => {
    expect(shape(findLongSentences(`${words(13)}\n${words(13)}.`, 25))).toEqual([{ line: 1, words: 26 }]);
  });

  it('counts each list item as its own sentence, bulleted or numbered, even without punctuation', () => {
    expect(findLongSentences(`- ${words(20)}\n- ${words(20)}\n`, 25)).toEqual([]);
    expect(shape(findLongSentences(`- ${words(10)}\n1. ${words(26)}\n* ${words(10)}`, 25))).toEqual([
      { line: 2, words: 26 },
    ]);
  });

  it('does not merge a heading into the paragraph under it', () => {
    expect(findLongSentences(`# ${words(10)}\n${words(20)}.`, 25)).toEqual([]);
  });

  it('ignores fenced code and does not count link targets as words', () => {
    expect(findLongSentences('```\n' + words(40) + '.\n```', 25)).toEqual([]);
    expect(findLongSentences(`[${words(24)}](https://example.com/a/very/long/path/that/goes/on) end.`, 25)).toEqual([]);
  });

  it('honours the limit argument', () => {
    expect(shape(findLongSentences(`${words(11)}.`, 10))).toEqual([{ line: 1, words: 11 }]);
  });
});

describe('findUnexplainedAcronyms', () => {
  it('flags a bare acronym', () => {
    expect(findUnexplainedAcronyms('We use RLS here.')).toEqual([{ line: 1, acronym: 'RLS' }]);
  });

  it('reports the line of the first bare use, once per acronym', () => {
    expect(findUnexplainedAcronyms('Fine.\nA RLS rule and RLS again.')).toEqual([{ line: 2, acronym: 'RLS' }]);
  });

  it('accepts the expansion first, then the acronym in parentheses', () => {
    expect(acronyms('We use row-level security (RLS) here. RLS filters rows.')).toEqual([]);
  });

  it('accepts the acronym first, then the expansion in parentheses', () => {
    expect(acronyms('We use RLS (row-level security) here. RLS filters rows.')).toEqual([]);
  });

  it('flags an acronym that is used before its explanation', () => {
    expect(acronyms('RLS filters rows. Row-level security (RLS) is a feature.')).toEqual(['RLS']);
  });

  it.each(['OK', 'US', 'UK', 'PDF', 'FAQ', 'ASAP', 'ID', 'TBD', 'RSVP', 'ADR'])(
    'allows %s without explanation',
    (token) => {
      expect(acronyms(`This is ${token} here.`)).toEqual([]);
    },
  );

  it('does not flag an ADR-083 style identifier', () => {
    expect(acronyms('See ADR-083 and BUG-114.')).toEqual([]);
  });

  it('matches the allowlist on whole tokens: ADRS alone is a finding', () => {
    expect(acronyms('Our ADRS are long.')).toEqual(['ADRS']);
  });

  it('ignores acronyms in fenced code, inline code and link URLs', () => {
    expect(acronyms('```sql\nSELECT RLS FROM x;\n```')).toEqual([]);
    expect(acronyms('Run `npm run RLS` now.')).toEqual([]);
    expect(acronyms('See [the page](https://example.com/RLS/API) now.')).toEqual([]);
    expect(acronyms('Visit https://example.com/RLS today.')).toEqual([]);
  });

  it('keeps line numbers across a fenced block', () => {
    expect(findUnexplainedAcronyms('Fine.\n```\ncode\n```\nThen RLS appears.')).toEqual([
      { line: 5, acronym: 'RLS' },
    ]);
  });

  it('emphasis rule: NOT passes when a standalone lowercase not is in the text', () => {
    expect(acronyms('This is NOT allowed. It will not work.')).toEqual([]);
  });

  it('emphasis rule: NOT is flagged when the only lowercase not is inside a filename or path', () => {
    expect(acronyms('This is NOT allowed. See not.ts for details.')).toEqual(['NOT']);
    expect(acronyms('This is NOT allowed. See src/not/index for details.')).toEqual(['NOT']);
  });

  it('emphasis rule, paired positive: API is flagged when the only lowercase api is in api.ts', () => {
    expect(acronyms('The API is big. Edit api.ts first.')).toEqual(['API']);
  });

  it('filename rule: CLAUDE.md passes, CLAUDE alone is flagged', () => {
    expect(acronyms('Read CLAUDE.md first.')).toEqual([]);
    expect(acronyms('Read CLAUDE first.')).toEqual(['CLAUDE']);
  });
});

describe('extractCheckedText', () => {
  it('takes only the In plain words body from a decision record, keeping line numbers', () => {
    const md = [
      '# ADR-1: Title', // 1
      '', // 2
      '## In plain words', // 3
      '', // 4
      'Plain RLS text.', // 5
      '', // 6
      '## For builders', // 7
      '', // 8
      'Technical API words.', // 9
    ].join('\n');
    const out = extractCheckedText('docs/adr/ADR-001-x.md', md) as string;
    expect(out.split('\n')).toHaveLength(9);
    expect(out.split('\n')[4]).toBe('Plain RLS text.');
    expect(out).not.toContain('API');
    expect(out).not.toContain('Title');
  });

  it('returns blank text for a decision record that has no plain section', () => {
    const out = extractCheckedText('docs/adr/ADR-001-x.md', '# ADR-1: T\n\n## Context\n\nAPI.') as string;
    expect(out.trim()).toBe('');
  });

  it('takes the whole file minus code, tables and link targets for concepts and guides', () => {
    const md = [
      'Intro line.', // 1
      '```sql', // 2
      'SELECT API;', // 3
      '```', // 4
      '| API | x |', // 5
      '|---|---|', // 6
      'Use `RLS` and [the guide](https://example.com/API) ok.', // 7
    ].join('\n');
    for (const file of ['docs/concepts/c.md', 'docs/guides/g.md', 'docs\\guides\\g.md']) {
      const out = extractCheckedText(file, md) as string;
      expect(out.split('\n')).toHaveLength(7);
      expect(out).toContain('Intro line.');
      expect(out).toContain('the guide');
      expect(out).not.toContain('API');
      expect(out).not.toContain('RLS');
    }
  });

  it('skips every other path', () => {
    expect(extractCheckedText('services/x/README.md', 'API')).toBeNull();
    expect(extractCheckedText('docs/superpowers/specs/s.md', 'API')).toBeNull();
    expect(extractCheckedText('apps/landing/src/data/docs/concepts/x.json', 'API')).toBeNull();
  });
});

describe('checkFile', () => {
  it('returns file, line and message for each finding, ordered by line', () => {
    const md = `${words(26)}.\n\nThen RLS appears.`;
    expect(checkFile('docs/guides/g.md', md)).toEqual([
      { file: 'docs/guides/g.md', line: 1, message: 'sentence has 26 words (limit 25)' },
      { file: 'docs/guides/g.md', line: 3, message: 'acronym "RLS" is not spelled out at first use' },
    ]);
  });

  it('returns nothing for a skipped path', () => {
    expect(checkFile('services/x.md', `${words(40)}.`)).toEqual([]);
  });
});

describe('listChangedFiles', () => {
  it('diffs against the merge base with argv arrays and keeps only checked paths', () => {
    const calls: Array<[string, string[]]> = [];
    const run = (cmd: string, args: string[]) => {
      calls.push([cmd, args]);
      return args[0] === 'merge-base' ? 'abc123\n' : 'docs/adr/ADR-1-x.md\nservices/x.js\ndocs/guides/g.md\n';
    };
    expect(listChangedFiles(run)).toEqual(['docs/adr/ADR-1-x.md', 'docs/guides/g.md']);
    expect(calls).toEqual([
      ['git', ['merge-base', 'HEAD', 'origin/master']],
      ['git', ['diff', '--name-only', 'abc123']],
    ]);
  });
});

describe('CLI', () => {
  let dir: string;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'readability-cli-'));
    fs.mkdirSync(path.join(dir, 'docs', 'guides'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'docs', 'guides', 'x.md'), `${words(26)}.\n\nRLS is here.\n`);
    fs.writeFileSync(path.join(dir, 'README.md'), `${words(40)}.\n`);
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('exits 0 even with findings and prints file:line: message', () => {
    const r = spawnSync(process.execPath, [SCRIPT, 'docs/guides/x.md'], { cwd: dir, encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('docs/guides/x.md:1: sentence has 26 words (limit 25)');
    expect(r.stdout).toContain('docs/guides/x.md:3: acronym "RLS" is not spelled out at first use');
  });

  it('skips a path outside the checked globs', () => {
    const r = spawnSync(process.execPath, [SCRIPT, 'README.md'], { cwd: dir, encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout).not.toContain('README.md:');
  });

  // PR #347 review P3-5: a directory argument used to be skipped and the run printed "no findings".
  it('expands a directory argument to the checked markdown files below it', () => {
    for (const arg of ['docs/guides', 'docs/guides/', 'docs']) {
      const r = spawnSync(process.execPath, [SCRIPT, arg], { cwd: dir, encoding: 'utf8' });
      expect(r.status).toBe(0);
      expect(r.stdout).toContain('docs/guides/x.md:1: sentence has 26 words (limit 25)');
      expect(r.stdout).toContain('readability: 2 finding(s) in 1 file(s) (warn-only)');
    }
  });

  it('says so when nothing was checked, instead of reporting no findings', () => {
    const r = spawnSync(process.execPath, [SCRIPT, 'README.md'], { cwd: dir, encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe('readability: nothing checked (no ADR, concept or guide markdown in the given paths)');
  });
});

describe('feedback-loop readability advisory', () => {
  it('detectReadability checks only matching staged files, with an injected reader', () => {
    const files: Record<string, string> = {
      'docs/guides/x.md': `${words(26)}.`,
      'services/a.md': `${words(40)}.`,
    };
    const hits = detectReadability(['docs/guides/x.md', 'services/a.md', 'docs/guides/gone.md'], (f: string) => {
      if (!(f in files)) throw new Error('missing');
      return files[f];
    });
    expect(hits).toEqual([
      { file: 'docs/guides/x.md', line: 1, message: 'sentence has 26 words (limit 25)' },
    ]);
  });

  it('appends a warn-only block capped at 20 lines, then "...N more"', () => {
    const updates = analyzeChanges(['unrelated.txt']);
    updates.readabilityFindings = Array.from({ length: 25 }, (_, i) => ({
      file: 'docs/guides/g.md',
      line: i + 1,
      message: 'sentence has 30 words (limit 25)',
    }));
    const report = generateFeedbackReport(updates) as string;
    expect(report).toContain('Readability (warn-only)');
    expect(report.split('\n').filter((l) => l.includes('docs/guides/g.md:'))).toHaveLength(20);
    expect(report).toContain('…5 more');
  });

  it('prints no block when there are no findings', () => {
    const updates = analyzeChanges(['unrelated.txt']);
    updates.readabilityFindings = [];
    expect(generateFeedbackReport(updates) || '').not.toContain('Readability');
  });
});
