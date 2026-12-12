/**
 * Sprint 153 (ADR-111, R3; Codex PR round 2): the user guides say a connection path appears only where the
 * product sends one. Paths go out only in a context (an open request the viewer may read, a match or provider
 * offer between the two, a provider's page) and only when a path is found. The dibs suggestion never carries a
 * path (P4) or a trust score (ADR-082).
 *
 * The rule broken in round 2 was "a guide names only the places a path really shows". This check scans every
 * guide and concept page, so a new page that repeats the old claims fails here.
 */
import { read, tracked } from './helpers/workspaces';

type Page = { file: string; text: string };

const pages: Page[] = tracked('docs/guides/*.md', 'docs/concepts/*.md').map((file) => ({ file, text: read(file) }));

const TRUST_TERM = /trust (badge|path|score|tier)|connection path|how you('|’)re connected/i;
const NEGATED_TRUST = /\b(never|not|no|without)\b[^.]*?(trust (badge|path|score|tier)|connection path|how you('|’)re connected)/i;

/**
 * `file:line sentence` for each sentence that `claims` matches. Sentences are read per paragraph, so a claim
 * wrapped over two lines is still one sentence; `line` is the paragraph's first line.
 */
const matchingSentences = (list: Page[], claims: (sentence: string, file: string) => boolean): string[] =>
  list.flatMap(({ file, text }) => {
    const out: string[] = [];
    const lines = text.split('\n');
    let start = 0;
    for (let i = 0; i <= lines.length; i++) {
      if (i < lines.length && lines[i].trim() !== '') continue;
      const paragraph = lines.slice(start, i).map((l) => l.trim()).join(' ').replace(/\*\*|_/g, '');
      for (const sentence of paragraph.split(/(?<=[.!?])\s+/)) {
        if (sentence && claims(sentence, file)) out.push(`${file}:${start + 1} ${sentence}`);
      }
      start = i + 1;
    }
    return out;
  });

/**
 * Sentences that say the dibs suggestion shows a path, a badge, a trust score or a tier: a sentence naming a
 * trust term on a dibs page, or naming dibs or the prompt elsewhere, unless the sentence negates that term.
 * Choosing a candidate by trust (how the server ranks) is not showing it, so "suggested" sentences pass.
 */
const dibsTrustClaims = (list: Page[]) => matchingSentences(list, (sentence, file) =>
  TRUST_TERM.test(sentence)
  && (/dibs/i.test(file) ? /prompt|candidate|shown|shows|see\b|you'll see/i.test(sentence) : /dibs|heads-up prompt/i.test(sentence))
  && !/is suggested|are suggested|selected/i.test(sentence)
  && !NEGATED_TRUST.test(sentence));

/** Sentences that say a connection or badge shows wherever the person appears. */
const everywhereClaims = (list: Page[]) => matchingSentences(list, (sentence) =>
  /wherever you (see|meet)/i.test(sentence) && /(connection|badge|path)/i.test(sentence));

describe('trust guides name only the places a path really shows (Sprint 153, Codex PR round 2)', () => {
  it('reads the guides and concept pages', () => {
    expect(pages.length).toBeGreaterThan(20);
  });

  it('no page says the dibs prompt shows a path, a badge, a trust score or a tier', () => {
    expect(dibsTrustClaims(pages)).toEqual([]);
  });

  it('no page says a connection shows wherever you see the person', () => {
    expect(everywhereClaims(pages)).toEqual([]);
  });

  it('both trust guides name the three contexts and say a badge needs a path to be found', () => {
    for (const file of ['docs/guides/understanding-trust.md', 'docs/guides/trust-connections-guide.md']) {
      const text = pages.find((p) => p.file === file)!.text;
      expect(text).toMatch(/open request/i);
      expect(text).toMatch(/match or provider offer/i);
      expect(text).toMatch(/provider('s)? page/i);
      expect(text).toMatch(/only when a connection is found/i);
    }
  });

  describe('red cases', () => {
    it('flags the round 2 claims', () => {
      // The wording these pages had before round 2's fix, each on a page of its own name.
      const old = [
        { file: 'provider-dibs-guide.md', text: "The trust score shown in the prompt reflects the candidate's actual reputation score in your community, not a default value." },
        { file: 'provider-dibs-guide.md', text: '3. **Prompt appears** — if a candidate is found, you see a heads-up. The prompt shows their trust tier and prior interaction count.' },
        { file: 'dibs-request.md', text: '- **Provider dibs**: a provider you have used before gets first right\n  of refusal, shown with their provider trust score.' },
        { file: 'provider-dibs-guide.md', text: "When reviewing a dibs candidate, you'll see how you're connected to them through your exchange network." },
        { file: 'understanding-trust.md', text: 'When you see a request in your feed, a dibs prompt or a provider page, a trust badge shows how you are connected.' },
        { file: 'trust-connections-guide.md', text: 'So the same connection shows up wherever you see that\nperson.' },
      ];
      expect(dibsTrustClaims(old)).toHaveLength(5);
      expect(everywhereClaims(old)).toEqual(['trust-connections-guide.md:1 So the same connection shows up wherever you see that person.']);
    });

    it('passes what the fixed pages say', () => {
      const fixed = [
        { file: 'provider-dibs-guide.md', text: "The prompt never shows the candidate's trust score or karma (ADR-082)." },
        { file: 'provider-dibs-guide.md', text: 'The dibs prompt does not show a connection path. It names the candidate and why they were suggested.' },
        { file: 'provider-dibs-guide.md', text: 'In both cases, the candidate with the highest combined trust score and interaction history is suggested.' },
      ];
      expect(dibsTrustClaims(fixed)).toEqual([]);
    });
  });
});
