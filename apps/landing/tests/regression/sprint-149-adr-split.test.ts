/**
 * Sprint 149 — generator split: plain-first ADRs yield `plain` / `builders`, every ADR gets a readable
 * index description. The split is line-based and agrees with the format gate
 * (sprint-149-adr-format-gate.test.ts): plain = text between `## In plain words` and `## For builders`.
 */
import * as fs from 'fs';
import * as path from 'path';
import { conceptIndexEntry, splitAdr } from '../../../../scripts/generate-docs';
import { renderAll } from '../helpers/render-markdown';

const { listAdrFiles } = require('../../../../scripts/lib/adr-files');

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const ADR_DIR = path.join(REPO_ROOT, 'docs', 'adr');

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

  it('returns the metadata block (text between the H1 and In plain words) as meta', () => {
    const doc = [
      '# ADR-904: With Meta',
      '',
      '**Status**: Accepted',
      '**Date**: 2026-01-01',
      '',
      '> **Amended by ADR-905:** it changed.',
      '',
      '## In plain words',
      '',
      'Plain sentence here for the description.',
      '',
      '## For builders',
      '',
      'x',
    ].join('\n');
    expect(splitAdr(doc).meta).toBe('**Status**: Accepted\n**Date**: 2026-01-01\n\n> **Amended by ADR-905:** it changed.');
  });

  it('gives an unconverted ADR meta null', () => {
    expect(splitAdr('# ADR-906: Old\n\n**Status**: Accepted\n\n## Context\n\nSome real context text here.').meta).toBeNull();
  });

  it('keeps the real ADR-063 amendment notice and its link to ADR-083 in meta', () => {
    const file = fs.readdirSync(ADR_DIR).find(f => f.startsWith('ADR-063'))!;
    const r = splitAdr(fs.readFileSync(path.join(ADR_DIR, file), 'utf8'));
    expect(r.meta).toContain('Amended by');
    expect(r.meta).toContain('ADR-083-contextual-belonging-graph-rendering.md');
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
  it('drops meta from the index entry', () => {
    const entry = { slug: 'a', number: '1', title: 'T', status: 's', description: 'D', filename: 'f.md', meta: 'M', plain: 'P', builders: 'B' };
    expect(conceptIndexEntry(entry)).toEqual({ slug: 'a', number: '1', title: 'T', status: 's', description: 'D', filename: 'f.md' });
  });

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

  it('skips a **Key:** (colon inside the bold) metadata paragraph', () => {
    const r = splitAdr(doc(['**Status:** Implemented', '**Date:** 2026-06-07', '**Sprint:** 91', '', '## Context', '', 'Real context text.']));
    expect(r.description).toBe('Real context text.');
  });

  it('treats a wrapped metadata line and its continuation as one metadata paragraph', () => {
    const r = splitAdr(doc(['**Date**: 2026-08-07', '**Related**: [ADR-087](ADR-087.md) ·', '[ADR-092](ADR-092.md) · Sprint 123', '', '## Context', '', 'Real context text.']));
    expect(r.description).toBe('Real context text.');
  });

  it('gives every real ADR a readable description', () => {
    const files = listAdrFiles(REPO_ROOT);
    expect(files.length).toBeGreaterThan(100);
    const bad = files
      .map(f => ({ f, d: splitAdr(fs.readFileSync(path.join(ADR_DIR, f), 'utf8')).description }))
      .filter(
        ({ d }) =>
          d === '---' ||
          d.startsWith('>') ||
          d.startsWith('**') ||
          d.length < 30 ||
          /^(Status|Date|Sprint|Deciders|Supersedes|Related|Builds on|Amended by)\b[^:]{0,20}:/i.test(d),
      );
    expect(bad).toEqual([]);
  });
});

// PR #347 review P2-3 / round 2: the page renders meta, plain and builders as separate documents. The split
// must not invent link definitions: a line-based copy turned paragraph text ("Some text\n[ref]: url" is one
// paragraph in CommonMark) into a real definition, and missed multi-line definitions. The blocking format
// gate now fails any record whose links change when its sections render separately.
const REFS = [
  '# ADR-901: Reference links',
  '',
  '**Status**: Accepted, see [the old record][old]',
  '',
  '## In plain words',
  '',
  'Literal [text][ref] stays text; [the earlier record][earlier] needs its definition here.',
  '',
  '## For builders',
  '',
  '### Context',
  '',
  'Some text',
  '[ref]: https://example.org/illustration',
  '',
  '[earlier]: /docs/concepts/adr-063-x',
  '[old]: https://example.org/old',
  '',
].join('\n');

describe('splitAdr never invents link definitions', () => {
  it('returns each section exactly as written, with no definition copied in', () => {
    const r = splitAdr(REFS);
    expect(r.meta).toBe('**Status**: Accepted, see [the old record][old]');
    expect(r.plain).toBe('Literal [text][ref] stays text; [the earlier record][earlier] needs its definition here.');
    expect(r.builders).toBe(
      '### Context\n\nSome text\n[ref]: https://example.org/illustration\n\n' +
        '[earlier]: /docs/concepts/adr-063-x\n[old]: https://example.org/old',
    );
  });

  it('paragraph text that looks like a definition never becomes a link in another section', () => {
    const html = renderAll({ plain: splitAdr(REFS).plain! }).plain;
    expect(html).toContain('Literal [text][ref] stays text');
    expect(html).not.toContain('<a ');
  });
});
