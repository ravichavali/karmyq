# Sprint 160: Deadline fixes and the public story — Design

**Status:** Draft for Claude Duet review. **Baseline:** cached origin/master a4a10d47, v11.133.1; recheck live before branching or assigning a release version. **Version:** unassigned.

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

## Critical Implementation Notes

1. Ship the dependency fix independently of the editorial PR. Do not extend exemptions or change audit policy without a separate maintainer decision.
2. Resolve the actual parent/dependency chains; do not force incompatible major versions into existing consumers. Exact versions, provenance, license, compatibility and lock delta go to the maintainer before manifest/lock edits.
3. Review every published route; rewrite where it improves clarity. Preserve the founder's account, distinguish current behavior from aspirations, and edit source prose rather than generated landing data.
4. Keep production radio gates closed. No demo data mutation, publication, merge or deployment without the applicable maintainer authorization.

## Planning review

Pending. Codex authors and fixes the plan. Claude Duet reviews the plan, then implements after planning PASS. Codex reviews the pushed implementation.
