# Sprint 161 implementation plan — story, graphs, framework pilot

**Goal:** Draft an honest exchange deck, establish a graph art direction, and pilot read-only sprint orientation.
**Architecture:** Separate screenshot artifacts (PR A) and a read-only CLI (PR B) from product code.
**Tech Stack:** Markdown, Playwright, Docker Compose, SVG, Node.js and Jest.
**Subagent models:** Claude Duet reviews and builds; Codex plans and reviews PRs. Use the session model for delegated judgment.
**Release:** No-deploy. Follow the [design](../specs/2026-12-23-sprint-161-story-and-graphs-design.md) and [handoff](../../../.claude/handoff/CURRENT_HANDOFF.md). Start only after planning PASS and Step 5f checkout verification.

## File Map

- PR A: docs/design/sprint-161/README.md, deck.md, graph-review.md, captures/manifest.md and referenced images, concepts/map.svg and concepts/organic.svg under that directory; tests/e2e/tests/13-sprint-161-capture.spec.ts and, if needed, tests/e2e/playwright.config.ts to keep capture opt-in; .github/workflows/e2e-tests.yml for an explicit manual GitHub-hosted capture job with artifact output, preserving its default behavior. Branches from the approved planning SHA after checking fresh origin/master. Carries this plan, its design spec, .claude/handoff/CURRENT_HANDOFF.md and .claude/handoff/archive/2026-12-23-sprint-160-closeout.md.
- PR B: scripts/sprint-facts.js, scripts/claude.md, tests/regression/sprint-161-sprint-facts.test.ts. Branch from fresh origin/master; record checkpoints in the PR description without editing CURRENT_HANDOFF.md.
- Both: CONTEXT.md and registry.json N/A; no service contract change. Blocking tests belong in regression, not tests/tdd. Use .github/pull_request_template.md when opening PRs.

## PR A — feature/sprint-161-story-and-graphs

1. **Prepare capture.** Duet writes and pushes the runbook and opt-in Playwright suite. Extend the existing e2e-tests.yml with a dispatch mode input: default selects only the unchanged self-hosted job; capture selects only the ubuntu-latest job. Use docker compose, seed-e2e.sql for disposable journey accounts, Chromium, read-only permissions and no deployment secrets. Verify ordinary discovery excludes the capture suite, explicit selection includes it, and both job conditions are mutually exclusive.
2. **Capture and assemble.** Codex dispatches e2e-tests.yml through gh workflow run on the pushed PR A ref with capture mode. Verify runner startup, Docker, Chromium and local app reachability; download, inspect, commit and push sanitized images and provenance manifest to PR A. If dispatch or download is blocked, report the failure before claiming capture evidence. Duet assembles the deck and gallery, verifies the committed images render on GitHub and omits or recaptions unsupported claims. Artifacts are accessible to signed-in GitHub users; fictional data only.
3. **Review graphs and create concepts.** Recheck each Dec 3 IDEAS audit item as fixed, present or not observable; add only newly discovered defects. Use fictional curatedDemo on a disposable local stack for newcomer/sparse, bridge and dense views. For fading, backdate the relevant timestamps in the local fixture and verify the displayed state. Cover the spec's view/theme/viewport matrix, separating beauty, story, and accessibility findings. Compare two committed SVG concepts on the same fictional curatedDemo facts as the actual captures; verify GitHub renders both. Leave connectivity ordering and caption versus score open under ADR-081, ADR-083 and the trust-graph guide. Recommend an actual deck graph only if both story and appearance pass.
4. **Document and finish.** Verify fixture/capture reproducibility, report prioritized redesign follow-ups, and carry the final Sprint 160 record. Follow the shared finish sequence below.

### PR A build notes (Claude Duet, 2026-12-24)

Decisions made while building, recorded so the PR review starts from them:

1. **Round 3 note N1.** The hosted capture job is the only place with a browser, so it produces the graph gallery too: after the journey phase it loads curatedDemo through the guarded curated reset, captures the gallery, loads the fixture again with its anchor 60 days back (the fading variant; trust strength decays with age), and captures again. Task 3's "disposable local stack" is that job. Added for this: tests/e2e/capture/ (journey.ts, shoot.ts, load-curated-demo.ts, write-manifest.js), provision_capture_db_marker in scripts/lib/disposable-db-marker.sh, tests/regression/sprint-161-capture-guard.test.ts (pins the guard and the job split), the docs that name the marker script (its gotcha, scripts/claude.md, tests/claude.md), tests/e2e/README.md and one .gitignore line.
2. **Journey accounts.** The journey registers four fictional people through the product's own sign-up at run time instead of using seed-e2e.sql, whose accounts are named "Helper User" and read as test data on screen. They are still disposable and separate from the graph fixture; the capture job does not load seed-e2e.sql.
3. **Scope of screens.** Journey screens are what fits on the screen; graph screens are full page so a graph below the fold still shows. The web app has no dark theme, so dark is captured on desktop only, as evidence of that.
4. **Round 3 note N2.** The capture commits Codex pushes are listed in the Review packet as data the review covers.
5. **Runbook.** docs/design/sprint-161/README.md holds the operator steps, the safety checks and what was and was not verified before the first run.
6. **CodeQL on the first push (5e0db848, Ravi chose to fix before the capture run).** Rule: capture helpers reach only the local stack and fixed paths. Request forgery in journey.ts: service addresses are now fixed loopback constants, `call` refuses any non-loopback URL, and response ids are checked before they enter a path. Path from input in write-manifest.js: it takes no argument and reads one fixed folder. Incomplete escaping: table cells escape backslashes before pipes. Sweep: every file under tests/e2e/capture and the capture spec, for environment-built URLs and caller-supplied paths; shoot.ts and the loader already use fixed paths and the loader's only URL is the guarded database URL. The guard test now also pins the fixed addresses and the escaping.
7. **Runner image.** The first capture run (at 90c70876) failed installing Chromium: `ubuntu-latest` is now Ubuntu 26.04 and Playwright 1.57 does not support it. The job pins `ubuntu-24.04` (still GitHub-hosted Ubuntu, the maintainer's choice); upgrading Playwright would be dependency work for the dependency holder. The spec, handoff and runbook say so.
8. **First screens read (run 51680528001, captures `c8020402`).** 69 of 74 images serve the deck and gallery. Retaken in the next run: the feed and requests tours covered four dashboard screens (the suite now marks every tour in lib/onboarding/workflows.ts seen; the guard test pins the list); the conversation is on the helper's Helping tab, not the request page; settings are under `?tab=settings`, not `/admin`; the connected, karma, memory and people screens are now full page; and the split tool's graph needs an open proposal, which the suite now opens through the API as the last capture of each phase. The deck and graph review are written from the valid screens.

## PR B — feature/sprint-161-framework-pilot

1. **Measure before automating.** Reconcile the Dec 9 and Dec 14 IDEAS entries against Sprint 156 tools, Sprint 159 anti-churn and existing CI. Include the axios floor, scheduled audit and maintainer ADR-059 decision. Record observed repeated effort or unknown, rank options at Sprint 161 closeout and defer broader changes until after Sprint 162.
2. **Pilot the tool.** Emit Git and optional GitHub facts, handoff references, provenance and freshness without fetching or writing state. A pending PR contradicted by observed merge evidence is a mismatch; a missing gh/GraphQL/API/network or otherwise unavailable fact is unknown. REST evidence is sufficient. Never claim an atomic snapshot. Test contradictions, unavailable inputs and clean versus dirty worktree in the root regression suite. Leave interpretation and sprint assignment to the agent.
3. **Document and finish.** Document node scripts/sprint-facts.js in scripts/claude.md without changing package.json; include invocation, output and offline behavior. Codex runs Windows validation on Ravi’s workstation at the pushed implementation head; Duet records Linux validation. Follow the shared finish sequence below.

## Shared finish sequence — both PRs

1. **SDLC gates.** Run npm test and process-reviewer once against the full branch diff. Record the outcome, findings and dispositions.
   - /simplify: verify and log reviewed SHA and outcome.
   - /code-review: verify and log reviewed SHA and outcome.
   - /security-review: verify and log reviewed SHA and outcome, including redaction or read-only scope.
2. **Final verification.** Run final type check and bash scripts/pre-commit-check.sh. Retain hooks; log SHA, commands, exits and unavailable checks. Checkpoint at most every three tasks and before long suites or review.
3. **Open PR and hand off.** Use .github/pull_request_template.md; fill Review packet and Validation ledger, push and give Codex the exact PR head under Steps 5d–5f. No merge or deploy requested.
