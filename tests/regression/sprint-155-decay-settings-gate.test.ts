import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '../..');
const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);

type Rule = 'carried weight' | 'fixed score decay' | 'retired helpers' | 'bond wording';
type Allowance = { path: string; line: string; reason: string };

const trustScoringSource = /^services\/(?:reputation|social-graph)-service\/src\//;
const source = /^services\/[^/]+\/src\//;
const wordingScope = /^(?:services\/[^/]+\/(?:src\/|(?:CONTEXT|README)\.md$)|docs\/(?:adr|guides|concepts)\/|(?:apps\/frontend|packages\/shared)\/src\/)/;
const retired = /\b(?:computeEffectiveWeight|KARMA_HALF_LIFE_DAYS)\b/;
const fixed = /\b6\s*\*\s*30\s*\*\s*24\s*\*\s*60\s*\*\s*60\s*\*\s*1000\b/;
const bondWording = /(?:stability[^\n]{0,12}half[_ -]life|half as strong|effective half[_ -]life)/i;
const rawRecompute = /\braw_weight\s*=\s*([^,\n]+(?:\n[ \t]+[+*][^,\n]+)*)/gi;
const rawSqlTemplate = /\bfunction\s+rawWeightSql\b[^\n]*\n[\s\S]*?\breturn\s+`([^`]+)`/g;

function violations(rule: Rule, filename: string, body: string, allowances: Allowance[] = []): string[] {
  for (const allowance of allowances) {
    if (!allowance.reason.trim()) throw new Error(`Missing reason for ${allowance.path}`);
  }
  const hits: string[] = [];
  const report = (line: string, index: number) => {
    if (!allowances.some((entry) => entry.path === filename && entry.line === line.trim())) {
      hits.push(`${filename}:${index + 1}: ${line.trim()}`);
    }
  };
  if (rule === 'carried weight' && source.test(filename)) {
    for (const match of [...body.matchAll(rawRecompute), ...body.matchAll(rawSqlTemplate)]) {
      const expression = match[1];
      if (/match_completed_count|endorsement_count|karma_given_count|event_count/.test(expression)
        && !/\bcarried_weight\b/.test(expression)) {
        report(expression, body.slice(0, match.index).split('\n').length - 1);
      }
    }
    return hits;
  }
  body.split(/\r?\n/).forEach((line, index) => {
    if ((rule === 'fixed score decay' && trustScoringSource.test(filename) && fixed.test(line))
      || (rule === 'retired helpers' && trustScoringSource.test(filename) && retired.test(line))
      || (rule === 'bond wording' && wordingScope.test(filename) && bondWording.test(line))) {
      report(line, index);
    }
  });
  return hits;
}

const allowances: Allowance[] = [{
  path: 'services/reputation-service/src/database/feedbackDb.ts',
  line: 'halfLifeMonths = 6,',
  reason: 'ADR-039 rating fade is not community bond or karma decay.',
}];
const inputs = tracked
  .filter((file) => wordingScope.test(file) && /\.(?:ts|tsx|js|jsx|md)$/.test(file))
  .map((file) => ({ file, body: readFileSync(path.join(root, file), 'utf8') }));

it.each<Rule>(['carried weight', 'fixed score decay', 'retired helpers', 'bond wording'])(
  'has no %s violations',
  (rule) => expect(inputs.flatMap(({ file, body }) => violations(rule, file, body, allowances))).toEqual([]),
);

it.each<{ rule: Rule; file: string; text: string }>([
  { rule: 'carried weight', file: 'services/simulation-service/src/writer.ts', text: 'raw_weight = match_completed_count * 10' },
  { rule: 'fixed score decay', file: 'services/reputation-service/src/scoring.ts', text: 'const ms = 6 * 30 * 24 * 60 * 60 * 1000;' },
  { rule: 'retired helpers', file: 'services/social-graph-service/src/edge.ts', text: 'computeEffectiveWeight(row.raw_weight, at)' },
  { rule: 'bond wording', file: 'docs/guides/bonds.md', text: 'A bond is half as strong after 30 days.' },
])('catches known-bad $rule before checking the live tree', ({ rule, file, text }) => {
  expect(violations(rule, file, text)).toHaveLength(1);
});

it('rejects an allowlist entry with no reason', () => {
  expect(() => violations('bond wording', 'docs/guides/bonds.md', 'half as strong', [
    { path: 'docs/guides/bonds.md', line: 'half as strong', reason: ' ' },
  ])).toThrow('Missing reason');
});
