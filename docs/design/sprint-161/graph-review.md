# Graph review: how the network graphs look and what they say

**Status:** draft. The December 3 audit is rechecked against the code at this branch; the "On screen" column is
filled in from the committed captures (`captures/`) before review. Beauty, story and accessibility are judged
separately. Not shipped UI; the two concepts are labelled as concepts.

Sources: the three December 3 entries in [docs/IDEAS.md](../../IDEAS.md) (analog metrics, audit findings,
maintainer decisions) and the constraints in ADR-081, ADR-083 and `docs/concepts/reading-the-trust-graph.md`.
The maintainer's decisions stand: one redesign sprint, purpose leads and ADRs follow, accessibility is a
requirement. Two questions stay open, as the plan says: whether ordering by connectivity counts as inference
(ADR-083), and where a caption becomes a score.

## The gallery

All graph captures use the fictional curated demo fixture, signed in as Maria Reyes unless noted, full page, at
1440x900 and 390x844 in light, plus 1440x900 in dark (the fold is at 900 px and 844 px). The fading set is the
same fixture loaded 60 days older ([README](README.md#fading-variant)).

| View (component) | Where it lives | Capture ids | States covered |
|---|---|---|---|
| Ego Orbit (`EgoOrbitGraph`) | `/network?mode=ego` | `g01-ego-orbit`, `g01b-ego-orbit-depth-3`, `g01-ego-orbit-fading` | connected; depth 3; fading |
| Community Hub (`CommunityHubGraph`) | `/network?mode=communities` | `g02-community-hub`, `g02-community-hub-fading` | bridge (Maria belongs to two communities); fading |
| Community Ring (`CommunityRingGraph`) | community page, How we're connected, This Community | `g03-ring-dense` (Portland Mutual Aid Network, 10 members), `g04-ring-sparse` (Southeast PDX Helpers, Maria has no ties), and both `-fading` | dense; newcomer or sparse; fading |
| Ego in a community (`EgoOrbitGraph`) | same tab, My Network | `g05-ego-in-community`, `-fading` | connected; fading |
| Profile belonging card (`BelongingSection`) | `/profile` | `g06-profile-belonging` | connected |
| Relationship Lens (`RelationshipContextPanel`) | request page before an offer | `g07-relationship-lens` (journey: `j06-request-offer`) | connected |
| Arrival (`ArrivalGraph`) | `/welcome`, first run | `g08-arrival` (journey: `j02-welcome`) | newcomer |
| Trust Graph HEB (`TrustGraphHEB`) | community stewardship, split tool (organizers) | `g09-trust-graph-heb`, `-fading`, as David Rodriguez | dense; fading |

**Dark theme is not supported on the web.** The web app has no dark palette: `dark:` variants appear on seven lines in the whole
frontend, all on activity cards and one modal, none in a graph component. The dark captures document that the
graphs render in the light palette under a dark system setting; that is the finding, not a defect of the capture.

## December 3 audit, rechecked

Status: **present** (the code still does it), **fixed**, or **not observable** (neither code nor capture can show
it). "On screen" is filled in from the captures.

| Audit item | Code at this branch | Status | On screen |
|---|---|---|---|
| Node labels `#cbd5e1` on cream, about 1.4:1 | Still `#cbd5e1` in `EgoOrbitGraph.tsx:233`, and also `CommunityRingGraph.tsx:236`, `CommunityHubGraph.tsx:185`, `ArrivalGraph.tsx:145`. Against the cream surface `#faf8f3` that is 1.40:1; WCAG AA asks 4.5:1 for text. | present, wider than reported | pending |
| "You" focus ring `#f8fafc`, invisible on cream | `PERSON_COLORS.focusRing` is still `#f8fafc` (`graphVisualEncoding.ts:16`), 1.01:1 on cream, while `reading-the-trust-graph.md` promises a white ring. | present | pending |
| Ego depth 2–3: outer hops pile onto 12 o'clock | Layout is in `egoOrbitModel.ts`; the code read alone cannot settle it. | pending (`g01b`) | pending |
| Subtitle says "first-degree" at depth 3 | The ego blurb is fixed text, "You and your first-degree connections…" (`pages/network.tsx:23`), whatever the depth. | present | pending (`g01b`) |
| Profile legend overprints "Explore your full network →" | Link text at `BelongingSection.tsx:145`; overlap is a layout question. | pending (`g06`) | pending |
| Community tagline repeats the name above the graph | Layout question. | pending (`g03`) | pending |
| Legends are coloured words with no line samples | The memory legend above the ring is text only (`TrustGraphTab.tsx`, `MemoryLegend`). The hub legend is a layout question. | present (memory legend) | pending (`g02`, `g03`) |
| Browser-blue depth slider | The depth `input type="range"` has no styling (`pages/network.tsx:296`), so it takes the browser's default accent. | present | pending (`g01b`) |
| `bg-indigo-600` sub-tab toggle | Still `bg-indigo-600` (`TrustGraphTab.tsx:44`). | present | pending (`g03`) |
| Ring not drawn; chords inconsistent; lines cross labels | `CommunityRingGraph` draws node circles and chords but no ring outline. | present (no ring outline) | pending (`g03`) |
| "How memory fades" panel pushes the graph below the fold | The tab renders the memory legend and the re-warming nudge before the graph, in a box at least 600 px tall (`TrustGraphTab.tsx`). | present in code | pending (`g03`, fold at 900 px) |
| Graphs float small in oversized boxes on phone | Layout question. | pending (phone captures) | pending |
| SE PDX: Maria has no ties and the graph says nothing | Fixture confirmed: Maria's memory in Southeast PDX Helpers has 0 bonds (local run, 2026-12-24). | data confirmed | pending (`g04`) |
| Portland Mutual Aid: the steward has no bonds | Fixture confirmed: David Rodriguez is in the ring payload with no link (local run). | data confirmed | pending (`g03`) |
| Across communities: Maria's two communities render as two unconnected circles | Layout question. | pending (`g02`) | pending |
| "You're bonded with 5 of 9 members here" reads as progress | Still built from counts (`CommunityRingGraph.tsx:266-269`). | present | pending |
| Profile karma copy "stay engaged" | Still there (`pages/profile.tsx:641`, was :638). | present | pending |

## New findings (only what the audit did not list)

1. **Between a load and the nightly sweep, two views disagree about the same bonds.** The fixture's Maria–Priya
   and Priya–Elena exchanges are 120 days old by design (`manifest.ts`, `exchange.maria-priya-1`), so their
   strength is already below the disappearance threshold when the fixture loads (0.71 of it in a local run).
   The ring's payload (`GET /trust/graph/:communityId/full`) still draws them, as "nearly forgotten", because a
   below-threshold edge that "slips through" is shown as the weakest visible state
   (`social-graph-service/src/services/disclosureProjection.ts`, `toRelationshipState`). Maria's memory for the
   same community (`GET /trust/me/memory`, which feeds the re-warming nudge) leaves them out. The cleanup service
   deletes such edges at 04:30 each day (`cleanup-service/src/index.ts`, `sweepDeadTrustEdges`); the capture job
   does not run it, so `g03-ring-dense` shows both lines. Until a sweep, a reader can see a faded line while the
   panel and the nudge say nothing is fading. A question for the redesign, not yet a bug entry; the concepts draw
   the same two lines so they match the capture.
2. **Dark preference is ignored by every graph** (above). Decide in the redesign whether the web app gets a dark
   palette at all; the graphs should follow that decision, not lead it.
3. **The low-contrast label colour is shared** by four renderers, not only the ego view, so the fix is one shared
   token, not four edits.

## Two concepts on the same facts

[concepts/map.svg](concepts/map.svg) and [concepts/organic.svg](concepts/organic.svg) draw the same thing: the
ten members of Portland Mutual Aid Network and the eight relationships the product discloses to Maria, taken from
the fixture's ring payload (six strong; Maria–Priya and Priya–Elena drawn as nearly forgotten, see finding 1; David with no ties). Both use
the same fixed alphabetical order around the ring, so only the treatment differs; ordering by connectivity stays
the open ADR-083 question. Every person is the same size and nothing carries a number. Each answers one question,
"How is Maria woven into Portland Mutual Aid?", as the analog-metrics entry proposed.

| Criterion | Map-like (A) | Organic (B) |
|---|---|---|
| Visual hierarchy | Clear: Maria's ties in green, others' in teal, fading dashed grey; the ring is drawn. | Clear: Maria's ties terracotta, others' green, a warm halo on Maria. |
| Curves and crossings | Straight chords cross near the centre (Theo–Lena crosses two of Maria's ties and the Priya–Elena line). | Curves bow inward, which moves crossings off the labels but bunches Maria's five ties where they arrive. |
| Spacing and type | Sans serif at 18 px, generous ring; reads as an instrument. | Serif at 19 px, softer, closer to the village voice of the site. |
| Palette and contrast | Labels 12.5:1 on cream; faded line 4.55:1. | Labels 11.2:1; faded line 3.58:1 (above the 3:1 needed for graphics). |
| Fading | Dashes read as "less there" but also as "planned". | Broken, uneven dashes read as weathered, closer to the audit's "decay as texture" idea. |
| Phone | Scaled to 390 px, names drop to about 10 px. | The same. Neither concept is a phone layout; the redesign needs one rather than a scaled desktop drawing. |
| Story fidelity | Shows the warm route in (Maria knows James, who knows Elena) only if the reader traces it. | Same facts; the curve shape does not add meaning. Neither invents a relationship. |

My lean, for the maintainer to decide: the map-like structure with the organic treatment's weathered fading and
type, because the drawn ring and straight chords make the ring readable as an instrument, while the weathered
texture carries decay better than plain dashes. Revisions are the other answer.

## Recommendation for the deck

An actual graph goes into the deck only if it passes both the story and the visual review. On the code alone, the
ring and ego views would fail the visual review today: names at 1.40:1 and an invisible "you" ring are
accessibility failures the maintainer made acceptance criteria. Unless the captures show otherwise, end the main
deck at scene 9 and leave the network scene for the redesign sprint.

## Redesign follow-ups, in order

1. One shared label colour that passes 4.5:1 on cream in all four renderers, and a visible "you" marker (fixes the
   two accessibility failures).
2. A phone layout for each instrument, not a scaled desktop drawing; labels at least 12 px on a 390 px screen.
3. Legends with line samples next to the graph; the memory explanation moved so the ring sits above the fold.
4. Brand-coloured controls (the sub-tab toggle and the depth slider) and an ego subtitle that follows the depth.
5. A drawn ring with one chord style, then the bridge view for people in two communities.
6. Decide which view owns "fading" (finding 1) so the ring, the memory panel and the nudge give one answer.
7. Replace "bonded with N of M" with wording that does not read as progress, under the open caption-versus-score
   question.
