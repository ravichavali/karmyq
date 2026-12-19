# Sprint 157 post-merge records — next: Sprint 158 planning (Codex plans)

**Date:** 2026-12-19
**Branch:** `docs/sprint-157-post-merge`, from master `85fe6671` (v11.132.0).
**Status:** Sprint 157 is closed. PR A ([#361](https://github.com/ravichavali/karmyq/pull/361), `db32aed3`, v11.131.0) and PR B ([#362](https://github.com/ravichavali/karmyq/pull/362), `85fe6671`, v11.132.0) are merged and deployed; see the [Sprint 157 merge record](archive/2026-12-19-sprint-157-android-emergency-drill-merge-record.md). No sprint is in flight.

## Quick Start

1. Read this handoff and the Sprint 157 merge record.
2. Sprint 158 starts from this branch so the post-merge records ride with its first PR: `git fetch origin`, then
   `git switch -c feature/sprint-158-{slug} origin/docs/sprint-157-post-merge`. Do not push docs-only changes to master
   (every master push deploys).
3. Plan with `.claude/skills/sprint-planning/SKILL.md`, Steps 1 to 6. For Sprint 158 the roles are swapped (below).
4. Merging, deploying and demo data operations still need the maintainer's own word.

## Roles for Sprint 158

The maintainer said on 2026-12-18: "I will let codex plan the sprint. You review the plans, You implement and codex
reviews implementation."

| Step | Agent |
|---|---|
| Sprint planning, Steps 1 to 5b (brainstorm with the maintainer, spec, plan, handoff, self-audit) | Codex |
| Planning review, Step 5c (with Step 5e on each finding) | Claude |
| Implementation, the four gates and the PR | Claude |
| PR review, Step 5d | Codex |

The Step 5c and 5d rules are unchanged: full rounds 1 and 2, a P1-only stop rule from round 3, and the cap that sends
open P1s to the maintainer.

## Post-merge records in this branch

- Sprint 157 handoff archived as a merge record, with the merge, review and deploy evidence.
- ADR-113 marked Implemented (partial: the native release APK is not inspected), in the ADR and the index; landing
  pages regenerated.
- BUG-139, BUG-140 and BUG-141 marked deployed with Sprint 156 (#360, v11.130.0, 2026-12-17); they still said "not
  deployed".
- The two comments Codex's final PR B note named (`fixture/server.js` `flushFolder` and the flush test) now say Windows
  can open a folder but refuses to flush it (EPERM). Comments only.

## Waiting on the maintainer — do not start without authorization

- **Demo stories:** about 2026-12-25 they reach deletion (measured 2026-12-17, not checked again). Rotating them is a
  demo data operation.
- **Dependabot alerts #195 and #196 (SLA 2026-12-30):** PR A shipped the fix, but closure is not verified. The alert
  APIs return HTTP 403 to agent sessions; the maintainer reads them.
- **Remote branch `feature/sprint-157-android-emergency-drill`:** merged, not deleted yet.
- **Android acceptance:** the two-emulator drill and the native release APK inspection need a machine with the Android
  SDK, `adb` and hardware acceleration. The maintainer has the purchase list (2026-12-18): nothing for the simulation;
  two Android phones and data cables for real devices (the guide needs physical-device steps first); Bluetooth LoRa
  radios only once real transport is built.
- **ADR-112 (Community Decay Settings)** still reads Accepted although Sprint 155 merged it; check whether it was
  deployed before marking it Implemented.

## Candidates for Sprint 158 (not decided; the maintainer picks)

- Open bugs in `docs/BUGS.md`, including BUG-137, BUG-138, BUG-142 and BUG-144 to BUG-148.
- The four Sprint 156 self-check notes (Sprint 156 merge record, Follow-ups).
- Sprint 157 follow-ups: the shared `apps/mobile/utils/storage.ts` swallows write errors (touches sign-in storage);
  physical-device steps for the drill guide; the Sprint 156 post-merge comparison that could not be run.
- The emergency drill's follow-on from the Sprint 157 design: two Android phones with real BLE-connected radios, then
  iPhone. Hardware is not yet bought.
- Recent entries in `docs/IDEAS.md`.

## Facts derived at the time they are needed (never reserved here)

- Version: master is v11.132.0. The next release bump comes from live master when the PR is ready.
- ADR numbers: ADR-113 is the highest on master `85fe6671`. Check master and open PRs before using the next number.
