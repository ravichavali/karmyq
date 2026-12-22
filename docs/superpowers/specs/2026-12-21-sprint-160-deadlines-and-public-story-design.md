# Sprint 160: Deadline fixes and the public story — Design

**Status:** Draft for Claude Duet review. **Baseline:** cached origin/master a4a10d47, v11.133.1; recheck live before branching or assigning a release version. **Version:** unassigned.

The round-1 draft (5b1e21f0) has parent a4a10d47, not 8d530969. PR A carries the Sprint 159 closeout by preserving the 8d530969 handoff as an archive and installing the current reviewed handoff; PR B must not overwrite it with an older copy. Verify the live review ref before pushing; cached 903a905 is an ancestor, so no force push is needed if that ref is unchanged.

## Overview

Sprint 159's post-merge record identifies two expiring dependency exemptions. Fix and verify those first without making release wait for public-site work. In parallel, review all of karmyq.org, making the writing more direct and specific without flattening Ravi's voice or changing factual commitments.

**Principle:** Lead with a real neighbor and a real action. Keep the founder's Foster City story in his voice; distinguish evidence, interpretation and plans. Cut repeated slogans and sweeping claims rather than swapping in new slogans.

## Multi-sprint arc

- **160 — Deadline fixes and editorial pass.** PR A: compatible dependency remediation and dated closeout. PR B: inventory every published route, revise priority visitor pages, and provide the deck shot list. Technical pages may be marked keep, edit or follow-up with a reason; fix material inaccuracies in scope or flag them explicitly.
- **161 — Product walkthrough deck.** Draft an editable 8–10 slide deck for community organizers. Use one disposable seeded community and two member viewpoints. Capture real screens for join, ask, offer, coordinate, complete and review the outcome; use an admin/privacy screen only when it explains a concrete organizer decision. Log product revision, viewport, fixture and capture route. No personal data or credentials; label demo screens and omit unavailable functionality from the core flow.
- **162 — Polish and reuse.** Verify captions against the current build, inspect each slide at presentation size, add speaker notes and a clear next action, and reuse selected captures on How it works with useful alt text and responsive crops. Keep the editable deck and capture sources reusable. Independent merge gates continue to apply to website changes.

161 and 162 are scoped follow-on iterations, not approved implementation checklists; rebase their detailed plans on the outcomes of 160 and 161 respectively.

## Data model and API

No planned schema, endpoint or event changes. Escalate if dependency remediation demands a platform change beyond this scope.

## Frontend and docs

Audit home, Principles, How it works, Research, Join, shared navigation/footer/metadata, and all rendered Docs index/detail, architecture, API, concept, service and guide routes. Use the rendered route inventory, including generated slugs, not only the navbar. Review accessibility of prose and navigation; shared design tokens and visual redesign remain separate. Keep research attribution and technical guarantees precise; update affected guide or concept source alongside any corrected public claim.

## User Guide & Doc Updates

PR A updates ADR-059 when the exemption state changes and archives the Sprint 159 closeout; no user guide changes for dependency remediation. PR B may correct the getting started, joining, making requests, fulfilling requests and admin community guides where the audit finds a conflicting workflow or claim. Verify against current behavior and regenerate published output from source.

## State and Concurrency

Not applicable: no async feature work.

## Carry-forward

The handoff retains Sprint 159's complete dated waiting list and separates unrelated follow-ups from implementation scope. If PR A is not merge-ready by December 26, bring the maintainer verified alternatives before the gate begins failing December 28 UTC; nothing is renewed automatically.

## Critical Implementation Notes

1. Ship the dependency fix independently of the editorial PR. Do not extend exemptions or change audit policy without a separate maintainer decision.
2. Resolve the actual parent/dependency chains; do not force incompatible major versions into existing consumers. Exact versions, provenance, license, compatibility and lock delta go to the maintainer before manifest/lock edits.
3. Review every published route; rewrite where it improves clarity. Preserve the founder's account, distinguish current behavior from aspirations, and edit source prose rather than generated landing data.
4. Keep production radio gates closed. No demo data mutation, publication, merge or deployment without the applicable maintainer authorization.

## Planning review

Round 2 PASS at `f0ce8e85` (Claude Duet, 0 P1). Codex authors and fixes the plan. Claude Duet reviews the plan, then implements after planning PASS. Codex reviews the pushed implementation.

| Round | Verdict | Resolution and sweep |
|---|---|---|
| 1 | Claude Duet FAIL: 1 P1, 6 notes; reviewed draft text associated with 5b1e21f0 | P1: preserve all outstanding decisions and follow-ups across a sprint boundary; compared the prior and new handoffs, spec and plan, restored the full dated section and assigned archival to PR A. N1: Dec 26 decision point for the Dec 28 UTC gate. N2: reviewer experiments recorded as candidates, not compatibility proof. N3: ADR baseline and generation noise in verification. N4: reuse the ADR audit and require maintainer voice review of before/after copy. N5: template sections added. N6: parent and archival ownership recorded; confirmed cached review ref ancestry. No runtime check applies to editorial plan text; verified the restored section against the source. Round 2 pending. |
| 2 | Claude Duet PASS at `f0ce8e85`: 0 P1, 2 notes | N1: the gate fails from 00:00 UTC Dec 28, Sun Dec 27 4 PM Pacific; stated in the handoff. N2: this section's "Pending" line. Both fixed in PR A. |
