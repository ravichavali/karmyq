# Active lanes — Sprint 163, community rules that hold

**Goal:** A founder's join choice works, members alone read full settings, and split and fusion votes stop at their stated time.

| Branch | Lane file | State |
| --- | --- | --- |

No lane is open. Merged and deployed: PR C, votes that end ([merge record](archive/2026-12-30-sprint-163-pr-c-votes-that-end-merge-record.md)), then PR A, who can read and join ([merge record](archive/2026-12-30-sprint-163-pr-a-who-can-read-and-join-merge-record.md)). **Next is PR B**, only real controls: it gets its row and lane file when its branch is cut.

## Quick Start

1. Match your branch to a row and work from that lane file. Edit only your own lane file, never this table ([the rules](README.md#parallel-lanes-two-checkouts-on-two-machines)).
2. Planning review: 3 rounds, PASS at `41ba001a`. The settled design, critical notes and shared files are in the [planning record](archive/2026-12-30-sprint-163-community-rules-planning.md). Read its "Settled design and critical notes" before you build.
3. Versions come from live master at merge time. One merge at a time, each on the maintainer's explicit word, after the last deploy is healthy.

## Notes carried from planning round 3

1. **A:** `packages/shared/src/privacy/personFields.ts`: members also receive the `non_member` list. Move the fusion fields to `member`; emptying the list alone would hide the proposal from members.
2. **A, B, C:** each changed ADR page needs its hash updated in `tests/fixtures/sprint-151/adr-json-baseline.json`. A and C both edit that file.
3. **A, B:** the maintainer has no local environment, so the screen check runs on the demo after the deploy. The PR lists steps that work there, with no direct database change.
4. **C:** recheck the 30-day cooldown inside the nudge's lock, because a reread value would let two crossing jobs nudge twice.
