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
const matchingSentences = (list: Page[], claims: (sentence: string, file: string, text: string) => boolean): string[] =>
  list.flatMap(({ file, text }) => {
    const out: string[] = [];
    const lines = text.split('\n');
    let start = 0;
    for (let i = 0; i <= lines.length; i++) {
      if (i < lines.length && lines[i].trim() !== '') continue;
      const paragraph = lines.slice(start, i).map((l) => l.trim()).join(' ').replace(/\*\*|_/g, '');
      for (const sentence of paragraph.split(/(?<=[.!?])\s+/)) {
        if (sentence && claims(sentence, file, text)) out.push(`${file}:${start + 1} ${sentence}`);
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

/**
 * Codex PR round 3: the rule is "a guide says what each screen shows". A match opens a Trust Card and a match or
 * provider offer shows a "How you're connected" panel; only the feed's request card and a provider's page show a
 * badge. These are sentences that put a badge on a match or an offer, unless the sentence says it is not a badge.
 */
const badgeOnDecisionClaims = (list: Page[]) => matchingSentences(list, (sentence) =>
  /\bbadges?\b/i.test(sentence) && /\b(match(es|ed)?|offers?)\b/i.test(sentence)
  && !/\b(not|never) (a |the )?(trust )?badges?\b|\bno (trust )?badges?\b|\binstead of\b[^.]*\bbadges?\b/i.test(sentence));

/**
 * Codex PR round 3: a badge or panel is also missing when the connection could not be loaded, so a guide may not
 * say that no badge proves no connection. These are sentences that read a missing badge as no connection without
 * naming the other cause.
 */
const absenceProofClaims = (list: Page[]) => matchingSentences(list, (sentence) =>
  /\bno (trust )?badge\b|\bwithout an? (trust )?badge\b|\bmissing (trust )?badge\b|\bbadge (is missing|doesn('|’)t (show|appear))/i.test(sentence)
  && /no connection (was|is|has been) found|(aren('|’)t|are not|isn('|’)t|is not) connected|\bmeans\b|doesn('|’)t exist/i.test(sentence)
  && !/can('|’)t be loaded|cannot be loaded|couldn('|’)t be loaded|(isn('|’)t|is not) available|unavailable/i.test(sentence));

/**
 * Codex narrow check after round 3: the rule is still "a guide says what each screen shows", now for the panel. The
 * panel mounts on a request's page only for a member who can offer on it (never the requester's own page), and it
 * shows nothing when there is no context to show. These are clauses (split at semicolons) that say the panel always shows, or put it on
 * a request's page without saying whose. A bare "panel" counts on a page that names the "How you're connected"
 * panel; elsewhere the clause must name it.
 */
const PANEL_NAME = /how you['’]re connected|\b(connection|trust) panel\b/i;
const ALWAYS = /\b(always|every time|whenever|everywhere|in every case|in all (those|these) places)\b/i;
const REQUEST_PAGE = /\b(a|the|any|each|every|your( own)?|their|this) request['’]s (own )?page\b|\brequest (detail )?page\b|\bopen (a|the|your( own)?|their) request\b/i;
// Qualifiers that name whose request page, tied to the request phrase itself.
const WHOSE_REQUEST = /someone else['’]s request|request (that )?you can offer( help)? on|request['’]s page has no panel/i;
const panelPromiseClaims = (list: Page[]) => matchingSentences(list, (sentence, _file, text) =>
  sentence.split(/;\s+/).some((clause) =>
    (PANEL_NAME.test(clause) || (PANEL_NAME.test(text) && /\bpanel\b/i.test(clause)))
    && ((ALWAYS.test(clause) && !/\bnot always\b/i.test(clause))
      || (REQUEST_PAGE.test(clause) && !WHOSE_REQUEST.test(clause)))));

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

  it('no page puts a badge on a match or a provider offer (Codex PR round 3)', () => {
    expect(badgeOnDecisionClaims(pages)).toEqual([]);
  });

  it('no page says a missing badge proves there is no connection (Codex PR round 3)', () => {
    expect(absenceProofClaims(pages)).toEqual([]);
  });

  it('no page says the panel always shows, or puts it on a request page without saying whose (Codex narrow check)', () => {
    expect(panelPromiseClaims(pages)).toEqual([]);
  });

  it('the panel rule the guides describe is the one the frontend has (Codex narrow check)', () => {
    // If either line changes, the guides' "own request's page has no panel" and "shows nothing" sentences need review.
    expect(read('apps/frontend/src/pages/requests/[id].tsx'))
      .toMatch(/viewer_relation === 'can_offer' && \(\s*<RelationshipContextPanel kind="request"/);
    expect(read('apps/frontend/src/components/relationships/RelationshipContextPanel.tsx')).toMatch(/if \(!data\) return null/);
  });

  it('both trust guides name the three contexts, what each screen shows, and why a badge can be missing', () => {
    for (const file of ['docs/guides/understanding-trust.md', 'docs/guides/trust-connections-guide.md']) {
      const text = pages.find((p) => p.file === file)!.text;
      expect(text).toMatch(/open request/i);
      expect(text).toMatch(/match or provider offer/i);
      expect(text).toMatch(/provider('s)? page/i);
      expect(text).toMatch(/only when a connection is found/i);
      expect(text).toMatch(/Trust Card/);
      expect(text).toMatch(/How you('|’)re connected/);
      expect(text).toMatch(/can('|’)t be loaded/i);
      expect(text).toMatch(/your own request('|’)s page has no panel/i);
      expect(text).toMatch(/shows nothing when there('|’)s no connection to show/i);
      expect(text).toMatch(/no longer open to you/i);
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

    it('flags the round 3 claims', () => {
      // The wording the trust guides had before round 3's fix.
      const old = [
        { file: 'understanding-trust.md', text: 'A trust badge can show how you are connected to someone in three places: an open request of theirs in your feed, a match or provider offer between you, and their provider page.' },
        { file: 'trust-connections-guide.md', text: 'A real exchange counts no matter which community it happened in, so the same connection shows in each place a badge can appear: an open request of theirs in your feed, a match or provider offer between you, and their provider page.' },
        { file: 'trust-connections-guide.md', text: 'If a request has no trust badge, no connection was found within 3 degrees of separation.' },
      ];
      expect(badgeOnDecisionClaims(old)).toHaveLength(2);
      expect(absenceProofClaims([...old, { file: 'trust-paths.md', text: 'No badge means the connection is too distant to display — or doesn\'t exist yet.' }]))
        .toEqual([
          'trust-connections-guide.md:1 If a request has no trust badge, no connection was found within 3 degrees of separation.',
          'trust-paths.md:1 No badge means the connection is too distant to display — or doesn\'t exist yet.',
        ]);
      const reworded = [
        { file: 'a.md', text: 'A request without a trust badge means no connection was found within 3 degrees.' },
        { file: 'b.md', text: 'A missing badge means you are not connected.' },
        { file: 'c.md', text: 'An offer you receive shows a trust badge.' },
        { file: 'd.md', text: 'Once you are matched, a badge shows the path.' },
      ];
      expect(absenceProofClaims(reworded)).toHaveLength(2);
      expect(badgeOnDecisionClaims(reworded)).toEqual(['c.md:1 An offer you receive shows a trust badge.', 'd.md:1 Once you are matched, a badge shows the path.']);
    });

    it('flags the panel claims the narrow check found, and rewordings of them', () => {
      const old = [
        { file: 'understanding-trust.md', text: "The panel always appears in those places and sums up how you're connected; when it can't be loaded, it says so." },
        { file: 'trust-connections-guide.md', text: "These screens show a How you're connected panel: a request's own page, the form where you offer help, a helper's offer on your open request, and a provider offer on your request." },
        { file: 'trust-paths.md', text: "When you decide on a helper's offer or a provider offer, or open a request's page, a How you're connected panel shows them." },
        { file: 'a.md', text: 'Every request page shows the connection panel.' },
        { file: 'b.md', text: "You'll always see a How you're connected panel when you open a request." },
        { file: 'c.md', text: "Your own request's page shows a How you're connected panel for each helper." },
        { file: 'd.md', text: "A request's page shows the How you're connected panel; the feed has no panel." },
        { file: 'e.md', text: "Every request page shows the How you're connected panel, so you can offer help with confidence." },
        { file: 'f.md', text: "The How you're connected panel appears in all those places." },
        { file: 'g.md', text: "Whenever you open an offer, the How you're connected panel shows." },
      ];
      expect(panelPromiseClaims(old).map((line) => line.split(':')[0])).toEqual(old.map((p) => p.file));
      // Another product's panel on a page that never names the trust panel is not this claim.
      expect(panelPromiseClaims([{ file: 'settings.md', text: 'The settings panel always shows your notification preferences.' }])).toEqual([]);
      const fixed = [
        { file: 'understanding-trust.md', text: "The panel sums up how you're connected. It shows nothing when there's no connection to show." },
        { file: 'trust-connections-guide.md', text: "A How you're connected panel shows on someone else's request you can offer help on. Your own request's page has no panel." },
      ];
      expect(panelPromiseClaims(fixed)).toEqual([]);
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
