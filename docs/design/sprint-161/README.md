# Sprint 161: a neighbor helps, and the network tells a story

Reviewer documentation for Sprint 161 PR A. Nothing here is published or shipped UI.
Plan: [design](../../superpowers/specs/2026-12-23-sprint-161-story-and-graphs-design.md),
[plan](../../superpowers/plans/2026-12-23-sprint-161-story-and-graphs.md).

| File | What it holds | Status |
|---|---|---|
| [deck.md](deck.md) | The screenshot deck: one exchange from invitation to what is kept or forgotten | Every caption checked against the run 51719933003 screens |
| [graph-review.md](graph-review.md) | The graph gallery review: the December 3 audit rechecked, new findings, and the two concepts compared | Code and screen status filled in for every graph, the split tool included |
| [concepts/map.svg](concepts/map.svg), [concepts/organic.svg](concepts/organic.svg) | Two treatments of the same fictional facts | Concepts, labelled as such |
| `captures/manifest.md`, `captures/images/` | The captured screens and their provenance | Committed by the capture operator from the capture job (below) |

## How the captures are made

The screens come from one GitHub Actions job, `capture` in
[.github/workflows/e2e-tests.yml](../../../.github/workflows/e2e-tests.yml), on a fresh GitHub-hosted Ubuntu runner
(`ubuntu-24.04`: `ubuntu-latest` is now 26.04, which Playwright 1.57 does not support). The maintainer chose
GitHub-hosted Ubuntu on 2026-12-23. Codex is the capture operator, because Claude Duet's network cannot reach
the Actions endpoints. The job:

1. builds and starts the app stack with `docker compose` (the same Compose file and services as the green
   `Test Docker Build` job in `test.yml`), and checks each service's `/health` and the web app from the runner;
2. **journey phase:** registers four fictional people (Maya, Sam, Ana, Theo, at `capture.example.org`) and walks one
   exchange through the product's own APIs ([tests/e2e/capture/journey.ts](../../../tests/e2e/capture/journey.ts)),
   taking each screen between the steps that change it;
3. **graphs phase:** replaces that data with the fictional curated demo fixture through the guarded curated reset
   ([load-curated-demo.ts](../../../tests/e2e/capture/load-curated-demo.ts), build note 1 of the round 3 planning
   review) and captures every graph view as Maria Reyes, plus the split tool's graph as her community's organizer;
4. **fading phase:** loads the same fixture 60 days older and captures the graph views again;
5. writes `manifest.md` from one provenance line per image, adds a missing line for every planned view that has
   none (the plan is [tests/e2e/capture/plan.ts](../../../tests/e2e/capture/plan.ts)), and uploads
   `sprint-161-captures` (kept 7 days). This step runs even when a phase failed or never started.

Each screen is taken at desktop width (1440x900) and phone width (390x844). "Phone" is the window width only: the
browser stays desktop Chrome (no touch, mobile user agent or high-density pixels), which is enough for this app's
width-based layout but not a test of touch behaviour. A screen is saved and counted as captured only if the browser
stayed on its route, the signed-in account is the expected one, the community (where named) is visible in the page
content, the shot's own marker, which only that screen shows, is visible, and, for a graph screen, a graph with at
least one person is drawn and no loading or error placeholder is left ("Capture correctness" below). A screen that
fails any check is listed as missing, with a reason that carries no URL or id, and so is every planned screen a
phase never reached, including every screen of a phase that never started.

The suite is [tests/e2e/tests/13-sprint-161-capture.spec.ts](../../../tests/e2e/tests/13-sprint-161-capture.spec.ts).
Ordinary E2E runs never see it: `playwright.config.ts` ignores it unless `KARMYQ_CAPTURE=1`. A dispatch without
`mode=capture` runs only the existing self-hosted job, and `mode=capture` runs only this one.

### What keeps it safe

- **No real data or secrets.** The job has a read-only token, no repository secrets and no deployment step. The
  journey accounts are made up and registered at run time. The persona password is random per job and masked in
  the log. The curated fixture is the demo's fictional cast (`test.karmyq.com` addresses).
- **No traffic off the runner.** Three layers, each covering what the one before cannot see:
  - every browser context aborts requests and sockets to any host but `localhost` and `127.0.0.1` and blocks
    service workers, and the manifest lists each refused host (runs so far: only `fonts.googleapis.com`; the
    screens use the fallback fonts);
  - the browser is launched with resolver rules that answer "not found" for every other host, so a redirect hop,
    which a page route does not see, still cannot leave the runner;
  - the suite's own API calls go through one helper (`journey.call`) that accepts only loopback addresses and
    refuses a redirect instead of following it.
  The services themselves run in Docker on the runner; their own outbound calls are not part of the capture.
  The second layer has not yet run on GitHub: the next capture run is its first test.
- **No usable invitation code, and none published.** The code lives only in the job's database, which is destroyed
  with the runner, and the invite screen masks it. The job publishes only the images and `manifest.md`: no
  Playwright report, trace, video or failure screenshot is kept, a failure reason is reduced to a fixed sentence
  or a first line with its URL, invitation path and ids removed (`manifest-rules.ts`, `safeReason`), the suite's
  API errors name the path pattern (`/matches/:id`), and everything the job prints, Playwright's output and the
  service logs shown on failure, passes through one mask for invitation paths and ids (`LOG_MASK`).
- **The destructive reset cannot reach another database by accident.** `provision_capture_db_marker`
  ([scripts/lib/disposable-db-marker.sh](../../../scripts/lib/disposable-db-marker.sh)) and the loader both refuse
  to run unless `KARMYQ_CAPTURE=1`, `GITHUB_ACTIONS=true` and `RUNNER_ENVIRONMENT=github-hosted`. The loader also
  requires the fixed job URL and the nonce the provisioner just wrote, read once, read-only
  ([tests/destructive/resetTarget.ts](../../../tests/destructive/resetTarget.ts)), before it imports any reset
  module. These checks stop an accidental run; someone who sets the variables on purpose can still run it.
- **One account per browser context.** Each persona session (one test's screens for one person) gets its own fresh
  context, signed in through the login page; screens within that session share it.

### Capture correctness (design review, Step 5f rule 3)

Step 5f rule 3 asks for this review before a third patch on one invariant. It was skipped: three patches went in
first, and Codex's round 1 review of PR 371 (2026-12-28) flagged that. This review was written afterwards, on
2026-12-28, together with the round 1 fixes it describes, and the maintainer chose to record the two together for
review in round 2.

- **Invariant.** An image listed as captured shows the screen its id names; every planned view (shot, viewport,
  theme) ends with exactly one manifest line, captured or missing; nothing published carries a URL, code or id.
- **What went wrong.** Two confirmation runs (51680528001, 51709754157) listed wrong screens as captured: page tours
  over the dashboard, the request page instead of the conversation, a redirecting `/admin` route, and Decisions in
  place of Settings and the split tool. Three patches (`58d82422`, `35a8b39`, `07037e2`) each fixed the routes or
  added the one check that run had shown missing.
- **Why the checks missed it.** They proved where the browser was and who was signed in, never what the screen
  showed; only the success path was checked, so a failed check still left an image; and nothing compared the
  manifest with the plan, so a shot that was never reached simply had no line.
- **Decision.** The design can enforce the invariant in one place without a rewrite. `shoot()` runs every check
  before the screenshot and saves nothing if one fails: the route (no redirect), the signed-in account, the
  community visible in the page content, and the shot's own `shows` marker, a visible heading or section text that
  only the intended screen renders. Every shot is declared once in the spec's tables (`JOURNEY_SHOTS`,
  `GRAPH_SHOTS`), with `shows` required by type, and each phase ends by listing every planned view it never reached
  as missing (`reconcile`). Failure reasons go through `safeReason`.
- **How the failure path is tested.** The regression guard pins that each check precedes the screenshot and that
  every table entry names a marker, and tests the per-view missing count, the reason sanitising and the redirect
  refusal directly (a local server answers 302). Removing the marker check, the redirect refusal or a phase's
  reconcile makes the guard fail (checked by hand on 2026-12-28). No browser was available to test the new checks
  against real pages: the next capture run is their first runtime test, and a wrong screen there should produce a
  `missing` line.
- **Limits.** A marker is a text check: it proves the intended section is on screen, not that the screen is
  correct in every detail, so the operator still inspects every image. The markers come from the source text and
  were checked against the images of run 51836123691.

#### Round 2 addendum (written with the round 2 fixes, 2026-12-28)

Review round 2 (at `f9a5a65`, after capture run 52395453113 listed 74 captured and 0 missing) found three more gaps
against the same invariant. They share one cause: each check lived in the step it guarded, so a step that never
ran, or a check that looked at the wrong thing, left no trace.

- **A phase that never started left no lines.** `reconcile` ran in each phase's `afterAll`, and a failed fixture
  load skips the whole Playwright step. Decision: the plan moves out of the spec into
  [plan.ts](../../../tests/e2e/capture/plan.ts), the single list of every planned shot; the spec's tables spread
  its entries and add only their markers, and the manifest writer, which always runs, adds a missing line for every
  planned view with none. A phase that wrote nothing is "did not run"; one that stopped part way is "stopped before
  this screen". `reconcile` is removed.
- **A graph screen could pass on its heading.** The heading and scale caption render before and without the graph.
  Decision: graph shots are marked `graph` in the plan, and `shoot()` also requires an svg at least 200 px wide that
  holds a person (every renderer draws a person as a group with a title and a circle), with no loading, lazy or
  error placeholder left. It scrolls a lazy graph into view first.
- **Setup errors reached the log unmasked.** An API error printed its concrete path, and Playwright prints a setup
  exception in full. Decision: `call` names the path pattern, and each capture command's output goes through the
  same mask as the service logs, as does the fixture loader's. Each of those steps sets `pipefail`, because Actions runs
  an unspecified shell without it, so a failed phase still fails its step.
- **Tests.** The guard tests the writer with a run where only the journey wrote lines (both gallery phases listed
  as "did not run", 74 lines in all) and one where the journey stopped after three; that the graph check comes
  before the screenshot and covers every graph screen; the path pattern; and the mask on all three commands.
  Removing the graph check, the mask or the writer's added lines makes three of them fail (checked by hand on
  2026-12-28). As in round 1, no browser was available here: the next capture run is the graph check's first
  runtime test.

#### Round 3 follow-up (written with the fixes, 2026-12-29)

Round 3 (at `5146b5a`, capture run 52416130516: 74 captured, 0 missing) found two gaps; the maintainer chose to fix
them and have Codex check only these fixes.

- **A missing line's reason could be false.** A phase with no lines was reported as "did not run", though it may
  have started and failed before its first screen. The job now passes each phase's step outcome to the writer
  (`CAPTURE_OUTCOME_JOURNEY`, `_GRAPHS`, `_FADING`): skipped is "did not run", failed or cancelled with no lines is
  "started and failed before its first screen", and with no outcome the reason says only "saved no screens".
- **The relationship panel's screens skipped the graph check.** `j06` and `g07` show a small graph in the
  relationship panel; they are now graph screens whose drawn person must sit inside the panel itself
  (`RELATIONSHIP_LENS`, the panel's `data-relationship-context="ready"` wrapper).
- **Tests.** The guard checks every outcome's reason, the three outcome variables on the writer step, both panel
  screens' scope and the panel markup it relies on. Removing either fix fails a test (checked by hand on
  2026-12-29). The narrow check's capture run is the scoped check's first runtime test.

### Fading variant

Relationship strength decays with time since the last exchange (the `trust_edges_live` view, which divides the
age by `trust_decay_half_life_days`, 30 days by default). Loading the fixture with its anchor 60 days back keeps every fact and only ages it. In a local
run on 2026-12-24 (this branch, Linux, no browser) the whole fixture moved from 12 strong or warm bonds, 0 fading
and 0 nearly forgotten (anchor now) to 9, 2 and 1 (anchor 60 days back). Maria's Portland Mutual Aid Network
memory moved from 4 active bonds to 3 active and 1 nearly forgotten, which also brings back the re-warming nudge.
The graphs phase logs Maria's counts for each run, so the job log shows the state each gallery was taken in.
The job does not run the cleanup service, so edges already below the disappearance threshold are not swept and
the ring draws them as nearly forgotten ([graph review, finding 1](graph-review.md#new-findings-only-what-the-audit-did-not-list)).

## Operator runbook (Codex)

Run from the PR A checkout at the head you intend to capture. Report each step's result on the PR.

```bash
git fetch origin && git rev-parse origin/feature/sprint-161-story-and-graphs   # the head to capture
gh workflow run e2e-tests.yml --ref feature/sprint-161-story-and-graphs -f mode=capture
gh run list --workflow e2e-tests.yml --branch feature/sprint-161-story-and-graphs --limit 1 --json databaseId,headSha,status
gh run watch <run id>
gh run view <run id> --json conclusion,headSha,jobs
gh run download <run id> -n sprint-161-captures -D <empty temp dir>
```

1. **Check the run.** `headSha` equals the head you meant to capture; only the `Sprint 161 capture` job ran.
   A failed phase still uploads what it captured: read the job log and `manifest.md` for the reason. `manifest.md`
   lists all 74 planned views; any it lists as missing is a failure to report, not to commit around. Quote the job
   log on the PR only after checking the lines show no invitation code, id, token or URL other than localhost.
2. **Inspect every image** before it leaves your machine: fictional names only, no email address other than the
   fictional ones, no token, code, password or production URL on screen, and nothing from the real demo.
   `manifest.md` must show no `NOT verified` account and no `NOT shown` community for the images you commit.
3. **Mind the size.** Expect roughly 60 to 80 PNGs. If the folder is over 25 MB, stop and report to the
   maintainer instead of committing.
4. **Commit** the downloaded `images/` folder and `manifest.md` to `docs/design/sprint-161/captures/`, in one
   commit whose message names the run id and the captured head SHA, and push to PR A. Add only those files.
5. If dispatch, the run or the download is blocked, report the exact error to the maintainer. Do not stage
   substitute images, capture anywhere else, or use the demo or production.

Claude Duet then writes the captions from the committed images, checks that GitHub renders them, and omits or
recaptions any claim a screen does not support. The captures commit is listed in the PR's Review packet as data
the review covers, not as code (round 3 build note 2).

## Checked here, and what was not

Checked on 2026-12-24 in Claude Duet's Linux container against this branch, with the backend services run from
source against the Compose Postgres and Redis (no browser is available there):

- the ten journey API steps pass in order, end to end (community, invitation, sign-up and acceptance, request,
  offer, acceptance, three messages, completion by both people, Maya's rating, Sam's karma view);
- the loader loads the curated fixture (36 people, 6 communities) at anchors 0, 20, 40, 60, 80, 120 and 200 days,
  refuses without capture mode, and Maria and her organizer sign in with the job password;
- ordinary discovery lists 128 tests in 12 files without the capture suite; `KARMYQ_CAPTURE=1` with the file named
  lists its 11 tests; `tsc --noEmit` passes for `tests/e2e`.

Not checked here: any browser step, any screenshot, the compose image build (this container's network refuses
npm inside Docker builds), and the workflow itself. All of those run first in the capture job.

On GitHub: run 51678908896 at `90c70876` failed at the browser install (Ubuntu 26.04, see the pinned runner above);
run 51680528001 at `202549b3` passed, 74 captured and 0 missing, and Codex committed them in `c8020402`. Reading those
screens found five to retake: a page tour covered the dashboard screens, the conversation is on the helper's Helping
tab rather than the request page, the settings and connected screens needed a full page and the settings route, and
the split tool draws its graph only for an open proposal. The suite now marks every tour seen, takes those screens
there, and opens a fictional split proposal as the last graph capture of each phase.

Run 51709754157 at `58d82422` passed, 74 captured and 0 missing, and Codex committed them in `e646b799`. The tours
were gone and the conversation was on screen, but Settings (`j11`) and the split tool (`g09`) still showed Decisions:
the old `?tab=settings` and `?tab=fission` links lose their section (graph-review finding 7), and the Split button's
name includes the open-proposal dot, so an exact match never clicked it. The suite now opens both sections with their
own buttons and records the screen as missing if the section's content does not appear. Checked here on 2026-12-25
through the API: after the fixture loads, David is Portland's only organizer, the community returns the open proposal,
any member can read it, and David's split graph (his own ties) has 1 node and 0 links while Maria's has 6 and 5. So the
next run also captures Maria's view (`g09b`); graph-review finding 6 explains why the two differ.

Run 51719933003 at `35a8b39` passed, 80 captured and 0 missing, and Codex committed them in `bfa52410`. Settings and
both split views are on screen. The split views show two product bugs (graph-review findings 6 and 8); they are
recorded, not fixed, in this sprint.
