# Sprint 162: screenshots after the link and Split fixes, and the public site's pictures

Reviewer documentation for the Sprint 162 pull request. Why the review rounds failed, and what the design does about it:
[design review](design-review.md).
[Design](../../superpowers/specs/2026-12-28-sprint-162-community-reliability-design.md) ·
[plan](../../superpowers/plans/2026-12-28-sprint-162-community-reliability.md) ·
[Sprint 161's capture record](../sprint-161/README.md), which explains how the job works and what keeps it safe. That
record and its images stay as they are; this sprint's run gets its own folder.

| What | Where | Status |
|---|---|---|
| This sprint's capture run | `captures/manifest.md`, `captures/images/` | Run 52587829514 at `c9aa2c4e`, committed as `5b17912e`: 74 views, 0 missing. Pages and suite changed after it (review rounds 1 and 2). Run 52615095635 at `ca090137` was checked, 74 views and 0 missing, but never published. Run 52634692673 at `49586e5b`, committed as `a118b675`: 74 views, 0 missing; the suite's check of what a graph shows changed after it (review round 3). **Current: run 52656747955 at `c052e0a3`, committed as `3750f67c`: 74 views, 0 missing** |
| Pictures on karmyq.org | the table below | Waiting for the maintainer's sign-off, before merge |
| Deck captions | [deck.md](../sprint-161/deck.md) | Rechecked 2026-12-29, below |

## What changed in the capture suite

- **Old links are opened as written.** Settings (`j11`) opens `?tab=settings` and Split (`g09`, `g09b`) opens
  `?tab=fission`, with no click. The address must end on `tab=stewardship` and the right `section`, or the screen is
  listed as missing. Sprint 161 had to click its way to both (its graph-review finding 7).
- **Split must draw exactly its ten members, each once.** The suite reads the proposal's member ids from the API and
  every visible dot in the drawn graph. Anyone drawn twice, drawn without an id, left out or extra makes the screen
  missing (finding 8), and so does a proposal without the fixture's ten different members. It starts from the dots, not
  the ids, so a second dot that lost its id counts too, and it takes any svg that holds a person for a graph, however small.
- **A graph nobody can see is not a graph.** Every graph screen needs a person who shows in the picture about to be saved,
  and Split all ten. `painted.ts` takes the picture with and without each dot: if the two are the same, nobody can see it.
- **A graph's legend sits under it.** On a phone it used to run into what came next (graph-review; Codex round 1 note).
- **Names.** The job is now `Story and graph capture` and its download is `story-captures`, so the next sprint does not
  have to rename them. The suite's file keeps its Sprint 161 name.

The number of planned views is still 74.

## Runbook (Codex)

Run from the pull request's branch, at the head under review.

```bash
git fetch origin && git rev-parse origin/feature/sprint-162-community-reliability   # the head to capture
gh workflow run e2e-tests.yml --ref feature/sprint-162-community-reliability -f mode=capture
gh run list --workflow e2e-tests.yml --branch feature/sprint-162-community-reliability --limit 1 --json databaseId,headSha,status
gh run watch <run id>
gh run view <run id> --json conclusion,headSha,jobs
gh run download <run id> -n story-captures -D <empty temp dir>
```

1. **Check the run.** `headSha` is the head you meant to capture, and only `Story and graph capture` ran. The manifest
   lists 74 views, 0 missing, no `NOT verified` account and no `NOT shown` community. A missing view is a finding:
   report its reason, do not commit around it.
2. **Look at every image** before it leaves your machine: made-up names only, no address but the fictional ones, no
   code, token, password or production URL. Settings is on its Settings section. Both Split screens show ten members,
   each once, in every size and theme.
3. **Commit the full set** (`images/` and `manifest.md`, about 8 MB) to `docs/design/sprint-162/captures/` in one
   commit that names the run id and the captured head. Every manifest row links an image, so a partial set would leave
   dead links. Stop and report if the folder is over 25 MB.
4. If a step is blocked, report the exact error. Do not capture anywhere else, and never on the demo or production.

A change to a captured page or to the suite after this run needs a new run. Claude asks for it.

**Fonts.** The job refuses every host but its own, so Google Fonts never load, and every capture uses fallback fonts
(DejaVu Sans and a Times-like serif). The live app uses its own fonts, so the pictures match its layout and words, not
its lettering.

## Pictures on karmyq.org: for the maintainer's sign-off

They sit on **How it works**, right after the paragraph that says what members do, under the heading "What it looks
like." and the line "Three screens from the app, with made-up neighbors: Maya needs a hand with a couch, and Sam is new
to the community."

Each file is an exact copy of a verified Sprint 161 capture (run 52427633548 at `994e366b`; none of these screens
changed in Sprint 162). The page crops for display only.

| # | Picture | Shown | Caption |
|---|---|---|---|
| 1 | [Maya's request](../sprint-161/captures/images/j04b-request-posted--phone-light.png) | top 390 of 844 px: the whole request; the rest is empty page | Maya asks her community for a hand. |
| 2 | [Sam's view of it](../sprint-161/captures/images/j06-request-offer--phone-light.png) | top 662 of 844 px: the request, the relationship panel and the button | Sam opens the request. No past help links them yet, and Sam can still offer. |
| 3 | [Their conversation](../sprint-161/captures/images/j07-coordination--phone-light.png) | 465 px from 440 down: the conversation only; above it the full-page capture repeats the fixed header | Once Maya accepts, the two of them settle the details in a private conversation. |

The descriptions read out to people who cannot see the pictures are in `apps/landing/src/lib/landingContent.ts`
(`alt`); each says what the picture shows, quoting its words.

Left out on purpose:

- **The completed request (`j08b`)** shows five stars beside "Rate this exchange", on a page that says there are "no star
  ratings on the help neighbors give each other". The stars are private, so the page is right about what is shown and
  wrong about what is asked. Logged as BUG-150, for the maintainer.
- **Sam's karma view (`j09`)** and **the people tab (`j03`)** show email addresses (fictional), so they would need cutting.
- **The graphs** wait for the redesign ([graph review](../sprint-161/graph-review.md#recommendation-for-the-deck)).

`apps/landing/tests/regression/sprint-162-story-assets.test.ts` fails if a picture on the site is not byte for byte a
verified capture, if a crop leaves its image, or if the words are missing. The root
`tests/regression/sprint-162-landing-rendered.test.ts` opens the built page in a browser and fails unless it draws exactly
these three, each filling its frame with its caption under it.

## Deck captions, rechecked

Read on 2026-12-29 against the final Sprint 161 images (run 52427633548), scenes 1 to 9, 11 and 12: every caption is
supported by its screen. Two notes:

- Scene 3's screen lists the members' email addresses in its table. They are fictional, but crop to the community card
  if the scene is ever used outside the repository.
- Scene 11 can now be opened by its old link. The match and session expiry fields that BUG-135 removed
  were inside the closed Advanced section, so its picture does not change.

Graph-review finding 6 (Split draws the viewer's own ties, not the community's) is not fixed here.
