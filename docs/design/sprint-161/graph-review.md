# Graph review: how the network graphs look and what they say

**Status:** draft for review. The December 3 audit is rechecked against the code at this branch and against the
screens from capture run 51680528001 at `202549b3` (`captures/`, 74 images); run 51709754157 at `58d82422` replaced
them without changing any graph screen, and run 51719933003 at `35a8b39` (80 images) added the split tool's graph
(`g09`, `g09b`), which the first two runs missed (finding 7 says why). Beauty, story and accessibility are judged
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
| Trust Graph HEB (`TrustGraphHEB`) | community stewardship, split tool (organizers), drawn only for an open split proposal | `g09-trust-graph-heb` as David Rodriguez (organizer), `g09b-trust-graph-heb-member` as Maria Reyes; both with `-fading` | dense; fading (run 51719933003) |

**Dark theme is not supported on the web.** The web app has no dark palette: `dark:` variants appear on seven lines in the whole
frontend, all on activity cards and one modal, none in a graph component. The dark captures document that the
graphs render in the light palette under a dark system setting; that is the finding, not a defect of the capture.
All ten dark captures (five views, fresh and fading) are byte-for-byte identical to their light versions.

## December 3 audit, rechecked

Status: **present** (the code still does it), **fixed**, or **not observable** (neither code nor capture can show
it). "On screen" is filled in from the captures.

| Audit item | Code at this branch | Status | On screen (run 51680528001) |
|---|---|---|---|
| Node labels `#cbd5e1` on cream, about 1.4:1 | Still `#cbd5e1` in `EgoOrbitGraph.tsx:233`, `CommunityRingGraph.tsx:236`, `CommunityHubGraph.tsx:185`, `ArrivalGraph.tsx:145`; 1.40:1 on the cream surface `#faf8f3`, against the 4.5:1 WCAG AA asks for text. | present, wider than reported | Names are faint on every graph view, desktop and phone (`g01`, `g02`, `g03`, `g05`, `g08`, journey `j02`). |
| "You" focus ring `#f8fafc`, invisible on cream | `PERSON_COLORS.focusRing` is still `#f8fafc` (`graphVisualEncoding.ts:16`), 1.01:1 on cream; `reading-the-trust-graph.md` promises a white ring. | present | Maria is a green dot with no visible ring (`g01`, `g03`). |
| Ego depth 2–3: outer hops pile onto 12 o'clock | Layout in `egoOrbitModel.ts`. | present | At depth 3, Elena and Fatima sit straight above Maria on the 12 o'clock axis, and the line from Sophia to Elena crosses the middle (`g01b`). |
| Subtitle says "first-degree" at depth 3; empty outer orbit drawn | The ego blurb is fixed text (`pages/network.tsx:23`). | present | `g01b` reads "Showing 7 people within 3 hops" under "You and your first-degree connections". Three orbits are drawn and each holds someone (Fatima Alhassan alone on the outermost), so the "empty outer orbit" part does not show in this fixture. |
| Profile legend overprints "Explore your full network →" | Link at `BelongingSection.tsx:145`. | present | The link text sits on top of the legend's second line (`g06`, desktop). |
| Community tagline repeats the name above the graph | Layout. | present | "Portland Mutual Aid Network" is followed by "\"Portland Mutual Aid Network\"" in italics (`g03`, `g05`); Southeast PDX Helpers does the same (`g04`). A community with its own description shows that instead (journey `j03`). |
| Legends are coloured words with no line samples | Memory legend is text only (`TrustGraphTab.tsx`, `MemoryLegend`). | present | The memory legend under the ego and ring views names its line styles in words with no line samples (`g01`, `g01b`, `g05`; `g03` adds a dot for "You"). The hub legend lists six encodings (your community, connected community, fission lineage, woven bridge, dormant bridge, size) while the screen shows two circles and no line (`g02`). The split tool's legend does show colour dots and line marks (`g09`, `g09b`). |
| Browser-blue depth slider | Unstyled `input type="range"` (`pages/network.tsx:296`). | present | Blue slider on `/network` (`g01`, `j10b`). |
| `bg-indigo-600` sub-tab toggle | Still `bg-indigo-600` (`TrustGraphTab.tsx:44`). | present | Indigo "This Community" / "My Network" toggle (`g03`, `g05`). |
| Ring not drawn; chords inconsistent; lines cross labels | `CommunityRingGraph` draws nodes and chords, no ring outline. | present | No ring outline; chords curve by different amounts; Lena–Theo crosses Maria's ties and passes near labels (`g03`). |
| "How memory fades" panel pushes the graph below the fold | Legend and nudge render before a box at least 600 px tall. | present | On a 1440x900 screen the ring starts at about y=970, below the fold (`g03`); with the re-warming nudge it moves lower (`g03-…-fading`). |
| Graphs float small in oversized boxes on phone | Layout. | present | On a 390 px phone the ring's names are about 10 px and the graph box leaves a band of empty space below the ring (`g03`, phone). |
| SE PDX: Maria has no ties and the graph says nothing | Fixture: 0 bonds for Maria there (local run). | partly fixed | The ring now says "No bonds here yet — help someone to start weaving in" under the graph (`g04`), but still does not point to Sophia, whom Maria knows from Portland. |
| Portland Mutual Aid: the steward has no bonds | David has no link in the ring payload (local run). | present | David Rodriguez is on the ring with no line (`g03`). |
| Across communities: Maria's two communities render as two unconnected circles | Layout. | present | Two circles, no line between them, labels faint (`g02`). |
| "You're bonded with 5 of 9 members here" reads as progress | Built from counts (`CommunityRingGraph.tsx:266-269`). | present | Shown under the ring (`g03`); the My Network view in the community (`g05`) does not show it. |
| Profile karma copy "stay engaged" | `pages/profile.tsx:641`. | present | "…understand your activity patterns and stay engaged." in the Privacy First box (`g06`). |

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
2. **The relationship panel draws people but says no path.** Before Maria offers on Lena's request, the panel
   draws Maria's ties and Lena on the right, and below them says "No completed-help path is visible within 6
   degrees" (`g07`). The picture and the sentence can read as contradicting each other. Sam's panel in the journey,
   with no shared history, shows only two dots and the same sentence, which reads clearly (`j06`).
3. **The fading set shows the nudge working.** At 60 days older, Maria's Portland memory has one nearly forgotten
   bond and the "Close to being let go" panel names Amina (`g03-…-fading`, `g05-…-fading`), above the graph.
4. **Dark preference is ignored by every graph** (above). Decide in the redesign whether the web app gets a dark
   palette at all; the graphs should follow that decision, not lead it.
5. **The low-contrast label colour is shared** by four renderers, not only the ego view, so the fix is one shared
   token, not four edits.
6. **The split tool draws the viewer's own ties, not the community's.** `FissionTab` loads
   `GET /trust/graph/:communityId`, which is the ego network centred on the caller; the full community graph is
   `GET /trust/graph/:communityId/full`. In the fixture, Portland's only organizer, David Rodriguez, has no ties, so
   his split tool draws no ties at all (`g09`: ten members on the ring, no lines), while the full graph has 10 members
   and 8 ties and Maria's view draws her own 5 (`g09b`). A steward dividing a community needs the whole community's
   bonds; today the organizer sees none of them and each member sees only their own.
7. **Old Stewardship links lose their section.** *Fixed in Sprint 162.* `?tab=settings` and `?tab=fission` resolve to a Stewardship
   section, but the page then rewrites the URL to `?tab=stewardship`, and that second pass clears the section before
   the community finishes loading (`pages/communities/[id].tsx`, the tab effect). Two runs opened Decisions for
   `j11` and `g09`; run 51719933003, which opens each section with its own button, shows Settings and Split. The
   cause is read from the code, not tested in a browser here. ADR-068 promises old links open where they meant to.
8. **The split tool draws everyone in the viewer's trust graph twice, the viewer included.** *Fixed in Sprint 162.* Since Sprint 153 the
   trust graph names people by `user_id` (`disclosureProjection.ts`, `projectPersonNode`), but `FissionTab` still
   matches graph people to proposal assignments by `id`. No graph person matches, so every assignment is added again
   as a new node, and the graph's own people are drawn a second time as grey, dashed "no connections" dots. In `g09b`,
   Maria, James, Sophia, Wei, Priya and Amina each appear twice; in `g09`, David, who has no ties, still appears twice,
   because his trust graph holds only himself. The ties attach to the coloured copies, so the counts in
   "Member assignments" (5 and 5) are right and the picture is wrong. On both viewports the legend's last line runs
   under the "Member assignments" bar, and the fading set looks the same as the fresh one at this size.

## Two concepts on the same facts

[concepts/map.svg](concepts/map.svg) and [concepts/organic.svg](concepts/organic.svg) draw the same thing: the
ten members of Portland Mutual Aid Network and the eight relationships the product discloses to Maria, taken from
the fixture's ring payload (six strong; Maria–Priya and Priya–Elena drawn as nearly forgotten, see finding 1; David with no ties). Both use
the same fixed alphabetical order around the ring, so only the treatment differs between them. The product's ring
(`g03`) uses another order, with Maria at the top; which order to use, and whether ordering by connectivity counts as
inference, stays the open ADR-083 question. Every person is the same size and nothing carries a number. Each answers one question,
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

An actual graph goes into the deck only if it passes both the story and the visual review. The captures
confirm what the code suggested: the ring and ego views fail the visual review today, with faint names, no visible
"you" marker and, on desktop, the ring below the fold. Those are accessibility failures the maintainer made
acceptance criteria. My recommendation: end the main deck at scene 9 and leave the network scene for the redesign
sprint. The arrival screen (`j02`) is the closest to passing; it fails only on label contrast.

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
8. Draw the split tool from the full community graph (finding 6), keyed by `user_id` (finding 8), with the legend
   clear of the assignments bar.

Outside the redesign: findings 7 and 8 are bugs, not design questions. Both are small frontend fixes for a later
sprint; finding 8 makes the split tool's picture misleading today, so it should not wait for the redesign.
