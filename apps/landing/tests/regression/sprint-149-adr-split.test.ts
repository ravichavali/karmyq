/**
 * Sprint 149 — generator split: plain-first ADRs yield `plain` / `builders`, every ADR gets a readable
 * index description. The split is line-based and agrees with the format gate
 * (sprint-149-adr-format-gate.test.ts): plain = text between `## In plain words` and `## For builders`.
 */
import * as fs from 'fs';
import * as path from 'path';
import { conceptIndexEntry, splitAdr } from '../../../../scripts/generate-docs';

const ADR_DIR = path.resolve(__dirname, '..', '..', '..', '..', 'docs', 'adr');

const CONVERTED = [
  '# ADR-900: Sample Decision',
  '',
  '## In plain words',
  '',
  'We now **store** the _thing_ in `a place`, see [the guide](https://example.org/guide) for more.',
  '',
  'A second paragraph that is not part of the description.',
  '',
  '## For builders',
  '',
  '**Status**: Accepted',
  '',
  '### Context',
  '',
  'Technical body.',
  '',
].join('\n');

describe('splitAdr', () => {
  it('splits a converted ADR into plain, builders and a stripped description', () => {
    const r = splitAdr(CONVERTED);
    expect(r.plain).toBe(
      'We now **store** the _thing_ in `a place`, see [the guide](https://example.org/guide) for more.\n\n' +
        'A second paragraph that is not part of the description.',
    );
    expect(r.builders).toBe('**Status**: Accepted\n\n### Context\n\nTechnical body.');
    expect(r.description).toBe('We now store the thing in a place, see the guide for more.');
  });

  it('truncates a 230-character first paragraph to at most 200 characters at a word boundary with an ellipsis', () => {
    const words: string[] = [];
    while (words.join(' ').length < 230) words.push('wordy');
    const para = words.join(' ').slice(0, 230).trim();
    expect(para.length).toBeGreaterThan(200);
    const doc = ['# ADR-901: Long', '', '## In plain words', '', para, '', '## For builders', '', 'x'].join('\n');
    const d = splitAdr(doc).description;
    expect(d.length).toBeLessThanOrEqual(200);
    expect(d.endsWith('…')).toBe(true);
    const body = d.slice(0, -1);
    expect(body.endsWith(' ')).toBe(false);
    expect(body.split(' ').every(w => w === 'wordy')).toBe(true);
  });

  it('gives an unconverted ADR plain null and a description from the first non-metadata paragraph', () => {
    const doc = [
      '# ADR-902: Old Style',
      '',
      '**Status**: Accepted',
      '**Date**: 2026-01-01',
      '',
      '## Context',
      '',
      'The old context sentence that explains the problem.',
      '',
      '## Decision',
      '',
      'Do the thing.',
    ].join('\n');
    const r = splitAdr(doc);
    expect(r.plain).toBeNull();
    expect(r.builders).toBeNull();
    expect(r.description).toBe('The old context sentence that explains the problem.');
  });

  it('never starts the description of the real ADR-083 with a bold metadata marker', () => {
    const file = fs.readdirSync(ADR_DIR).find(f => f.startsWith('ADR-083'))!;
    const content = fs.readFileSync(path.join(ADR_DIR, file), 'utf8');
    const d = splitAdr(content).description;
    expect(d.length).toBeGreaterThan(0);
    expect(d.startsWith('**')).toBe(false);
  });

  it('splits the real ADR-107 the same way the format gate does', () => {
    const file = fs.readdirSync(ADR_DIR).find(f => f.startsWith('ADR-107'))!;
    const r = splitAdr(fs.readFileSync(path.join(ADR_DIR, file), 'utf8'));
    expect(r.plain).toEqual(expect.any(String));
    expect(r.builders).toEqual(expect.any(String));
    expect(r.plain).not.toContain('## For builders');
    expect(r.description.startsWith('**')).toBe(false);
  });
});

describe('conceptIndexEntry', () => {
  it('keeps the index to descriptions: no plain, builders or content', () => {
    const entry = { slug: 'adr-900', number: '900', title: 'T', status: 'accepted', description: 'D', filename: 'f.md', plain: 'P', builders: 'B', content: 'C' };
    expect(conceptIndexEntry(entry)).toEqual({ slug: 'adr-900', number: '900', title: 'T', status: 'accepted', description: 'D', filename: 'f.md' });
  });
});

describe('splitAdr description of unconverted ADRs', () => {
  const doc = (body: string[]) => ['# ADR-903: Shape', '', ...body].join('\n');

  it('skips a horizontal rule before the Context', () => {
    const r = splitAdr(doc(['**Status**: Accepted', '**Date**: 2026-01-01', '', '---', '', '## Context', '', 'Real context text.']));
    expect(r.description).toBe('Real context text.');
  });

  it('skips a blockquote amendment note before the Context', () => {
    const r = splitAdr(doc(['**Status**: Accepted', '', '> **Amended by ADR-082:** the thing changed,', '> and so on.', '', '## Context', '', 'Real context text.']));
    expect(r.description).toBe('Real context text.');
  });

  it('treats a wrapped metadata line and its continuation as one metadata paragraph', () => {
    const r = splitAdr(doc(['**Date**: 2026-08-07', '**Related**: [ADR-087](ADR-087.md) ·', '[ADR-092](ADR-092.md) · Sprint 123', '', '## Context', '', 'Real context text.']));
    expect(r.description).toBe('Real context text.');
  });

  it('gives every real ADR a readable description', () => {
    const files = fs.readdirSync(ADR_DIR).filter(f => f.startsWith('ADR-') && f.endsWith('.md'));
    expect(files.length).toBeGreaterThan(100);
    const bad = files
      .map(f => ({ f, d: splitAdr(fs.readFileSync(path.join(ADR_DIR, f), 'utf8')).description }))
      .filter(({ d }) => d === '---' || d.startsWith('>') || d.startsWith('**') || d.length < 30);
    expect(bad).toEqual([]);
  });
});
