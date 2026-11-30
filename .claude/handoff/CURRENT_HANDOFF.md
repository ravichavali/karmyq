# Between sprints — Sprint 146 shipped (v11.119.0); Sprint 147 not yet planned — Handoff

**Date**: 2026-11-30
**Outcome**: shipped. Sprint 146 (Expo SDK-57 drift #329, the deepmerge alert #178 close-out, and the bundled BUG-110
test fix) is merged and deployed. This branch carries its post-merge record, which rides with the next product PR
(never a docs-only master push).

## Ownership and base

| Field | Value |
|---|---|
| **Branch** | `agent/claude/sprint-147-planning`, cut from `origin/master` `d9ae85ac` (fetched 2026-11-30) |
| **Base** | `origin/master` `d9ae85ac` = Sprint 146, [PR #343](https://github.com/ravichavali/karmyq/pull/343), v11.119.0 |
| **Active editor** | Claude (post-merge record, 2026-11-30). The next sprint's planner takes over; one editor at a time in the shared Windows checkout |
| **Reviewer role** | A non-author (Codex) reviews the next sprint's spec and plan |
| **Owned paths** | The Sprint 146 post-merge record: this handoff, its archive, and the `docs/BUGS.md` BUG-110 status. The next sprint adds its own paths |
| **Shared resources needed** | None allocated. The next sprint's version, merge slot, any ADR number, dependency work and demo-data operations each need their own maintainer yes |

## Links

- **Shipped record**: [archive/2026-11-30-sprint-146-expo-drift-SHIPPED-v11.119.0.md](archive/2026-11-30-sprint-146-expo-drift-SHIPPED-v11.119.0.md)
- **Spec / plan for the next sprint**: none yet

## Quick Start

1. Read [CLAUDE.md](../../CLAUDE.md), then confirm live state: `git fetch origin`, `gh pr list`,
   `git log --oneline origin/master -3`. Master should be `d9ae85ac` unless something merged since.
2. Reuse this branch (`git switch agent/claude/sprint-147-planning`). If master moved, update it with a merge commit,
   never a rebase.
3. Confirm the first daily `expo-sdk-drift.yml` run on the new master is green (due 2026-12-01 07:15 UTC):
   `gh run list --workflow expo-sdk-drift.yml --limit 3`. Its runs on `95d5e8c1` failed on the nine pins Sprint 146
   fixed. If it is red, read which rows it names before anything else: Expo's live map may have moved again.
4. Plan Sprint 147 with the `sprint-planning` skill once the maintainer names the goal. The open candidates are
   below. The spec, plan and handoff go on this branch with the post-merge record.

**Next unchecked task**: the daily drift-run check (step 3), then the maintainer picks the Sprint 147 goal. Nothing
is executable until then.

## Blockers and decisions

- **Blocker**: no Sprint 147 goal yet; the maintainer decides.
- **Decision (2026-11-25, maintainer)**: keep the now-inert `"@expo/cli": { "zod": "4.6.6" }` override as a guard
  for any `@expo/cli` that declares a runtime `zod ^3` (ADR-059 Sprint 146 note). Retiring it needs a
  dependency-lane yes.
- **Decision (2026-11-30)**: the release was approved ("Approved — merge PR #343 and deploy"), and the admin-override
  merge got its own "Yes, admin merge". Neither carries over to the next PR.
- **Decision (Sprint 145, 2026-11-23)**: D1 an active invitee gets a no-write 200; D2 an invitation promotes a pending
  applicant; D3 any live active member may admit someone to a private community. Shipped; do not re-debate.

## Open candidates (carried forward)

- **[BUG-109](../../docs/BUGS.md) (security, untriaged).** Invitation generation mints codes for any community
  without a live-membership check and inflates `total_invitations_sent`
  (`services/social-graph-service/src/routes/invitations.ts:12-94`; the Sprint 145 acceptance side already refuses
  outsider-minted codes). The natural follow-up on the same surface.
- **[BUG-107](../../docs/BUGS.md).** Staff direct-add consent gap; deferred.
- **Last-slot winner order (BUG-110 follow-up).** The Sprint 145 last-slot races leave the winner to whichever
  trigger update runs first, so a green run proves only the branch that ran. The staff-add case's staff-win branch
  is not yet known to have run. Making each case run both winner orders would prove both branches every run.
- **Sprint 145 review candidates (not filed).** Guessable 4-hex invitation-code suffix; a refused acceptance lands
  on discovery without saying why; deferred minors (shared social-graph test builders, integration `as()` helper,
  `MEMBERSHIP_CHANGED` wording, untrimmed code lookup, `liveRole.ts` `db` doc placement).
- **Inert `@expo/cli` zod pin (Sprint 146).** `@expo/cli` 57.0.35 lists `zod` only as a devDependency, so the scoped
  override applies to nothing in this lock. Retiring it means removing the override, rewriting the sprint-131-d9
  zod case and adding an ADR-059 note, with a dependency-lane yes. Any bump that brings a runtime `zod ^3` back
  needs the Sprint 134 consumer check, and adding `expo-mcp` means checking its `zod`. A d9 tripwire (fail if the
  lock's `@expo/cli` gains a `zod` dependency) is an option.
- **Committed drift-splice tool (Sprint 146 /simplify).** Every Expo drift sprint (S131, S134, S146) re-types the
  closure, reverse-scan, splice and diff scripts from plan text. A committed, tested `scripts/` tool would end that.
- **`edgesOut` cwd gotcha (Sprint 146 /simplify).** Plain `npm ls --all` crashes from a lowercase `c:\` cwd and
  completes from `C:\`. It belongs in `docs/gotchas/` with a machine check (the `learned` skill).
- **Landing generator churn (pre-existing cause).** Every regeneration rewrites `architecture.json` (timestamp),
  `build.json` (sha, date, and `adrCount`, 99 tracked vs 104 counted) and `adr-010` (CRLF → LF). A one-off refresh
  or a generator fix would end the churn.
- **Ledger provenance (Codex review of #343).** Rows that named a commit for evidence taken before it existed were
  relabelled. Recording each run's `git rev-parse HEAD` (as `pcc*.head` did) when it runs would prevent the class.
- **Gotcha candidate (not filed).** A bare supertest request is a thenable without `.finally`; needs a
  `docs/gotchas/` entry with a machine check.
- **Pre-existing doc defects.** `tests/claude.md` says the TDD promoter "runs as root `posttest`", but `.npmrc`
  `ignore-scripts=true` stops npm from running it. The `docs/adr/README.md` ADR-059 index line still says the
  Sprint 128 amendment is "deployment pending". Earlier shipped archives (Sprint 145) use relative links one level
  too shallow for `archive/`.
- **Stale status headers (pre-existing).** `docs/BUGS.md` BUG-034, BUG-036 and BUG-037 still say "pending deploy";
  check each against its deploy before changing it.
- **CI image matrix.** `ci.yml` builds seven service images but not social-graph-service; deploys are unaffected
  (`scripts/deploy.sh` builds all on the server).
- **Parked `origin/lane/lanes-provenance`.** Design, PR-1 plan and lane file exist only on that branch; its old
  ADR-098 number is taken on master, so any ADR needs a fresh maintainer allocation.
- **Branches.** GitHub auto-delete is OFF. `agent/claude/sprint-145-planning` and `agent/claude/sprint-146-planning`
  (both merged) still exist on the remote; deleting them is the maintainer's call.
- **Carry-forward.** Governance rotation, revocation, delegation and opposition; close and expiry notifications;
  legacy member-handler error envelopes; mobile revival debt (BUG-041 blocks shipping the app); the demo
  platform-admin grant and smoke (separate authorization); Sprint 144 review minors.

## Verification references

- PR #343 merged 2026-11-30T18:59:20Z as squash `d9ae85ac` (observed 2026-11-30).
- [CI/CD 46490276078](https://github.com/ravichavali/karmyq/actions/runs/46490276078): success, 14/14 jobs, Deploy
  to Demo included; all nine services healthy; no migration applied (observed 2026-11-30).
- Open CodeQL alerts on master: 0 (observed 2026-11-30). #329 closed 2026-11-30T18:59:22Z.
- External probe 2026-11-30: `GET /` → 200; wrong-password `POST /api/auth/login` → 401 ADR-074 envelope.
- Expo drift gate on a tree identical to `d9ae85ac`, against the live map (2026-11-30): exit 0, the two registered
  jest divergences only. The daily workflow run on the new master is still owed (Quick Start step 3).
- Full evidence: the shipped archive linked above.

⚠️ **GitHub status goes stale.** Re-derive PR and deploy state before trusting anything here.
