# Karmyq Bug Log

A running list of bugs captured mid-session. Use `/bug <description>` to add entries.
Status is `open` at capture; planning sessions hand-edit to `planned` or `fixed`.

---

## BUG-001 · [2026-06-07] · fixed

https://karmyq.com/communities/ec1b8b22-c0f3-43ce-a13e-ada6b76a0553 doesn't have an admin.

**Fixed (Sprint 92, branch `feature/sprint-92-matching-repair`):** idempotent data-repair migration
`infrastructure/postgres/migrations/20260608-backfill-community-admins.sql` promotes an admin for
every adminless community (creator_id if active, else earliest-joined active member); plus a
last-admin guard on `PUT /communities/:id/members/:userId` blocking demotion/deactivation of the
sole active admin. Test: `services/community-service/tests/tdd/sprint-92-last-admin-guard.test.ts`.

---

## BUG-002 · [2026-06-07] · fixed

Feed: when there are no more open requests, a reload seems to show already-offered requests.

**Fixed (Sprint 92, branch `feature/sprint-92-matching-repair`):** every browsable open-request query
(GET /requests, curated feed, sister-community feed) now excludes requests where the viewer already
has a live (proposed/matched) match as responder. Server-side only. Test:
`services/request-service/tests/regression/sprint-92-feed-exclusion.test.ts`.

---

## BUG-003 · [2026-06-07] · fixed

Providers say "Offer help" — probably should say "Offer service".

**Fixed (Sprint 92, branch `feature/sprint-92-matching-repair`):** the shared RequestCard offer
button reads "Offer service" for a service (provider-context) request and keeps "Offer to Help" for
mutual-aid — branched on `request_type === 'service'`, not a blanket replace. Test:
`apps/frontend/tests/tdd/sprint-92-provider-copy.test.tsx`.

---

## BUG-004 · [2026-06-07] · cannot-reproduce (Sprint 92)

Karmyq logo turned into a green dot (the "Karmyq" wordmark text appears to be missing next to the seed dot).

**Investigation (Sprint 92, reproduce-first):** the in-app wordmark is the only surface that
renders the seed, and it always renders the "Karmyq" text beside it —
[Layout.tsx:116-118](../apps/frontend/src/components/Layout.tsx) (`.kq-wordmark` → `.kq-wordmark-seed`
span + the literal text "Karmyq"). The CSS gives the text high contrast — `text-primary-dark`
(#245621 dark green) on a `bg-surface-raised` (#fdfcf9 warm-white) topbar — with a `Georgia, serif`
fallback if the Fraunces webfont fails, so the text is never invisible. There is no standalone
"seed-only" logo component anywhere in `apps/frontend/src`, and there is no dark theme that could
collapse the text colour into the background. Auth pages (`/`, `/login`, `/register`) suppress the
whole topbar, so they show no wordmark at all — not "just a dot." The browser-tab favicon
(`public/favicon.svg`) is intentionally a mark-only constellation of green circles (a favicon can't
legibly carry a wordmark; the full wordmark lives in `public/brand/karmyq-wordmark.svg`) — the most
likely source of "the logo is a green dot." No reproducible defect in the app wordmark; marking
`cannot-reproduce` rather than blind-editing a correct component (per the sprint plan).

---

## BUG-005 · [2026-06-07] · fixed

"Mark as done" isn't triggering the ability to rate (completing an exchange should unlock the rating flow, but doesn't).

**Fixed (Sprint 92, branch `feature/sprint-92-matching-repair`):** both the Dashboard DecisionBand
and the CommitmentsTab now fire the rating prompt on the same signal — the completeMatch transition
to `fully_completed` — via a shared `utils/completion.ts` + shared `RatingPrompt`. A one-sided done
no longer prompts; the Dashboard unlocks rating in place on full completion. Test:
`apps/frontend/tests/tdd/sprint-92-completion-rating.test.tsx`.

---

## BUG-006 · [2026-06-08] · fixed

Request creation fails with "Request type 'generic' is not enabled in this community" when `community_configs.enabled_request_types` holds legacy type names (childcare/meal_share/tool_borrow from init.sql + migrations 011/012). Backend (request-service `requests.ts:1439`) enforces against raw legacy names while the frontend `CommunityConfigEditor` normalizes them to the 5 built-ins — so the admin UI shows all types enabled but creation 400s. Pre-existing (not Sprint 91). Proper fix: backend should ignore legacy names when enforcing — only restrict against known built-in request types, and treat all-legacy/empty as unrestricted.

**Fixed (2026-06-08, branch `fix/request-type-legacy-names`):** `requests.ts` enforcement filters `enabled_request_types` to known built-in names (`BUILTIN_REQUEST_TYPES`) before gating; all-legacy/empty ⇒ unrestricted. Covered by `tests/regression/bug-006-legacy-request-type-names.test.ts`.

---

## BUG-007 · [2026-06-08] · fixed

Dibs shows up a provider when it is a request for a neighbor. I think this is the wrong behavior.

**Fixed (Sprint 92, branch `feature/sprint-92-matching-repair`, ADR-072 Option A reframe):** dibs
candidates carry a `kind: 'neighbor' | 'provider'` discriminator; the submit path validates a
non-service nominee via the mutual-aid pool (no more spurious `NO_PRIOR_INTERACTION`); DibsPrompt
shows neighbour-framed copy + warm visual for neighbours. Tests:
`services/request-service/tests/unit/dibs-candidate-kind.test.ts`,
`services/request-service/tests/tdd/sprint-92-matching.test.ts` (submit path),
`apps/frontend/tests/tdd/sprint-92-dibs-prompt.test.tsx`.

---

## BUG-008 · [2026-06-08] · fixed

Request matching logic seems broken. — **fixed** (Sprint 92, branch `feature/sprint-92-matching-repair`).

**Root cause (Sprint 92 diagnosis, systematic-debugging):** the match lifecycle strands
`requests.help_offers` rows in `'matched'` state. Creating a match sets the linked offer to
`'matched'` (`matches.ts` POST `/`), but only DELETE/cancel ever restores it to `'active'`. The two
other transitions that take a match out of play do not: `PUT /matches/:id/reject` reopens the
request (when no proposed siblings remain) but never frees the offer — its `matchCheck` SELECT
doesn't even read `offer_id`; and `PUT /matches/:id/accept` bulk-rejects sibling proposed matches
(`matches.ts` ~L340) without freeing their offers. Net effect: after a requester rejects a match, or
accepts one helper and thereby rejects the others, the affected helpers' offers remain `'matched'`
forever — they disappear from the active-offer pool (`GET /offers` defaults to `status='active'`)
and the reopened request can never be re-matched through them. Repro test:
`services/request-service/tests/tdd/sprint-92-matching.test.ts` (RED before fix). Fix: reset the
linked offer(s) to `'active'` in both the reject path and the accept path's sibling rejection,
mirroring cancel.

---

## BUG-009 · [2026-06-08] · fixed (verified live Sprint 108)

In the community https://karmyq.com/communities/eb32c151-9953-409f-87ad-9abed720e4f4 the pulse shows This week, "4 neighbours helped each other thanks to Andre Chen, David Park, Maria Elena Reyes". However, when I go to "How we are connected", it shows no relationships. What's going on? (Pulse reports completed help / connections but the trust graph renders empty.)

**Planned (Sprint 100, finding F1):** two root causes — (1) `helpedThisWeek` counts completed `matches`
rows, not distinct responders (`requests.ts:1070-1077`) → "4 neighbours" with only 3 named; (2) a
community trust edge is only created when the `match_completed` event payload carries `community_id`
(`subscriber.ts:45-50`), so counted exchanges produce no visible connection. S100 counts distinct
responders AND reconciles connections from `request_communities` at completion (ADR-078), plus a
backfill script for historical matches. See
`docs/superpowers/plans/2026-06-15-sprint-100-pulse-truth-actionability.md`.

**Fixed — verified live against the named community (Sprint 108, reproduce-first):** both root causes
resolved. (1) Headline now counts `COUNT(DISTINCT m.responder_id)`
([requests.ts:1251](../services/request-service/src/routes/requests.ts)); live query scoped to
community `eb32c151…` returns **3 distinct responders / 4 completed-rows this week** — the headline now
reads 3, matching the 3 named helpers (the old `COUNT(*)=4` overcount is gone). (2) The community trust
graph (`/trust/graph/:communityId/full` → `social_graph.trust_edges_live`, ADR-078 reconciliation +
`backfill-community-connections.sql`) now has **13 live edges for the community, 7 renderable among
active members** (weights 5.9–9.9, well above any decay threshold) — "How we're connected" renders
connections, not empty. No further code change needed.

---

## BUG-010 · [2026-06-14] · cannot-reproduce (verified live Sprint 108)

Failed to execute split on this page: https://karmyq.com/communities/446c2c65-64e1-4e8e-9d87-54671939a4da

**Planned (Sprint 100, fold-in G2):** reproduce-first against the live community + server logs, fix at
the correct layer, add a regression test (or document if not reproducible). See
`docs/superpowers/plans/2026-06-15-sprint-100-pulse-truth-actionability.md` Task 9.

**Cannot reproduce — verified live (Sprint 108, reproduce-first):** splits on this community
(`446c2c65…` "Marin Mutual Aid") now succeed. Live DB shows two split proposals, **both
`status='executed'`** (none stuck/failed), and the executions produced child communities — "Marin
Mutual Aid — Group A/B" created **2026-06-13** and named children ("Marin Helping Hands", "We are
Marin Aid") created **2026-06-16**, i.e. straddling and after the 06-14 report. Two weeks of
`karmyq-community-service` logs show **zero** split/fission execution errors. The 06-14 failure was
most likely a transient/pre-fix state in the split-admin selection path that BUG-011 (Sprint 103,
`fissionService.selectChildAdmin`) subsequently hardened; the 06-16 successful splits post-date that
fix. No current defect to fix; no regression test added (nothing reproduces). Reopen if a fresh
execution failure surfaces.

---

## BUG-011 · [2026-06-16] · fixed

When a community split happens, I think the admin of the parent group is assigned to both the groups. I am not sure if that is correct. We need to keep the relation between the communities, but having the same admin might defeat the purpose.

**Fixed (Sprint 103, merged `124caea3`):** `executeSplit` in
`services/community-service/src/services/fissionService.ts` no longer promotes the executing parent
admin into both children. Each child admin is selected from that child's assigned members; if a child
has no assigned parent admin, the strongest assigned member by within-child trust degree is promoted
(deterministic tie-breaks). The `split_origin` link between siblings is preserved via
`communities.community_links`, not shared admin authority.

---

## BUG-012 · [2026-06-16] · fixed

We had a regression between offer help and offer service distinction.

**Fixed (Sprint 103, merged `124caea3`):** offer action copy is centralized in
`apps/frontend/src/lib/requestActionCopy.ts` — service asks say "Offer service", mutual-aid asks say
"Offer to Help" on both cards and detail pages. No more inline `request_type === 'service'` label
checks scattered across components.

---

## BUG-013 · [2026-06-18] · fixed (Sprint 106)

**Fixed (v11.14.0):** `fetchDecisions` now surfaces a durable `rate` decision for both parties of a
`status='completed'` match the viewer hasn't rated (`NOT EXISTS` against `feedback.feedback`);
DecisionBand renders it as a first-class Rate action; `POST /reputation/feedback` hardened with
participant + completed + counterparty + match-community validation (cross-agent review caught the
body-supplied `community_id` attribution gap). Tests: `sprint-106-rating-decision.test.ts`,
`sprint-106-feedback-constraints.test.ts`, `sprint-106-decision-band-rating.test.tsx`.


Both requester and helper/service provider should be able to rate tasks on completion. I see some items in "Needs your response" section ask for rating some don't.

**Planned (Sprint 106, investigate-first):** diagnosed root cause — `DecisionBand.tsx:88` only unlocks
the rating prompt for whoever clicks the final `mark_done`; the other party gets no `rate` affordance.
S106 Task 1 confirms the rating lifecycle end-to-end (incl. whether the write path already accepts both
roles), then surfaces a durable `rate` decision for BOTH parties on `fully_completed`-unrated matches.
See `docs/superpowers/plans/2026-06-18-sprint-106-correctness-linkup.md`.

---

## BUG-014 · [2026-06-18] · fixed (Sprint 106)

**Fixed (v11.14.0):** `basicFeedRanker.ts` now selects and carries the persisted `hr.request_type`
enum (falling back to `'generic'`), not the mixed-vocab `category`, so service asks read as
`'service'` and the card shows "Offer service". Test: `sprint-106-feed-request-type.test.ts`.


Did we regress? Now I don't see the provider feed show "Offer service" — it says "Offer help". Didn't we say it should be "Offer service"? (See BUG-003 and BUG-012.)

**Planned (Sprint 106):** diagnosed root cause — the copy helper `getOfferActionLabel` is correct;
the regression is upstream in the Dashboard feed ranker `basicFeedRanker.ts:131`, which projects the
mixed-vocab `category` column in as `request_type`, so a service ask whose `category` holds a skill
token never reads as `'service'` → card falls back to "Offer to Help". Fix is backend: carry the
persisted `request_type` enum, grep all feed/projection sites. See
`docs/superpowers/plans/2026-06-18-sprint-106-correctness-linkup.md`.

---

## BUG-015 · [2026-06-18] · fixed (Sprint 106)

**Fixed (v11.14.0):** DecisionBand removed from Browse `UnifiedFeed` and mounted at the top of the
Helping tab (`CommitmentsTab`), sourced from the same server-ranked decisions feed. Test:
`sprint-106-band-placement.test.tsx`.


"Needs your response" — should it live in the Browse or the Helping tab?

**Planned (Sprint 106), resolved as Helping:** the DecisionBand currently mounts inside `UnifiedFeed`
in the Browse tab (`dashboard.tsx:216-232`). Decisions you owe (accept/decline offers, mark done,
rate, dibs) are commitment work, not new asks to browse → move the band to the top of the Helping
tab and remove it from Browse. See `docs/superpowers/plans/2026-06-18-sprint-106-correctness-linkup.md`.

---

## BUG-016 · [2026-06-18] · fixed (Sprint 106)

**Fixed (v11.14.0):** chrome-only breathing-room pass on `kq-topbar` — responsive nav/action gap
(`gap-3 md:gap-5`) and the user name defers to `lg` so the busy provider row no longer crowds at md
widths. No nav-information change. Test: `sprint-106-header-and-linkup.test.tsx`.


The header seems to be too squished.

**Planned (Sprint 106):** `kq-topbar` packs wordmark + four nav links + notification bell +
availability toggle + avatar on a single row (`Layout.tsx:115-164`), which crowds at narrower desktop
widths. S106 ships a chrome-only breathing-room pass within the existing A-plus tokens — no
nav-information change. See `docs/superpowers/plans/2026-06-18-sprint-106-correctness-linkup.md`.

---

## BUG-017 · [2026-06-19] · fixed (S106 follow-up)

Header still congested after S106; tabs left-justified while header content is centered; Home nav
link and the wordmark both go to /dashboard (redundant).

**Fixed:** removed the redundant "Home" nav link (the `kq-wordmark` already links Home) from the
desktop topnav and the hamburger; aligned the desktop tab row to the central column (`.tab-bar` is
now a full-width divider with an inner `.kq-page .tab-bar-row`, mirroring the topbar). Nav is
"Communities" + "Service Providers". Tests: `sprint-106-chrome-followup.test.tsx`,
`sprint-88-shell-fidelity.test.tsx`.

---

## BUG-018 · [2026-06-19] · fixed (S106 follow-up)

Provider notifications appear to have vanished — a provider has no surface for provider-specific
alerts (request matched, review received, preferred-provider selected).

**Fixed:** the standalone `ProviderNotificationBell` lost its mount in the S105 facelift (it's no
longer rendered anywhere — the component itself, including its styled-jsx CSS, still exists), so
provider alerts had no surface and the main bell showed community notifications only. Rather than
re-mount a second bell (which re-congests the header), `NotificationBell` now folds the provider
stream into the single bell for providers — merged + date-sorted list, combined unread dot.
Non-providers are unchanged. Test: `sprint-106-chrome-followup.test.tsx`.

---

## BUG-019 · [2026-06-19] · fixed (S106 follow-up)

The on-duty pill is redundant (especially on web) and the mobile on-duty control isn't clickable.

**Fixed:** removed the read-only "On duty" status pill from the dashboard community row and the
duplicate availability button from the hamburger menu. The single source of truth is the topbar
toggle, relabeled **On duty / Off duty**, now shown and clickable on every viewport (was
`hidden md:flex`). Test: `sprint-106-chrome-followup.test.tsx`,
`sprint-105-profile-chrome-facelift.test.tsx`.

**Follow-up (cross-agent MEDIUM):** the always-visible full-text pill risked overflowing the provider
topbar at 320–375px. Compacted to **dot-only below `md`** (full label returns at `md+`, `aria-label`
unchanged) and hid the topbar divider on mobile, so the provider row fits on common phones.

---

## BUG-020 · [2026-06-19] · fixed (S106 follow-up)

karmyq.org landing — the hero CTAs ("Join the founding circle" / "Read the thinking →") read as
misaligned; the justification looks wrong.

**Fixed:** the hero CTA rows were `flex flex-col sm:flex-row` with no `align-items`, so the default
`stretch` blew the CTAs to full width on the column axis (the "Read the thinking" underline spanned
the row). Added `items-start sm:items-center` to both hero CTA rows so each CTA hugs its content.
(`apps/landing/src/app/page.tsx`.)

---

## BUG-021 · [2026-06-19] · fixed (S106 follow-up)

The karmyq.com `/` index splash is outdated — pre-facelift styling (gradient/bold) and stale copy
("No money, just karma") that ignores the service-provider layer.

**Fixed:** rebuilt the splash on the A-plus design tokens (`kq-wordmark`, `kq-headline`, `kq-lede`,
`kq-card`, `btn-primary/secondary`, warm `bg-surface`) and refreshed the three value props to the
current two-layer framing — trust-not-money (platform never touches money; service arrangements stay
between people), Dunbar-150 communities, and mutual aid + trusted local service providers side by
side. Auth-aware CTAs kept (logged-in → dashboard). (`apps/frontend/src/pages/index.tsx`.)

---

## BUG-022 · [2026-06-19] · fixed (Sprint 107)

**Fixed:** Helping now uses `DecisionBand` as the canonical pending-dibs action surface. The separate
`DibsCard` list and `getPendingDibsForProvider()` fetch were removed from `CommitmentsTab`, so a
pending dibs cannot render with two Accept buttons on the same page. The Helping badge count is derived
from freshly mapped decision rows, not stale React state. Test:
`apps/frontend/tests/tdd/sprint-107-dibs-single-surface.test.tsx`.

An already-accepted dibs shows up in 2 places on the same page. Accepting it in one place causes the
other button to throw an error message.

---

## BUG-023 · [2026-06-19] · fixed (Sprint 107)

**Fixed:** request-service now exposes `GET /requests/offered-awaiting`, backed by the same
`fetchOfferedAwaiting()` predicate that powers Home's `offeredAwaiting` count and preview. Helping
loads that endpoint and renders an explicit **Offers awaiting requester** section, so Home's
**View all in Helping** link points to rows the user can find. Tests:
`services/request-service/tests/db-wip/sprint-107-offered-awaiting-truth.test.ts` (moved in Sprint 156 from
`tests/tdd/`; DB-backed; local run blocked without PostgreSQL) and
`apps/frontend/tests/tdd/sprint-107-offered-awaiting-helping.test.tsx`.

The "You've offered to help" section seems to have wrong info — I couldn't find these asks in Helping.

> You've offered to help on 3 open asks.
> Waiting for the requester to respond.
> - Need to borrow camping gear for weekend trip — Bay Area Mutual Aid Network
> - Carpool to Saturday Market — Portland Tool Library & Share
> - Carpool to Blazers game — PDX Home Repair & Trades
> View all in Helping →

---

## BUG-024 · [2026-06-24] · fixed (Sprint 113 PR A, validated 2026-06-25)

Trust/karma data discrepancy for the same user+community across surfaces. As Maria (logged in), community page `/communities/dd910075-313f-40e4-b302-bd596c84770d` shows "Maria Elena Reyes trust 120 · 40 karma", but Maria's profile page for the SAME community shows Karma Points 0, Trust Score 27 (out of 100), Recent Helps 0, Recent Requests 20. Numbers don't reconcile (trust 120 vs 27/100; karma 40 vs 0). Likely different metric sources/scales: community trust graph = decayed sum of edge weights (~120, unbounded) vs profile "Trust Score out of 100" = a normalized reputation metric; karma 40 (community-scoped, from the graph node) vs 0 (profile, possibly global or a different query). Needs reconciliation or clear labeling so the same concept reads consistently.

ALSO a privacy sub-question raised: on the community/governance nominee view, are OTHER nominees' trust/karma shown? The S111 privacy fix only covered the trust-graph API; governance/nominee lists may still expose member reputation numbers and should be checked against the same "only your own metrics" rule.

**Fixed (S113 PR A):** `profile.tsx` `fetchKarmaData` now reads the single canonical `GET /reputation/me/community-summary` (ADR-082) instead of recombining `getMyKarma` + `getTrustScore`; copy standardized on **Current Karma** / **Reputation Score**. Cross-user governance/nominee reads are identity-only (no other member's trust/karma). **Two-user validation 2026-06-25 (Playwright, live demo): PASS** — Maria 27/20, Aisha 0/27; each self-only and reconciled, no NaN.

---

## BUG-025 · [2026-06-25] · fixed (Sprint 113 PR A, validated 2026-06-25)

Stewardship section renders "trust NaN · NaN karma". Reputation values come through as NaN in the stewardship/governance UI — likely a frontend regression after S112 PR A (ADR-082) removed exact member reputation from outward contracts: a component still reads now-absent numeric fields and computes NaN instead of omitting them or showing a coarse label. Should render nothing / a qualitative label, never "NaN".

**Fixed (S113 PR A):** `GovernanceTab.tsx` (and all other readers grepped) no longer `Math.round(undefined)` now-omitted ADR-082 fields — eligible-members show a coarse qualitative label, role-holders show identity + role only, no `|| 0` fake zeros. **Validation 2026-06-25: PASS** — "Maria Elena Reyes · admin" renders with no trailing "trust NaN", no NaN anywhere.

---

## BUG-026 · [2026-06-25] · fixed (Sprint 113 PR A, validated 2026-06-25)

Cannot confirm BUG-024 is actually fixed — after the S112 PR A deploy, the profile page still appears to show the old reputation numbers for a community. The ADR-082 boundary (exact reputation self-only; surfaces reconciled) may not be fully wired on the profile frontend, or the demo is serving stale assets. Needs the two-user validation step: confirm a member's exact karma/trust is self-only AND that profile vs community surfaces reconcile (the original BUG-024 discrepancy). Until verified, do NOT mark BUG-024 fixed. Related: [[BUG-024]], BUG-025.

**Verified (S113 PR A):** the two-user Playwright validation against the live demo (2026-06-25) confirmed each user sees their OWN distinct reconciled numbers from the canonical self-summary (Maria 27/20, Aisha 0/27 — the exact ADR-082 example), canonical labels present, no NaN, no stale cross-user numbers. BUG-024 confirmed fixed. Related: [[BUG-024]], [[BUG-025]].

---

## BUG-027 · [2026-06-25] · fixed (Sprint 113 PR A, validated 2026-06-25)

Network/belonging maps have no zoom in/out controls. None of the network map surfaces (trust graph / belonging graph / community network views) expose zoom (or pinch/scroll-zoom) — the D3 HEB renderer seeds `__zoom` but zoom controls/affordances appear missing or non-functional in the deployed UI. Add visible zoom-in/out controls + wheel/pinch zoom across all network-map surfaces.

**Fixed (S113 PR A):** `GraphZoomControls` (in/out/reset) mount inside the single renderer `TrustGraphHEB`, gated by `enableZoom` (now default-on in the `BelongingGraph` wrapper) so every surface gets one control cluster, none double-mount. **Validation 2026-06-25: PASS** — clicking zoom-in drove `__zoom` scale 1 → 1.2, reset returned to 1.

---
## BUG-028 · [2026-07-03] · fixed (Sprint 118, ADR-085)

Offer-as-response relationship: the offer/context says two people are "connected" but the network graph can't find a direct path between them — the "connected" badge and the graph disagree. Looks off; likely a data/derivation mismatch between the relationship-context connection signal and the trust-graph path query (possibly surfaced by the Sprint 117 curated baseline). Investigate whether the connection shown for an offer response is backed by an actual trust-graph edge/path.

**Root cause (verified on the live curated demo, 2026-07-08):** the badge and the graph read
**different edge sources**. The badge path (`GET /paths/:targetUserId` → `computeTrustPath` →
`computeShortestPath`, `pathComputation.ts`) BFS-walks **all-time completed `requests.matches`**
(no decay, no liveness, no membership filter), then falls back to shared-community and
invitation-chain paths; results are cached 7 days in `auth.social_distances`. The graph
(`/trust/neighborhood` → `getTrustNeighborhood`, `trustEdgeDb.ts`) discloses only
`social_graph.trust_edges_live` (decay-adjusted view) with active-membership joins on both
endpoints. Demo evidence: **742 of 2103 completed-match pairs have NO trust-edge row at all**
(seeded matches bypassed the `match_completed` → `upsertTrustEdge` event flow), including
`maria.reyes ↔ priya.sharma` (1 completed match, no live edge) — badge says "Direct connection",
ego graph shows nothing. All 61 live cache rows are `community_member` fallbacks (2° "via admin"
paths with no trust edge behind them).

**Chosen fix layer — server, `computeShortestPath` (social-graph-service):** rebuild the exchange
BFS adjacency from `social_graph.trust_edges_live` (union across communities = still
platform-wide topology, ADR-077 preserved) with the same active-membership join the neighborhood
links query uses — the path derivation and the graph then substantiate "connected" from the same
edge set with the same liveness filter. Community/invitation fallbacks stay (they're worded
truthfully in `TrustPathBadge`: "Fellow member…" / "Joined through…"); the exchange trustScore
is still cached internally, but cached `exchange` rows are revalidated against the same live,
active-membership edge set before they can be returned; stale pre-fix rows are deleted and
recomputed, so the old completed-match derivation cannot survive behind the cache. `ConnectionBadge.tsx` (which mislabels every path type as
"Direct connection/Connected through…") is dead production code — only its own test imports it —
and is removed. Consumers inheriting the fix via `/paths/*`: OfferItem→TrustPathBadge,
RequestCard, providers/[id] (frontend `useTrustPath`); request-service feed ranker + dibs
(`/paths/batch`, `/paths/:id`); trust card (`computeTrustPath`).

---

## BUG-029 · [2026-07-09] · fixed (Sprint 119 PR A, v11.28.0)

Request tile claims a person-to-person connection that is only shared community membership. On
`/requests/707137aa-f783-49b3-95ef-a4c8e30da831` the tile says "connected via Nadia Ito" while the
graph correctly shows no path between the viewer and the requester.

**Diagnosis (verified read-only on the live demo, 2026-07-09):** NOT a BUG-028 regression — the
S118 exchange derivation + cache revalidation are working. This is the **`community_member`
fallback** that S118 deliberately preserved: `computeCommunityPath` (`pathComputation.ts`)
**manufactures a 2° path through the community's earliest-joined admin**. Viewer Maria Reyes and
requester Destiny Baptiste share **Southeast PDX Helpers**, whose first admin is **Nadia Ito** →
cached row `community_member / 2°` → `TrustPathBadge` renders "Fellow member via Nadia Ito" (full)
and just "**via Nadia Ito**" (feed-compact) — which reads as a real person route. Nadia is not an
intermediary of anything; she was drafted into an invented path. This violates the ADR-083/085
principle the rest of S118 enforced: surfaces must not claim structure the data doesn't contain.

**Fix (Sprint 119 PR A) — both ends, presentation-truthful.** Root cause: `computeCommunityPath`
manufactured an admin path node the data doesn't contain. Fix layers: (1) **server** —
`computeCommunityPath` returns the two endpoints + `community_name` only; the earliest-joined-admin
lookup is deleted; `connection_type: 'community_member'` and **`degrees: 2` kept** (feed proximity
ranking reads `degrees_of_separation`, unchanged — now uniformly 2 even when one endpoint is the
admin). Cache-hit responses (single + batch `/paths` routes) are enriched with `community_name`
from live shared membership (cached rows never stored it). (2) **client** — `TrustPathBadge`
renders community_member as "Fellow member of {community}" (full) / "in {community}"
(feed-compact), never "via {person}", no person-chain row; falls back to "Fellow community member"
when the name is absent. (3) **cache** — cached `community_member` rows are revalidated on READ
(extending the S118 pattern; no offline purge job): a pre-fix shape (3-node path / 1° degrees) or
a pair that no longer shares any community is deleted and recomputed, so the manufactured admin
node, the stale-claim case, and the mixed-ranking window all die at the source instead of waiting
out the 7-day TTL. The renderer additionally never reads the middle node (belt-and-braces).
`computeInvitationPath` wording reviewed and kept:
"Joined through {inviter}" is factual provenance, pinned by test. Tests (promoted to regression):
`services/social-graph-service/tests/regression/sprint-119-community-path-shape.test.ts`,
`apps/frontend/tests/regression/sprint-119-trust-path-badge-truthful.test.tsx`.

---
## BUG-030 · [2026-07-15] · fixed

GET /paths/:targetUserId returns 500 "Failed to compute path" when the computed exchange-path
trust score is fractional — `auth.social_distances.path_trust_score` is INTEGER (init.sql:85,
migrations/009_social_graph.sql:57) but `computeEffectiveWeight` (Ebbinghaus decay, S90) produces
fractional sums; the cache INSERT fails with `invalid input syntax for type integer:
"18.2445981519795"`. Pre-existing since S90 decay, mostly hidden by the sparse demo trust graph
(most path sums are 0/integral); surfaced by S119 PR A's read-time cache revalidation forcing
recomputes. Found post-deploy validating BUG-029 on demo (maria.reyes → Fatima Alhassan, 1 of 149
targets). Three raw write sites: `routes/paths.ts:189` (single), `routes/paths.ts:361` (batch —
INSERT is inside the per-target loop with no per-target catch, so ONE bad pair can 500 the whole
/paths/batch call feed ranking uses), `services/pathComputation.ts:525` (precompute). Fix shape:
column type should match the S90 semantics (fractional decayed sum) — migrate to DOUBLE
PRECISION — or round at all three writes; also consider per-target error isolation in the batch
loop.

**Fixed (Sprint 120, 2026-07-17):** migration
`20260716-path-trust-score-double-precision.sql` changes the cache column to `DOUBLE PRECISION`
without rounding any of the three score writes. `POST /paths/batch` now isolates failures inside
each target's compute/cache operation: the failed target uses the existing no-connection shape,
the other targets and their `degrees_of_separation` ranking inputs still return, and the target id
is logged. Covered by `sprint-120-bug-030-fractional-score.test.ts`.

---

## BUG-031 · [2026-07-22] · closed (Sprint 129 PR C, verified live 2026-09-15)

`/communities` fires one `GET /api/reputation/community-trust/{id}` per community card and every one
returns **404**, producing **32 console errors on a single page load** (observed on demo as
`maria.reyes`, 1440px, Sprint 120 PR C five-second audit). The response is a well-formed ADR-074
envelope — `{"success":false,"message":"Community aggregate not available","error":"AGGREGATE_NOT_AVAILABLE"}`
— so this is an ordinary "no aggregate computed yet" empty state being transported as a 404, per
card. Nothing renders broken; the costs are a red console for anyone inspecting the demo and an
N+1 request pattern on a list page. Route is
`services/reputation-service/src/routes/reputation.ts:166`; caller is
`apps/frontend/src/lib/api.ts:754`. Fix shape: return 200 with a null/empty aggregate for the
"not computed yet" case (404 should mean "no such community"), and/or batch the lookup into one
request for the visible cards.

**Corrections to the report above (verified 2026-09-14).** The 404s were never "not computed yet":
that case already calculated on demand and returned 200. Every 404 was an ADR-082 **authorization
denial**: unknown community, non-member or undersized cohort. `checkAggregateAccess` makes those
three indistinguishable on purpose, so the suggested "404 means no such community" would have
*introduced* an existence leak. The caller reference was stale: `api.ts:754` is `getLeaderboard`;
the definition is `api.ts:746`, the fan-out is `pages/communities/index.tsx:124`, and a second
caller the report missed is `hooks/useCommunityData.ts:153` (the steward trust panel).

**Fixed (Sprint 129 PR C):** the single shared denial exit in `routes/reputation.ts` now answers
`200 { success: true, data: null }`. That is byte-identical across all three causes, and identical
to a permitted community with no computable score. Proven by
`services/reputation-service/tests/regression/sprint-129-community-aggregate.test.ts`, which compares the
responses to each other rather than checking each is 200. It also confirms a denied caller never
reads or computes the aggregate, not even with `?recalculate=true`. ADR-082 carries the amendment.
The fix also exposed a second defect on the same line: the page read `response.data.data.score`,
which is always `undefined` after the client's unwrap. It now reads `response.data.score`
(`apps/frontend/tests/tdd/sprint-129-community-trust-empty-state.test.tsx`). Batching the fan-out is
deferred to `docs/IDEAS.md`. Two sibling defects found while fixing this are BUG-042 and BUG-043.

**Verified live (2026-09-15, after deploy `6752f925`):** `/communities` as `maria.reyes` at 1440px
showed **0 console errors and 0 warnings**, and 37/37 community-trust requests returned 200.
⚠️ **Correction:** PR C also claimed the "★ N% trust" badge now renders. It does not, and on a
discovery card it cannot. Fixing the read was necessary but not sufficient. See BUG-044.

---

## BUG-032 · [2026-07-22] · fixed (Sprint 120 PR C, v11.32.0)

Community names render mojibaked in the "Your Communities" chips on `/communities` — "Southeast PDX
Helpers **â□□** Group B" where the name is "Southeast PDX Helpers — Group B" (observed on demo as
`maria.reyes`, 1440px, Sprint 120 PR C five-second audit). The database is clean
(`encode(convert_to(name,'UTF8'),'hex')` shows a proper `e28094` em dash) and the same community
renders correctly in the dashboard feed card, so the corruption is client-side: those chips come
from the JWT payload, decoded with bare `atob()`, which yields Latin-1 bytes instead of UTF-8
characters. Five decode sites: `apps/frontend/src/lib/api.ts:47`,
`apps/frontend/src/pages/communities/index.tsx:233` and `:341`,
`apps/frontend/src/pages/communities/[id].tsx:103`, `apps/frontend/src/pages/demo.tsx:35`. Affects
any non-ASCII character in a JWT-sourced community or person name. Fix shape: one shared
base64url → `TextDecoder('utf-8')` helper adopted at all five sites.

**Fixed (Sprint 120 PR C, v11.32.0):** `apps/frontend/src/lib/jwt.ts` exports `decodeJwtPayload`,
which normalizes base64url, reads the `atob` output back as bytes, and decodes them with
`TextDecoder('utf-8', { fatal: true })` — so the result is either the real characters or `null`,
never a U+FFFD-corrupted payload that still parses as JSON. Adopted at all five decode sites.
Covered by `apps/frontend/tests/regression/sprint-120-five-second-fixes.test.tsx` (em dash,
non-Latin scripts and accents, both base64url substitutions, malformed token, invalid UTF-8).

---

## BUG-033 · [2026-07-30] · open

TDD promoter cannot see `.tsx` tests. `scripts/promote-tdd-tests.js`'s `findTestFiles()` matches
only `*.test.ts`. `apps/frontend/tests/tdd/` holds **72 `.test.tsx` files against 2 `.test.ts`**,
so roughly 97% of that directory is invisible to the promoter and can never graduate to
`regression/` regardless of whether it is green. Measured 2026-07-30: **67 of 74** frontend tdd
suites pass and would promote if the filter were extended. Deliberately NOT extended in Sprint 122
PR 2 (maintainer decision): extending it moves ~442 tests into the blocking tier in a single
change. Found while fixing the `APPS_DIR` walk, which is what made the gap reachable. Related:
[ADR-088](adr/ADR-088-test-tier-truthfulness.md).

---

## BUG-034 · [2026-07-30] · fixed (Sprint 131 PR B, pending deploy)

`services/messaging-service` has zero test coverage. A **Critical** service (port 3006, Socket.io
presence/pubsub) with **zero** test files and **no `test` script** in its `package.json`. Its
`tsc` clean was the only signal it gave during the Express 5 migration. No coverage assertion in
`tests/regression/sprint-122-tier-parity.test.ts` can bite on it, and a "every Critical service
has tests" gate cannot be added while it would land red. Found Sprint 122 PR 1, confirmed PR 2.
Related: [ADR-088](adr/ADR-088-test-tier-truthfulness.md).

**Fixed (Sprint 131 PR B).** `services/messaging-service` now has a local `jest.config.js`, tiered
`test` scripts (blocking `test:regression` has no `--passWithNoTests`) and
`tests/regression/messageService.test.ts`: 6 tests against the real `getMessages`/`sendMessage`
with only the database module mocked, each authorization/ordering guard proven by a reverted
mutation. The Jest toolchain (`jest`, `ts-jest`, `@types/jest`) is now declared by the workspace.
Sprint 122's zero-test exemptions were replaced by positive assertions (`sprint-122-turbo-test-inputs`,
`sprint-122-tier-parity`), and messaging joined the `sprint-122-jest-toolchain-gate` rosters. Messaging's
`tsconfig.json` `types` gained `"jest"`, matching the other services (ts-jest failed with TS2304 without it).

**Shipped alongside, not part of this report:** the same PR declares the five runtime packages
messaging imported without declaring (`cors`, `dotenv`, `express`, `jsonwebtoken`, `pg`, at root's
exact ranges, so nothing upgraded). That is the "declare what you import" class previously fixed
here for `@karmyq/shared` and `redis` (messaging `CONTEXT.md`, Sprint 122 sections), scoped into PR B
by the Sprint 131 spec. `tests/regression/sprint-131-workspace-declarations.test.ts` (repo-wide since
PR B2, which retired the messaging-only gate) fails on any new undeclared import.

**Not covered:** `getOrCreateConversation`, `getUserConversations`, `getConversation`,
`markMessagesAsRead`, the REST routes, the Socket.IO handler and Redis pub/sub. A live message
round-trip is still a manual post-deploy check.

---

## BUG-035 · [2026-08-07] · fixed (Sprint 124, v11.44.0)

**`Expo SDK drift` workflow is permanently red and cannot record a deliberate divergence.**

`.github/workflows/expo-sdk-drift.yml:54-64` takes `npx expo install --check`'s exit status as the
verdict, with **no exemption mechanism**. Sprint 122 PR 4 (`c3d623b2`) moved `apps/mobile` to
jest 30; Expo SDK 57's live map pins `jest ~29.7.0` / `@types/jest 29.5.14`. That divergence is a
choice, and the gate has no way to record it — so the run has been red every day since and will
never go green on its own. It files/updates issue **#196** on every scheduled run.

Timeline: green 2026-08-05 02:48 PT (last run before the jest bump landed 05:14 PT) → red from
2026-08-06 onward. The 08-06 run flagged **only** jest + `@types/jest`.

Failure direction is the opposite of the CodeQL gate (ADR-060) and the inert git hooks: not
fail-open but **fail-always**, which is equally useless — a check that can never pass gets ignored,
so it can no longer warn about the drift it exists to catch.

**Buried by the noise — 5 genuine Expo patch releases** (published 08-06/08-07):
`expo 57.0.10 → ~57.0.11` · `expo-image-picker 57.0.7 → ~57.0.8` ·
`expo-location 57.0.7 → ~57.0.8` · `expo-notifications 57.0.8 → ~57.0.9` ·
`expo-router 57.0.10 → ~57.0.11`.

**The jest divergence itself looks safe, and that is worth recording somewhere:** `jest-expo` is
not declared and `apps/mobile/jest.config.js` uses no Expo preset (just `testEnvironment: "node"`).
Expo's jest pin exists to keep its own preset in sync, which this project does not use. Verify
before relying on it.

Fix shape: an allowlist of deliberate divergences (package + reason + the decision that made it),
checked against the arbiter's output so real drift still goes red. Deliberately **not** folded into
Sprint 123 — that sprint already carries licensing plus the inert-hooks fix, and a third unrelated
topic is what arc-design D6 exists to prevent.

Fixed by `security/expo-divergences.json` and `scripts/expo-divergences.js` (ADR-094). The registry
records the exact Jest and `@types/jest` decisions for SDK 57; the evaluator derives the current SDK
major from `apps/mobile`, checks recorded declared and Expo-pinned ranges against live facts, and
rejects stale or unregistered differences. The workflow now passes only when the complete
`expo install --check` output has known framing and status and every drift is accounted for; unknown
or malformed output fails closed. Common registry validation is shared with the ADR-059 audit gate
through `scripts/lib/exemption-registry.js`, while audit's calendar horizon (seven days when this
was written; thirty since Sprint 125 — ADR-059 "Renewal cadence") and Expo's SDK-major horizon
remain separate policies.

---

## BUG-036 · [2026-08-13] · fixed (Sprint 131 PR B, pending deploy)

**CI "Test Docker Build" health check races service startup.**

`.github/workflows/test.yml:125-131` uses a fixed `sleep 30` after
`docker compose -f infrastructure/docker/docker-compose.yml up -d`, then curls
`http://localhost:3001/health`. When the runner has to cold-pull the ten infrastructure images
(postgres, redis, grafana, prometheus, loki, promtail, cadvisor, node-exporter, redis-commander,
registry), the 30 seconds elapse before auth-service is listening and the job fails with:

```
curl: (7) Failed to connect to localhost port 3001 after 0 ms: Couldn't connect to server
```

Observed on PR #204 at `71ce0449` — a **docs-only commit** touching one markdown file, so the
failure cannot have been caused by the change under test. Passed on re-run with no code change.

The step is a fixed-duration guess rather than a readiness wait, so it fails whenever the runner is
slow or the image cache is cold. Fix: replace the fixed sleep with a retry/until loop against
`/health` (and ideally add compose healthchecks plus `docker compose up -d --wait`).

**Fixed (Sprint 131 PR B), at the root cause.** The services CI probed had no compose healthcheck,
so nothing could report readiness and the workflows guessed with `sleep 30`.
`infrastructure/docker/docker-compose.yml` now gives `auth-service` (`/health` on 127.0.0.1:3001) and
`frontend` healthchecks. The frontend check probes `$(hostname):3000`, because Next.js standalone binds to
`$HOSTNAME` (the container id), not loopback. `Test Docker Build` keeps `up -d` and then runs
`up -d --wait --wait-timeout 300 auth-service frontend`. The same race in `ci.yml`'s **Integration Tests** job
(`sleep 30` after `docker-compose.test.yml up -d`) is fixed the same way, waiting on exactly the
test services that already had healthchecks. It names them because the one-shot `test-runner` exits by
design, which a bare `--wait` treats as failure. `tests/regression/sprint-131-ci-readiness-workflow.test.ts`
pins the wiring, and proves that a loopback frontend probe or a `test-runner` in the wait list fails it.
An earlier Node polling script (`scripts/wait-for-http.js`) was replaced by this within the same PR
(`/simplify` altitude finding, maintainer-approved). The base compose healthchecks also apply to the
demo deploy (`docker-compose.yml` + `.prod.yml`); they only report health, and nothing there waits on them.

---

---

## BUG-037 · [2026-08-20] · fixed (Sprint 126, pending deploy)

**Live karma awarding has been failing on every completed match since Sprint 62.**

`karmaService.getCommunityKarmaConfig()` selected `config->'enabled_request_types'` from
`communities.community_configs`. That table has no `config` column — `enabled_request_types` is a
top-level `jsonb` column and no migration ever created a `config` column — so PostgreSQL raised
`42703` at parse time and `awardKarmaForCompletedMatch()` threw on every call.

Found while verifying an unrelated fix; confirmed in live demo logs rather than by inspection:

```
❌ Failed to award karma for match: <uuid> error: column "config" does not exist
   code: '42703'
   at async awardKarmaForCompletedMatch (karmaService.js:112:30)
```

20 occurrences in 72 hours. Demo state agreed exactly: 7,860 completed matches, **0** karma records
with live-path reasons, **0** `trust_scores` rows, **0** `activity_log` rows. The only 174 karma
rows present came from the curated fixture. This is also why ADR-095's reach gate emptied the
provider layer at any non-zero floor — the gate was correct, there was simply no standing to admit.

**Fixed (Sprint 126, branch `feature/sprint-126-standing-backfill`):** the broken function was
deleted with the rest of the legacy award path
(`services/reputation-service/src/services/karmaService.ts`), replaced by
`standingProjector.ts`, whose candidate query reads the real `enabled_request_types` column. The
error was invisible to mocked tests — a stubbed pool asserts its own mock, never the column's
existence — so the correction came from TDD against real facts. Tests:
`services/reputation-service/tests/regression/sprint-126-standing-projector.test.ts` and
`tests/integration/sprint-126-standing-schema.integration.test.ts`.

⚠️ **Not yet deployed.** Verify at Task 14 by completing one live match on demo and confirming karma
rows appear — it will be the first live-path karma written since Sprint 62.

---

## BUG-038 · [2026-09-03] · fixed in Sprint 128 PR B (deployment pending)

**Fix, 2026-09-08:** validate audit evidence before exemption matching; reject npm error objects,
malformed maps/severity graphs and failed/timeout/signaled acquisitions. Capture subprocess stderr
and emit a sanitized unavailable-evidence error. New contract/CLI regressions reproduce the old
empty-registry pass and misleading removal advice, then pass with the fix. Historical diagnosis follows.

**The ADR-059 dependency security gate cannot distinguish "no advisories" from "no answer" — and
its own remediation advice converts a fail-closed into a fail-open.**

Observed during a pre-push hook run on a docs-only diff (2026-09-03), then reproduced in CI on
[PR #219](https://github.com/ravichavali/karmyq/pull/219) (run `33831125511`, Security Audit job),
which proves the outage was global rather than local to one dev machine. npm's advisory service
returned `400 Bad Request` during the local run and `503 Service Unavailable` on a direct probe;
`POST` to BOTH `/-/npm/v1/security/audits/quick` and `/-/npm/v1/security/advisories/bulk` hung,
while `GET /-/ping` returned `200`. So the registry was healthy and only the advisory service was
down — migrating to the bulk endpoint would NOT have helped.

**The behavior is conditional on the exemption registry, which is the important part:**

| Registry state | What happens | Verdict |
|---|---|---|
| **Shipped** (2 `image-size` exemptions) | Stale-exemption check trips → `ADR-059 gate FAILED`, exit 1 | Fails **closed** — right outcome, wrong reason: it blocks because it believes the exemptions are obsolete, not because it detected an outage |
| **Empty** (no exemptions) | No advisories seen → nothing to block → exit 0 | Fails **OPEN** — reports "zero unexempted high/critical vulnerabilities" when it learned nothing |

**The trap:** during an outage the gate prints `upstream may be fixed; remove it` for every shipped
exemption. Following that instruction empties the registry — moving the gate out of fail-closed and
into fail-open, exactly when it is least able to tell you so. This bites hardest around the
`security/audit-exemptions.json` expiry on **2026-09-15**, since the registry trends toward empty
as those entries age out.

Three regression tests caught the symptom (they are the evidence, not the bug):
- `tests/regression/sprint-75-security-gate.test.ts` — "still reports the raw counts, so an
  exemption never hides a NEW advisory": `TypeError: Cannot read properties of undefined (reading
  'vulnerabilities')` at `sprint-75-security-gate.test.ts:26` — `JSON.parse(stdout).metadata` is
  undefined because npm returned no JSON.
- `tests/regression/sprint-123-audit-exemption-gate.test.ts` — "the CLI EXITS NON-ZERO against the
  live audit with an empty registry": expected exit `1`, received `0`. This is the fail-open,
  directly asserted — and note it is the EMPTY-registry path, which is why the shipped registry
  still blocked in CI.
- Same file — "the CLI exits ZERO with the shipped registry": `scripts/audit-exemptions.js` printed
  `exemption image-size GHSA-w3rx-r6r6-pgpr matches no current advisory — upstream may be fixed;
  remove it` and the same for `GHSA-5p2g-fcmc-qvqq`.

**Two distinct defects, one root cause:**
1. **Fail-open on missing data.** No audit response must be an error, not a pass. A gate that
   cannot see advisories has not cleared them.
2. **Staleness detection can't tell "fixed upstream" from "no data".** It advises deleting valid
   exemptions when the audit is simply unreachable. Acting on that reading would silently remove
   the two shipped `image-size` exemptions.

**Blast radius:** `.github/workflows/ci.yml` invokes the same shared script, so CI carries the same
conditional behavior. Confirmed empirically on PR #219: with the shipped registry CI **blocked**
(`ADR-059 gate FAILED`). The exposure is therefore not "CI silently passes today" — it is that CI's
verdict depends on whether the exemption registry happens to be non-empty, which is not a property
anyone is tracking, and which the gate's own advice erodes.

**npm's status page is NOT a usable signal for this failure.** Throughout the outage
<https://status.npmjs.org/> reported *All Systems Operational* and claimed **100% Security Audit
uptime over 90 days**. Ruled out payload size as a cause by auditing a throwaway project with a
single dependency (`lodash@4.17.20`) — it returned the same `503 Service Unavailable`. So the
endpoint was failing for even a trivial request, in two independent networks (dev machine and
GitHub-hosted runners), while the dashboard showed green. Diagnose this class of failure from a
direct probe, never from the status page.

**Also noted:** npm printed `This endpoint is being retired. Use the bulk advisory endpoint
instead.` The gate should migrate off `/-/npm/v1/security/audits/quick` before that retirement
lands — but note that during THIS outage the bulk endpoint hung too, so the migration is a
robustness fix for the future, not a workaround for this failure mode. The real fix is that
"no answer" must be its own explicit, fast, non-zero outcome, distinct from "no advisories".

**Interacts with a deadline:** `security/audit-exemptions.json` expires 2026-09-15. Do not act on
the "matches no current advisory" output while the endpoint is degraded.

Timings corroborate an outage rather than a code change: the failing tests took 423s / 366s / 302s
(retry storms), against 23s for the one audit call that succeeded in the same run.

---

## BUG-039 · [2026-09-09] · fixed (Sprint 129 PR A, restored live 2026-09-12)

**The guided Maria demo at `karmyq.com/demo` cannot start a session.**

`POST /api/auth/demo-session` returns **503 `DEMO_UNAVAILABLE`**, so `demo.tsx`'s `startSession()`
catch sets `phase='unavailable'` and the page renders "The live demo isn't available right now.
You can still explore Karmyq another way." (`apps/frontend/src/pages/demo.tsx:116`).

Reproduced live on 2026-09-09 against deployed v11.47.0:

```
POST https://karmyq.com/api/auth/demo-session -> 503 (233ms)
{"success":false,"message":"Demo session is unavailable","error":"DEMO_UNAVAILABLE",...}
```

The rest of the auth service is healthy — `POST /api/auth/login` as
`maria.reyes@test.karmyq.com` returns **200 with a token** — so this is not an outage, not an
nginx routing fault, and not a general auth failure. Only demo-session issuance is affected.

**Diagnosis needs server logs.** By design (ADR-084) every failure collapses to one opaque 503 so
resource existence is never leaked (`services/auth-service/src/routes/auth.ts:250`), and only
unexpected non-`DemoSessionUnavailableError` failures are logged. Candidate causes: the Maria
demo persona//stories missing from the demo DB, or demo session config absent from the deployed
auth-service environment. Check `pm2 logs karmyq-auth-service` (or the container logs) on the
demo server, then confirm the persona and its two seeded stories exist.

Unrelated to Sprint 128 PR B, which does not touch demo-session code.

### Resolution — 2026-09-12

**Diagnosis was not possible from logs, and that was the first defect.** ADR-084 collapses all
fourteen causes into one opaque 503, and `auth.ts:252` logged only failures that were *not*
`DemoSessionUnavailableError` — so every expected cause was silent by construction. The advice
above to check `pm2 logs` could never have worked. A read-only probe run inside
`karmyq-auth-service` (reproducing the service's own checks without short-circuiting) reported
config entirely healthy and **all four story rows absent**.

**Root cause: the story rows are deleted on a schedule.**
`services/cleanup-service/src/jobs/expirationJob.ts:84-88` runs daily at 02:00 (`index.ts:314`) and
executes `DELETE FROM requests.help_requests WHERE expired = TRUE AND updated_at <= now() - 7 days`.
Maria's two demo requests expired, sat out the 7-day grace, and were hard-deleted; the match and
provider offer went with them. The five hardcoded `DEMO_*` UUIDs are therefore on a timer.

**Why it was never rotated.** `docs/guides/demo-data.md` says the guided persona's stories are
"rotated explicitly before they age out", and `rotate:demo-stories` exists to do it — but the
mechanism had **never been wired on the demo host**: simulation-service is not deployed there, and
`.env.demo.example` carried none of the five variables rotation requires. The documented safety
mechanism could not run, so the stories aged out silently instead.

**Fixed by** wiring rotation (`.env.demo.rotation.example`, `scripts/demo/enable-demo.sh`,
`scripts/demo/restart-auth.sh`) and running it. Stories are API-created, not hand-inserted, so the
demo stays truthful. Verified live: `POST /api/auth/demo-session` → **200** with both stories, a
write with the demo token → **403 FORBIDDEN**, and all sixteen state checks green (was 8 false).

⏰ **The new stories expire 2026-11-12 and are hard-deleted ~2026-11-19.** Rotation is now a
one-command job, but it is still a recurring obligation. See [BUG-040].

---

## BUG-040 · [2026-09-12] · closed (2026-09-14, GitHub verification)

**The guided demo has a 66-day fuse and nothing watches it.**

Sprint 129 restored the demo (BUG-039) and made rotation a one-command job, but did not remove the
recurrence. The replacement stories were measured on the demo server the day they were created:

| | value |
|---|---|
| `expires_at` (both requests) | **2026-11-12** |
| hard-deleted by `cleanup-service` (expiry + 7d) | **~2026-11-19** |
| current status | `open`, `expired = false` |

On that date `POST /api/auth/demo-session` starts returning 503 again and `karmyq.com/demo` goes
dead — the identical failure BUG-039 describes. The only thing standing between the demo and
another silent multi-day outage is a human remembering to run
`npm --workspace @karmyq/simulation-service run rotate:demo-stories -- --apply --publish-config`
before mid-November. That is exactly the assumption that failed last time: `docs/guides/demo-data.md`
has always said the stories are "rotated explicitly before they age out", and they were not.

**This is a monitoring gap, not a data problem.** The repo already has the right pattern for it —
`.github/workflows/expo-sdk-drift.yml` runs on a schedule, fails visibly, and files a labelled
issue. An equivalent demo-health workflow should assert `POST /api/auth/demo-session` returns 200
**and** that the configured stories are more than N days from hard deletion, so the warning arrives
with time to act rather than after the demo is already down.

Sprint 129 PR A adds the two server-side halves (a reason log on the opaque 503, and a startup
self-check) so the failure is *diagnosable* the next time. Neither makes it *detectable* before a
user hits it. Related: BUG-039.

### Update — 2026-09-13: the monitor exists, but is not yet proven on GitHub

`.github/workflows/demo-health.yml` + `scripts/check-demo-health.js` +
`scripts/demo/probe-story-rows.js` now implement the daily check: a demo session must be issuable
**and** the story rows must be more than 14 days from deletion, or it files a labelled issue. It is
read-only and never rotates.

Covered by two regression suites — `sprint-129-demo-health-gate.test.ts` (the check logic, proven
able to fail by injection) and `sprint-129-demo-health-workflow.test.ts` (the notify condition,
evaluated against six run states; replacing it with expo-sdk-drift's `issue == '1'` fails seven
tests).

⚠️ **This stays OPEN until the workflow has actually run on GitHub.** `workflow_dispatch` only works
once a workflow is on the **default branch**, so it cannot be exercised while PR A is open, and the
condition evaluator in the test is a *model* of GitHub's expression semantics, not GitHub. Close this
only after: a dispatched run is green, **and** a deliberately failing run (dispatch with an
unreachable `base_url`) files an issue.

### Resolution — 2026-09-14: Task E verified on GitHub

The deployed workflow on master at `b22dbf15` satisfied both close criteria:

- [Normal dispatch 34893727164](https://github.com/ravichavali/karmyq/actions/runs/34893727164)
  completed **successfully**.
- [Deliberate failure 34893802574](https://github.com/ravichavali/karmyq/actions/runs/34893802574),
  using `base_url=http://127.0.0.1:1`, failed with `demo-session unreachable: ECONNREFUSED` and
  created [issue #238](https://github.com/ravichavali/karmyq/issues/238).
- [Recovery dispatch 34893881142](https://github.com/ravichavali/karmyq/actions/runs/34893881142)
  completed **successfully** and automatically closed #238 with a link to that run.

This closes the monitoring gap. Rotation remains an operator obligation when the monitor warns;
these checks did not change demo data.

---

## BUG-041 · [2026-09-14] · resolved by override 2026-10-29 (Sprint 134 BUG-074 PR); mobile URL decoding broken until the mobile sprint

**`decode-uri-component` alert #150 cannot be remediated by a dependency change.**
GHSA-vcc3-ghjq-m6fr / CVE-2026-45822, medium: denial of service via exponential decoding of
malformed percent-encoded input, vulnerable `<=0.4.2`, patched `0.5.0`.

Path: `apps/mobile` → `expo-router` (every dist-tag, including `next` 58.0.2 and `canary`) →
`query-string ^7.1.3` → `decode-uri-component ^0.2.2`. Patched 0.5.0 is ESM-only; `query-string@7`
does `require('decode-uri-component')` and calls the result, which reproduces as
`d is not a function`. An override would break expo-router URL decoding at runtime while the lock
gates stay green. `query-string` 8+ is also ESM-only, so bumping it fails the same way.

Exposure: client-side deep-link parsing on the user's own device; availability-only.
Alert dismissed as `tolerable_risk` on 2026-09-14 by maintainer decision (Sprint 129 PR B, Task B4).

Re-check trigger: expo-router drops `query-string@7`, or the SDK 58 migration — **re-check by
2026-11-14** at the latest.

**Resolution (2026-10-29, maintainer decision):** a second advisory, GHSA-qr28-fpjm-wq7f (**high**, DoS via
quadratic replacement of percent-encoded runs, `<= 0.5.0`, patched 0.5.1, published 2026-10-29 16:41:28Z), failed
both ADR-059 gates on every push. The maintainer chose the override over an exemption: root `overrides` pin
`"decode-uri-component": "0.5.1"` (commit `f6220d06`, in the BUG-074 PR), which clears both advisories. The cost
predicted above is real and accepted: `query-string@7.1.3`'s `parse()` now throws `decodeComponent is not a function`
(reproduced in Node, even for `a=b`), so expo-router URL decoding breaks in the mobile app. Nothing in this repo
builds or ships the app (no `eas.json`, no release workflow), and the maintainer scheduled mobile as its own sprint
(`docs/IDEAS.md` 2026-10-29), which must replace or upgrade the `query-string@7` path before the app ships again.

---

## BUG-042 · [2026-09-14] · fixed (Sprint 130 PR A)

**The community People tab fans out to a self-only endpoint, one 404 per member.**
`pages/communities/[id].tsx:80` calls `refetchMemberTrustScores()` whenever the People tab opens.
`hooks/useCommunityData.ts:188-199` then issues `GET /reputation/trust/:userId/:communityId` for
**every active member**. Since Sprint 112 that route is self-only (`routes/reputation.ts:146`) and
returns `404 REPUTATION_NOT_FOUND` for anyone else, deliberately, so it never confirms that another
user has reputation data. A community of N members therefore produces N−1 console 404s per tab
open. ADR-082 recorded these 404s as the correct boundary behavior for the length of a client
migration window. The client was never migrated.

The hook also reads `r.value.data?.data?.score`, which is always `undefined` after the api client's
unwrap, so not even the caller's own score renders in `components/community/tabs/ActiveTab.tsx:203`.

Fix shape: remove the fan-out. The People tab must not ask for other members' exact scores at all
(ADR-082). If the caller's own score belongs there, read it once from
`/reputation/me/community-summary`. **Do not** turn this route's 404 into a 200: unlike BUG-031's
aggregate denial, this 404 is the self-only disclosure contract. Found while fixing BUG-031 (Sprint
129 PR C); left out of that PR by the sprint's scope decision.

**Fixed (Sprint 130 PR A):** the fan-out, `memberTrustScores`, `refetchMemberTrustScores` and the
`ActiveTab` score pill are removed, per the maintainer decision not to show a per-member score. The
route's self-only 404 is unchanged. Test: `apps/frontend/tests/regression/sprint-130-reputation-fanout.test.tsx` (BUG-042 block) opens the People tab on the real
page with the real hook, after the community has loaded, and asserts no `getTrustScore` call. A cold
`?tab=people` load would have passed even before the fix, because the old fan-out ran before
members loaded.

---

## BUG-043 · [2026-09-14] · fixed (Sprint 130 PR A)

**`/communities` fetches the community list twice on load when the saved discovery mode is
"interests".** `pages/communities/index.tsx:90` initialises `discoveryMode` to `'geography'`. The
mount effect then applies the persisted mode, and the mode effect (`:266-301`) fires once for each
value, so the list and its whole per-card community-trust fan-out are requested twice. The two
responses can also resolve out of order, which lets the geography result overwrite the interests
result the user actually chose. Reproduced in jsdom while writing
`apps/frontend/tests/tdd/sprint-129-community-trust-empty-state.test.tsx`, where a mocked
`readDiscoveryMode` returning `'interests'` doubled every call. Fix shape: initialise the state from
`readDiscoveryMode()` (lazy `useState` initialiser) rather than correcting it in an effect.

**Re-diagnosed (Sprint 130 plan review, 2026-09-15). The report above is wrong for the real page,
and its fix shape is unsafe.** The double fetch only happens when `DiscoveryToggle` is mocked out, as
it was in the test that surfaced this bug.

With the real toggle, its mount effect (`components/DiscoveryToggle.tsx:14-18`) writes the initial
`'geography'` to storage. A child's effects run before its parent's, so this happens before the
page's mount effect reads storage (`index.tsx:248`). Reproduced in jsdom with the real toggle: saved
`interests` became `geography`, with exactly one unfiltered list request.

**The real defect is that the saved discovery mode never survives a reload.**

The fix needs both halves:
- The toggle must not persist on mount.
- The first fetch must wait for the resolved mode. Without this, fixing the overwrite brings the
  double fetch back.

A lazy `useState(readDiscoveryMode)` is unsafe because the page is prerendered, so it would log a
hydration mismatch. Planned in Sprint 130 PR A (Task 4).

**Fixed (Sprint 130 PR A):** `DiscoveryToggle` persists only a user's click, never on mount, and the
page's mode effect waits for `modeResolved` before its first fetch. With the real toggle, saved
`interests` survives mount with exactly one list request; saved `geography` (position granted,
denied, or no geolocation) also fetches exactly once. Reverting the fetch gate doubles every case.
Test: `apps/frontend/tests/regression/sprint-130-reputation-fanout.test.tsx` (BUG-043 block).

---

## BUG-044 · [2026-09-15] · fixed (Sprint 130 PR A)

**The `/communities` trust badge can never render on a discovery card, so the per-card
community-trust fan-out is a guaranteed denial every time.** Found during Sprint 129 PR C's live C4
check.

- `pages/communities/index.tsx:610` builds the grid as `communities.filter(c => !joinedIds.has(c.id))`,
  so the grid shows only communities the caller has **not** joined.
- ADR-082 grants the community-trust aggregate only to an **active member** of a community with at
  least 5 active members.
- Both conditions can't hold for the same card. Every discovery card's request is denied
  (`200 { data: null }`), and the "★ N% trust" badge at `:728-732` never renders.
- `fetchTrustScores` (`:122-133`) still requests every card on the list: 37 wasted requests per
  load on the demo.
- Verified live 2026-09-15 as `maria.reyes`: her only two scored communities (score 1 and 2)
  appeared solely as "Your Communities" chips, which carry no badge.

The Sprint 129 unit test is correct but proves only the render path. It mocked a score for a card
the real grid would have filtered out.

**Docs that overstate the badge**, to correct together with the code fix and not as a docs-only
master push:
- BUG-031's fix note.
- `services/reputation-service/CONTEXT.md` Sprint 129 entry.
- `docs/guides/community-admin-guide.md` and `docs/guides/admin-community-guide.md`, which say
  members see it on the discovery page.

Fix shape is a product decision:
- **(a)** Stop the fan-out for grid cards entirely. This is the cheapest option, and it also removes
  most of the N+1 that `docs/IDEAS.md` wanted to batch.
- **(b)** Move the badge to the "Your Communities" chips, where the caller is a member and a score
  can exist.

Either way, never fetch an aggregate for a community the page already knows the caller has not
joined.

**Fixed (Sprint 130 PR A), option (b):** trust is fetched for the joined ids from `user.communities`
only, and the badge renders on the "Your Communities" chips. The discovery-card badge is removed.
Test: `apps/frontend/tests/regression/sprint-130-reputation-fanout.test.tsx` (BUG-044 block) asserts the exact requested ids, and
`sprint-129-community-trust-empty-state.test.tsx` was reworked onto a reachable joined-chip
fixture. Both now run in the blocking `regression/` tier.

---

## BUG-045 · [2026-09-15] · fixed (Sprint 131 PR A)

**The community page logs two console errors on load when a community has no config row.**
`GET /api/communities/:id/config` answers 404, and `useCommunityData.fetchConfig` logs
`Failed to load configuration`. Seen live on 2026-09-15 as `maria.reyes` on
`/communities/7f48de77-e6cc-5eba-819b-cb6f50d3c662` (Portland Mutual Aid Network) during Sprint 130
PR A's post-deploy check. Pre-existing: PR A did not touch `fetchConfig` or
`services/community-service/src/routes/config.ts`. Not investigated: whether a missing row should
be an empty/default config (the `fetchSettings` pattern) rather than a 404.

**Fixed (Sprint 131 PR A):** `useCommunityData.fetchConfig` now treats HTTP 404 as an expected
empty state — `config` is set to `null` and no application error is logged. Non-404 rejections
and exceptions still log; response-shape validation is unchanged. The server contract is unchanged: `GET /communities/:id/config`
still answers 404 when `communities.community_configs` has no row, which was the deliberate
choice — the alternative (an empty/default config body, the `fetchSettings` pattern) would have
changed the API for every consumer to silence one caller.

**Boundary — the second console entry is the browser's, not the application's.** The bug was filed
as "two console errors". Only one of them was ours. The other is the browser's own
`Failed to load resource: the server responded with a status of 404` entry for the preserved 404,
which no caller-side change can suppress. Removing it would require changing the endpoint's status
code. Covered by `apps/frontend/tests/regression/sprint-131-community-config-empty-state.test.tsx`
(5 cases: expected 404, cleared-after-load, 500, network failure, success).

**Siblings audited, deliberately unchanged:** `fetchNorms` (`routes/norms.ts:8` has no 404 path)
and `fetchStats` (`routes/stats.ts:177` 404s only when the community itself is missing, and it is
not fetched on mount).

---

## BUG-046 · [2026-09-16] · fixed

**Undeclared direct imports across 8 services** (repo-wide "declare what you import" violation).

Found by the Sprint 131 PR B `/simplify` altitude review (2026-09-16), a read-only scan of each
workspace's `src` with the declarations-gate regex:

| Service | Imported but undeclared |
|---|---|
| auth, community, request | `pg`, `express`, `cors`, `dotenv`, `jsonwebtoken` |
| cleanup | the same five, plus `express-rate-limit`, `winston` |
| notification | `pg`, `bull`, `express`, `cors`, `dotenv` |
| reputation | `pg`, `bull`, `express`, `cors`, `dotenv`, `ioredis` |
| social-graph | `pg`, `bull`, `express`, `cors` |
| simulation | `bcryptjs` |

All of these survive only on root hoisting, so Sprint 131 D1 (dotenv 16→17, #226), or any other root
bump, can silently change or de-hoist what these services run. Messaging was fixed in PR B
(`tests/regression/sprint-131-messaging-declarations.test.ts`, retired by PR B2 below).

**Maintainer decision (2026-09-16):** one dependency PR, before D1, that:
- declares the missing packages in all 8 services at root's exact ranges (surgical lock splice +
  strict `npm ci` per manifest);
- generalizes the declarations gate to every workspace, with an allowlist of known violations.

**Resolution (Sprint 131 PR B2, 2026-09-17).** Re-measured with a TypeScript AST walk
(`ts.createSourceFile` + `forEachChild`, not `ts.preProcessFile`, which misses `require()` inside a template
interpolation) over every tracked `.ts/.tsx/.js/.jsx/.mjs/.cjs` file in all 15 workspaces, with path aliases read from
each workspace's `tsconfig.json` `paths` and resolution from `package-lock.json`. That found **95 runtime-scope and 94
dev-scope violations**, and **confirmed the 8-service table above exactly**. The caveats anticipated here turned out to
be handled by construction: `@/` aliases come from tsconfig, and a real AST walk has no string false positives.

Scope was widened twice by maintainer decision on 2026-09-17:
- **`packages/shared`** — its compiled runtime also imported `bull` (`events/publisher.ts`) and `jsonwebtoken`
  (`middleware/auth.ts`), now `dependencies`, plus `pg` (`middleware/dbContext.ts`, used only as the `Pool` parameter
  type), now a **`peerDependency`** on the same single-provider contract as Express.
- **Test and tooling scope** — gated too, and fixed now: `jsonwebtoken` in notification/reputation/social-graph tests,
  `@jest/globals` in social-graph and `apps/frontend` tdd tests, and `@karmyq/shared`/`axios`/`jest-cli` in the `tests`
  workspace.

Two files stay allowlisted: `packages/shared/api/client.ts` (axios) and `api/mobile-storage.ts`
(`@react-native-async-storage/async-storage`) are two of the three `api/` files `packages/shared/tsconfig.json`
excludes from the build (ADR-028), so they are never compiled or shipped. The gate fails if either stops being a
violation, so an allowlist entry cannot outlive the thing it excuses — though a new, still-valid entry may be added.

The gate is `tests/regression/sprint-131-workspace-declarations.test.ts` (blocking, repo-wide), which replaced the
messaging-only gate.

**Caught during PR B2's own process review:** the first draft relied on range satisfaction to make a root-only bump
fail, and that does not work. When a root bump strands a workspace range, npm nests a satisfying older copy under
that workspace, so a satisfaction check reads the nested node and stays green. The repo already contained the
counterexample — root hoists `express-rate-limit@8.5.2` while `packages/shared` and `services/geocoding-service` each
run a nested `7.5.1`, with the gate green. The gate therefore carries a **second, separate check**: root's *hoisted*
version must satisfy every range a workspace declares for a package root also declares, with a three-entry
`DIVERGENCE_ALLOWLIST` (the two `express-rate-limit@^7` holdbacks and shared's `zod@^3.22.4`) plus a stale-entry test.
Proven by injection: with root hoisting `dotenv@17.4.2` and `dotenv@16.6.1` nested under all nine declarers, the
satisfaction check stays **green** and only the new check goes **red**. This is what actually forces a D-series root
bump to bump the workspace manifests in the same PR.

**No resolved version changed**: every added range is already satisfied by the hoisted version
the lockfile resolves, so `package-lock.json` changed only inside the 11 workspace nodes — no new package nodes and no
version edits — and strict `npx -y npm@11.19.0 ci` accepted it without rewriting the lock.

---

## BUG-047 · [2026-09-16] · open

**`npm ls --all` fails repo-wide with `ELSPROBLEMS`: `picomatch@2.3.2` is invalid for fdir.**

Seen during the Sprint 131 PR B strict-install proof (2026-09-16). `npx -y npm@11.19.0 ls --all
--workspace=<ws>` exits 1 with `npm error invalid: picomatch@2.3.2 …\node_modules\picomatch`, reported as
`invalid: ">=4.0.4" from node_modules/fdir`. It reproduced identically on services/messaging-service and on
the untouched services/notification-service, and the PR's lockfile diff contained no picomatch or fdir
lines, so it predates that PR.

Likely mechanism (not yet confirmed):
- root `package.json` override `"picomatch@3.0.0 - 3.0.1": ">=4.0.4"`;
- `fdir` 6.5.0 peer range `picomatch ^3 || ^4` (optional);
- hoisted `node_modules/picomatch` resolved at 2.3.2.

Impact: `npm ls` cannot be used as a clean-tree proof until this is fixed, and every dependency PR has to
explain the same red. Strict `npm ci` still succeeds.

---

## BUG-048 · [2026-09-19] · open

**`dotenv.config()` runs after the imports that read `process.env`, so a service-local `.env` never
reaches the module-scope consumers.**

Found during the Sprint 131 D1 `/simplify` altitude pass, while confirming that dotenv is nearly
decorative in the deployed images. Not introduced by D1 — `{ quiet: true }` does not affect it — and
it does not bite today, which is exactly why it is worth writing down before someone relies on `.env`.

ES module imports are hoisted and evaluated before any statement in the importing module. In
`services/auth-service/src/index.ts`, `import { initDatabase } from './database/db'` is line 11 and
`dotenv.config({ quiet: true })` is line 18. `database/db.ts:3-7` constructs its pool at module scope:

```ts
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ... });
```

That runs **before** dotenv populates `process.env`. The same shape was confirmed in
`request-service`, `community-service` and `notification-service`.

**Why it is invisible right now:** every deployed service gets its environment from compose
`environment:` blocks (`infrastructure/docker/docker-compose*.yml`), not from a `.env` — the
Dockerfiles copy no `.env` and `.env*` is gitignored. So `process.env.DATABASE_URL` is already set
before Node starts and dotenv changes nothing. Locally, `npm run dev` inherits a shell env in the
same way for most people.

**When it would bite:** a developer (or the simulation service, which `scripts/deploy.sh:375-381`
gives a generated `$SIM_DIR/.env` because it runs outside Docker) relies on a service-local `.env`
for a variable consumed at module scope. The value silently reads as `undefined`, and the failure
surfaces far from the cause — a pool pointed at nothing rather than a missing-variable error.

**Fix options**, none of which belong in a dependency bump:
- `node -r dotenv/config` (or an `import 'dotenv/config'` side-effect module imported first), so the
  env is populated before any other module body runs. Note the new
  `tests/regression/sprint-131-dotenv-quiet.test.ts` currently asserts no tracked file uses
  `dotenv/config`, precisely so adopting it is a deliberate decision — that assertion would move.
- Or defer the consumers: make `db.ts` build its pool lazily inside `initDatabase()` rather than at
  module scope.
- Or remove `dotenv` from the services entirely and let the container env be the only source, keeping
  it only where a real `.env` exists (simulation-service).

Related: `docs/gotchas/dotenv-config-must-pass-quiet.md`.

---

## BUG-049 · [2026-09-21] · fixed (Sprint 131, #257 `96ffa619`, deployed v11.64.0)

**Shared rate limiter puts every anonymous caller in ONE global bucket.**

`packages/shared/middleware/rateLimit.ts`'s `keyGenerator` returns `undefined` for requests without `req.user`, with
the comment "use default IP-based key generation". express-rate-limit has no such fallback in 7.5.1 or 8.7.0: in
`dist/index.cjs` it does `const key = await config.keyGenerator(...)` and then `store.increment(key)`, so every
anonymous request is counted under the same key, `undefined`.

A probe with real Express showed this under both versions. Two anonymous requests from IP A used up `max: 2`, and
IP B's first request then got 429.

~~The only consumer is auth-service.~~ **Correction (2026-09-22, during the fix).** A scan of all 1022 tracked
JS/TS files found 62 references. `globalRateLimiter` is mounted app-level in **seven** services — auth, community,
messaging, notification, reputation, request, social-graph — and `cleanup-service` builds its own limiter at
`src/index.ts:83`, and geocoding-service mounts two in plain JavaScript at `src/geocodingApp.js:17-18`. **Nine** services were affected, not one.

**Correction: the `user:<userId>` branch was unreachable almost everywhere, and the blast radius was wider than a login
lockout.** At *every* mount site the limiter sits ahead of `authMiddleware`, and `app.use(globalRateLimiter)` is
app-level, so `req.user` was not set when the key was computed. **One counterexample exists** and an earlier
version of this entry denied it: social-graph-service calls `app.use(authMiddleware)` at `src/index.ts:135`, ahead of
six route limiters, which therefore key by user. Its global and public limiters still key by IP. Since
`rateLimiters.standard` is a module-level singleton, request-service's ~12 route groups (`src/index.ts:76-181`)
shared **one** 60-per-minute bucket across the entire user base. Re-enabling rate limiting without this fix would
have throttled the whole site, not merely risked a 15-minute `/auth/*` lockout — which is the likeliest reason
`RATE_LIMIT_DISABLED=true` was set on the demo in the first place.

Not reproduced live, because doing so would lock out demo users.

Fixing the key alone is not enough — no service set `trust proxy`, so `req.ip` was the Docker gateway for every
request.

~~`infrastructure/nginx/nginx.conf` sets no `X-Forwarded-For`.~~ **Correction: nginx was already correct and needed
no change.** That is true of the repo file, but every `location` block ends with `include /etc/nginx/proxy_params;`,
and that file is not in the repo. Read read-only on the demo host under maintainer authorization on 2026-09-22, it
contains `proxy_set_header X-Real-IP $remote_addr;` and
`proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`, and `nginx -T` shows it included in all 25 proxying
location blocks. nginx runs on the host — it is absent from `docker-compose.prod.yml` — and proxies to
`127.0.0.1:300X` published container ports.

**The fix (Sprint 131):** two layers, not three.
- `keyGenerator` returns `ipKeyGenerator(req.ip ?? 'unknown')` for anonymous requests.
- The **eight services nginx proxies** set `app.set('trust proxy', 1)`. cleanup-service mounts a
  limiter but has no nginx route — it is reached directly on host loopback `127.0.0.1:3008` and
  over the Docker network — so it deliberately sets nothing —
  trusting an absent hop would have made `req.ip` forgeable and let anyone on the Docker network
  reset its admin limiter, which is mounted ahead of its auth middleware.

`1` is the only safe value here. `true` would trust the whole chain and let a client spoof `req.ip`; `'loopback'`
would not match the Docker gateway the container actually sees. Because nginx uses `$proxy_add_x_forwarded_for`, it
**appends** the real client last, so with one trusted hop a forged chain cannot move `req.ip` — probed against the
installed express 5.2.1 / proxy-addr 2.0.7 with chains of one, two and four forged entries.

Gated by `tests/regression/sprint-131-rate-limit-trust-proxy.test.ts` (AST, registry-derived, 4 injection proofs)
and `packages/shared/src/middleware/__tests__/sprint-131-rate-limit-key.test.ts` (behavioural, per-IP separation).

⚠️ **Still true after this fix:** limits are per-IP in eight of the nine limiter-mounting services, because moving
the limiters after `authMiddleware` is a separate change — logged in `docs/IDEAS.md` [2026-09-22]. social-graph-service
is the exception: its six post-auth limiters key per user. And the demo still runs `RATE_LIMIT_DISABLED=true`;
re-enabling it is a demo operation needing its own authorization.

Found during Sprint 131 D3 (express-rate-limit 8). Deliberately **not** fixed in D3, which is a dependency bump.

---

## BUG-050 · [2026-09-22] · fixed (Sprint 131, #256 `e5f7d8e1`, deployed v11.63.0)

**Postgres healthchecks pass while the database is still initializing, so dependents hit `ECONNREFUSED`.**

On a fresh data directory, the official image's `docker-entrypoint.sh` first runs a *temporary* server with
`-c listen_addresses=''` (postgres 15 alpine entrypoint, `docker_temp_server_start`). That server answers only
on the Unix socket, and it runs while `/docker-entrypoint-initdb.d` scripts such as `init.sql` execute.
Every healthcheck here ran `pg_isready` without `-h`, so it probed the socket and passed against that
temporary server. Services then connected over TCP and got `ECONNREFUSED`.

Seen on master: [CI/CD run 35667512603](https://github.com/ravichavali/karmyq/actions/runs/35667512603), the #255 merge.
- `karmyq-postgres-test` went `Healthy` at 23:32:13, while `init.sql` was running.
- auth, reputation and notification services got `connect ECONNREFUSED 172.18.0.3:5432` at 23:32:14–15.
- Integration Tests failed, so the image builds and **Deploy to Demo were skipped**: a green merge that silently
  didn't ship.
- #255's own PR run passed, so the failure is intermittent. A re-run of the failed jobs deployed.

Proven in a disposable `postgres:15-alpine` container (on the demo host; no ports published, no demo data) with an
8-second init script. The socket check first passed at **1.2 s**, during init. The `-h 127.0.0.1` check first passed
at **9.6 s**, just after the real server's final "ready to accept connections".

Fix: `pg_isready -h 127.0.0.1 …` in every healthcheck that gates a TCP client:
- `tests/docker-compose.test.yml` (the CI integration stack)
- `infrastructure/docker/docker-compose.yml`
- `infrastructure/docker/docker-compose.qa.yml`
- `.github/workflows/test.yml`
- both checks in `.github/workflows/regenerate-init-sql.yml`
- `scripts/deploy.sh`

Not changed: `scripts/archive/`, and the pre-push hook, which already passes `-h`.

The probe now correctly fails for as long as `init.sql` runs, so the three compose checks that gate on init also get
`start_period: 60s`: `tests/docker-compose.test.yml`, `infrastructure/docker/docker-compose.yml` (used by CI's Test
Docker Build and e2e jobs) and `docker-compose.qa.yml`. Without it, those failures count against `retries`: about 25 s
in the test stack and about 50 s in the other two.

Measured on the real 6873-line `init.sql`: init takes 2.2 s, and the TCP check passes at 3.9 s. `start_period` ends at
the first healthy probe, so it adds no delay.

---

## BUG-051 · [2026-09-22] · fixed (Sprint 131, #258 `8fbbeb5f`, deployed v11.65.0) · **HIGH**

**`POST /api/notifications/push/send` is unauthenticated: the internal guard fails open, and no
Compose file supplies the secret it depends on.**

Four facts, each read out of the file:

1. `services/notification-service/src/routes/push.ts:7-12` guards the router with
   `if (secret && req.headers['x-internal-secret'] !== secret)`. When `INTERNAL_SECRET` is unset the
   condition is falsy and the request passes straight through — it **fails open**.
2. `INTERNAL_SECRET` is wired to **request-service** (`docker-compose.yml:162`,
   `docker-compose.prod.yml:68`) and **social-graph-service** (`:318`, `:180`) only.
   **notification-service receives it in neither file**, so the guard is never armed.
3. The router is mounted at `services/notification-service/src/index.ts:68`, **before** the
   `authMiddleware`-protected `/notifications` router at `:70`. Express matches in order, so
   `/notifications/push/send` never reaches JWT auth.
4. nginx forwards the path publicly: `location ~ ^/api/notifications(/.*)?$` →
   `proxy_pass http://notification_service/notifications$1` (`infrastructure/nginx/nginx.conf:227`).

So `POST https://karmyq.com/api/notifications/push/send` with `{user_ids, title, body, data}` sends
an arbitrary push notification to arbitrary users, with no credential of any kind. The impact is a
phishing surface that lands on users' devices under the platform's own name.

Contrast `services/social-graph-service/src/middleware/internalAuth.ts`, which does this correctly:
`timingSafeEqual` over a SHA-256 of the secret, and **503 when unconfigured**. The two internal
guards disagree about the default, and the unsafe one is the publicly routed one.

**Not reproduced against the demo** — doing so would send real notifications to real devices. The
reasoning above is from the checked-in configuration; the deployed environment may differ if
`INTERNAL_SECRET` reaches the container by some path not in the repo, which is worth checking before
assuming exposure.

**The fix needs both halves, together.** Making the middleware fail closed without wiring the secret
would turn the endpoint into a 503; wiring the secret without failing closed changes nothing. Also
add `INTERNAL_SECRET` to notification-service in `docker-compose.yml` and `docker-compose.prod.yml`,
and confirm the demo host's `.env.demo` defines it before deploying. No in-repo caller invokes
`/push/send` today (only `push.ts` defines it), so failing closed breaks no existing flow.

Found during Sprint 131 BUG-049 `/security-review`, which flagged the fail-open default; the routing
and Compose halves were traced afterwards. Deliberately **not** fixed in the BUG-049 PR — different
service, different mechanism, and it is coupled to a demo environment variable.

**Fixed (2026-09-22), both halves together.** All four facts above were re-read out of the files
before any change; each still held.

- **Fail closed.** New `services/notification-service/src/middleware/internalAuth.ts` mirrors
  social-graph-service's guard — 503 `SERVICE_UNAVAILABLE` when `INTERNAL_SECRET` is unset or
  empty, 403 `FORBIDDEN` on a mismatch, `timingSafeEqual` over SHA-256 digests, neither secret
  logged. `src/routes/push.ts` now delegates to it instead of the inline `if (secret && …)`.
- **Secret wired.** `INTERNAL_SECRET` added to notification-service in **both**
  `infrastructure/docker/docker-compose.yml` and `docker-compose.prod.yml`, matching how
  request-service and social-graph-service already receive it.

⚠️ **A second defect surfaced while fixing the first, and it is the more dangerous of the two.**
The original guard was installed with `router.use(...)` on a router mounted at **`/notifications`**,
not at `/notifications/push` — so it gated **every** request under that prefix, including the
authenticated list, unread-count and preferences routes that are meant to fall through to the next
mount. That was inert only because `INTERNAL_SECRET` was never set for this service: the 403 branch
was unreachable. **Wiring the secret in — the other half of this very fix — is exactly what arms
it.** Measured on the real app before correction: with the secret configured,
`GET /notifications/:userId` and `GET /notifications/preferences` both returned
**403 FORBIDDEN**, and with it unset both returned **503**. Shipping the two halves as originally
written would have taken the entire notifications API down for every user on deploy.

The guard is therefore attached to the **single route** (`router.post('/push/send', internalAuth,
…)`), never to the router. After the correction those same three routes return **401 UNAUTHORIZED**
from `authMiddleware`, proving the guard no longer intercepts them. Six assertions in the gate hold
this line, across both the configured and unconfigured states.

The lesson generalises: **a fail-open guard hides its own blast radius.** Nothing about the
`router.use` mount was visibly wrong for as long as the condition could never fire, and the
service's whole test suite passed both before and after arming it. The defect was found by probing
sibling routes on the real app, not by any assertion that existed.

**The demo host was checked first, read-only (2026-09-22), before the fail-closed half was
written:** `~/karmyq/.env.demo` defines `INTERNAL_SECRET` exactly once, non-empty. Unlike
`RATE_LIMIT_DISABLED` (two assignments, later wins — see BUG-049) there is no duplicate to
shadow it, so the deployed route will authenticate rather than answer 503. The value was never
printed or logged; only its presence, count and length were read.

**Not reproduced against the demo by sending a push**, deliberately — doing so would deliver a
real notification to real devices. The exposure is established from configuration, and the fix is
proven by test instead.

Gated by `services/notification-service/tests/regression/sprint-131-push-internal-auth.test.ts`
(9 assertions). It drives the **real** Express app with the **real** guard — only the push
transport, database and Bull subscriber are mocked — and every rejection also asserts the
transport was never invoked, since a status code alone cannot prove the guard ran *before* the
handler, which is the half mount order controls. The regression tier is what
`npm test` runs for this service; `tdd/` is not.

**The gate was shown to discriminate, not assumed to.** Reconstructing the legacy predicate in a
throwaway app: it answers **200 and reaches the handler** on an anonymous request with the secret
unset, where the fixed guard answers **503 and does not**. (The injection was done by
reconstruction rather than by editing the shipped guard, which is the safer way round.)

**No caller was broken.** Nothing in the repo invokes this HTTP route; `src/events/subscriber.ts`
imports `sendPushToUsers()` and calls it in process. That is what the stale "called by event
handlers" note in `CONTEXT.md` and `services/registry.json` actually described — both corrected,
along with a documented response shape (`{ sent, failed }`) the code has never returned and an
implementation path (`src/services/pushNotificationService.ts`) that does not exist.

**Left alone deliberately:** `docker-compose.qa.yml`, `.staging.yml` and `.test.yml` still omit
`INTERNAL_SECRET` for this service. They are referenced only by archived scripts, not the live
deploy path, and qa already omits social-graph-service's too. Worth a separate sweep if any of
them is ever revived.

`src/index.ts` also now starts the server only under `require.main === module` and exports `app`,
matching social-graph-service, so the route can be tested end-to-end without binding port 3005.

**Live-verified 2026-09-23 after deploy** ([CI/CD run 35869203355](https://github.com/ravichavali/karmyq/actions/runs/35869203355),
all 9 services healthy, no rollback), against `https://karmyq.com/api`:

| Probe | Result |
|---|---|
| Anonymous `POST /notifications/push/send` | **403 `FORBIDDEN`** — was open before this fix |
| Same, wrong `x-internal-secret` | **403 `FORBIDDEN`** |
| Same, valid user JWT but no internal secret | **403 `FORBIDDEN`** — a login cannot substitute |
| Authenticated `GET /notifications/:userId`, `/unread-count`, `/preferences` | **200** each — the blast-radius regression is absent |
| Anonymous `GET /notifications/:userId` | **401 `UNAUTHORIZED`** from `authMiddleware`, not the guard |

A 403 rather than 503 also proves `INTERNAL_SECRET` reaches the container. Every `/push/send` probe
carried an **empty body**, so even an open guard would have answered 400 `MISSING_FIELDS` before
the transport: no notification could be sent by the verification itself. The success path was
deliberately never exercised against the demo.

---

## BUG-052 · [2026-09-23] · open

**The landing docs generator truncates endpoint descriptions to their first line.**
`extractEndpoints` in `scripts/generate-docs.ts` (around lines 70–73) keeps only the first line after each
`### METHOD /path` heading in a service's `CONTEXT.md`, so a description wrapped across lines is cut off
mid-sentence on the landing docs site.

- **Example:** the `POST /notifications/push/send` description in `apps/landing/src/data/docs/api.json` now
  stops mid-sentence at "…authenticated by the". `CONTEXT.md` wraps that description over three lines, since
  BUG-051 (#258). (The full sentence isn't quoted here: it contains a phrase in the license gate's claim
  vocabulary, `tests/regression/sprint-123-license-consistency-gate.test.ts`.)
- **Scope:** found by the Sprint 131 D4 final whole-branch review (PR #267), which counted 22 of 186 endpoint
  descriptions across 6 services truncated the same way.
- **Not caused by D4:** it is pre-existing and systemic. The landing build regenerates from source (the
  `apps/landing` build), so the deployed pages show the truncation too.
- **Suggested fix:** join the first paragraph (every line up to the first blank line) instead of taking one line.
- **Severity:** low (docs accuracy only).

---

## BUG-053 · [2026-09-24] · open

The TDD tier's automation is inert on the Windows box, and the docs say otherwise.

1. Root `package.json` wires `scripts/promote-tdd-tests.js` as `posttest`, but `.npmrc` sets
   `ignore-scripts=true`; on npm 10.8.2 `npm test` skips `posttest` (verified 2026-09-24 in a
   throwaway package using the repo's `.npmrc`: `test` ran, `posttest` did not). ADR-088:27,
   `docs/guides/testing-guide.md:130`, `tests/claude.md:26`, `scripts/claude.md:10` and
   `CURRENT_HANDOFF.md` (lines 376, 707) all describe it as running. Some sprint reports say it
   ran, so check npm on the Mac before rewriting them.
2. The pre-push hook's report-only TDD step runs `npm run test:tdd` = `turbo run test:tdd`, which
   fails with "Could not find task `test:tdd` in project" (`turbo.json` defines no such task). The
   hook pipes it through `| tail -20`, which masks turbo's exit code, so the step then prints
   "✓ TDD tests passed - consider promoting to regression!" (observed on a real push 2026-09-24).
   No TDD test has run on push, and the hook says they passed.

Found during the prepush-test-runner PR's `/code-review`; not fixed there (out of scope).

---

## BUG-054 · [2026-09-27] · FIXED in v11.122.0 (#347, `f32086f3`), deploy-verified 2026-12-04

Landing docs are never regenerated in CI or on deploy. `.npmrc` `ignore-scripts=true` (ADR-061) also suppresses npm pre/post lifecycle scripts, so `apps/landing`'s `prebuild` (`generate-docs`) never runs under `npm run build` (`ci.yml:249`, `scripts/deploy.sh:176`). karmyq.org/docs shows commitSha `8777c5dd` (2026-08-07), read from the tracked `build.json`, so docs content is only as fresh as the last committed regeneration. Found in Sprint 131 D7.

This is the same `ignore-scripts` mechanism as BUG-053, which covers `posttest` and the TDD promoter. BUG-054 is the `prebuild` case. For BUG-053: in D7, running the promoter by hand found 5 unrelated green `tdd/` files (auth S129 ×2, reputation S125, request S125 ×2), and they were left unpromoted.

**Fix (Sprint 149 PR A):** the landing `build` script is now `npm run generate-docs && next build --webpack` and `prebuild` is deleted; `generate-docs` calls the installed `tsx` (no `npx`). CI `build-landing` fails unless the built `build.json` `commitSha` equals HEAD. **Deploy proof to collect after the merge deploy** (it cannot be proven before): the deploy log's step 7 shows "Generating concepts from ADRs...", and the karmyq.org BuildStamp shows the merge SHA. **Deploy proof (2026-12-04, CI/CD run 47413018980 attempt 2, 14/14):** the deploy log shows "Generating concepts from ADRs...", and the karmyq.org docs BuildStamp reads `f32086f3`, the merge commit.

---

## BUG-055 · [2026-09-30] · **FIXED** (Sprint 132 PR S, #288, `b169472b`, v11.75.0; deployed 2026-09-30, CI/CD run 36787073927; live smoke: another user's notifications 403, spoofed `/matches?user_id` returns only the caller's matches, a non-participant `/matches/:id` 404) · **HIGH**

**Notification routes trust a client-supplied user id, so any logged-in user can read and change another user's notifications.** The router is behind `authMiddleware` (`services/notification-service/src/index.ts:72-80`), but no route compares the target user with the JWT:

- `GET /notifications/:userId` (`src/routes/notifications.ts:75`), `GET /:userId/unread-count` (`:108`), `PUT /:userId/read-all` (`:163`) and `GET/PUT /:userId/preferences` (`:219`, `:238`) use the **URL** id.
- `PUT /:notificationId/read` (`:127`) and `DELETE /:notificationId` (`:184`) use a **body** `user_id`.

The SSE stream in the same file already does the right check (`:19-35`: a URL id that differs from the token gets 403). The frontend always sends the caller's own id (`apps/frontend/src/lib/api.ts:643-655`), so scoping to the JWT breaks no legitimate caller. RLS on `notifications.notifications` does not help, because services connect as the table owner and there is no `FORCE ROW LEVEL SECURITY` in `init.sql`.

Found in the Sprint 132 plan review (2026-09-30). Sprint 132 PR C's `directed_request_created` would put private borrow-ask titles in these rows, so it must be fixed first. **Scheduled (maintainer, 2026-09-30): Sprint 132 PR S**, a standalone security PR ahead of PR A.

**Fix (PR S):** `router.param('userId')` in `services/notification-service/src/routes/notifications.ts` returns 403 `FORBIDDEN` (shared `sendForbidden`) for every `/:userId` route unless the URL id is the JWT caller, and mark-read/delete pass the JWT id to `markAsRead`/`deleteNotification` (whose SQL already requires `user_id = $2`) and ignore the body. No client change: the frontend already sends only the caller's own id. **Proof:** `services/notification-service/tests/regression/sprint-132-notification-caller-scope.test.ts` (real app + real `authMiddleware`; 11 of 16 red against the pre-fix routes, 16/16 after). The guard is a single `router.param('userId')`, so a future `:userId` route cannot skip it and the root `tests/integration/sprint-132-security-authz.integration.test.ts` (real services and Postgres, in CI's *Integration Tests* job).

---

## BUG-056 · [2026-09-30] · **fixed** (Sprint 133 PR S)

**`GET /requests/:id` has no visibility check and returns `requester_email`.** `services/request-service/src/routes/requests.ts:1675-1710` selects the request by id alone (plus `u.email AS requester_email`) for any authenticated caller. `getRequestReachability` runs only to compute `viewer_relation`, and never gates the response. Anyone holding a request id (ids surface in feeds, notifications and links) can read a request outside their communities, including its requester's email. The `community_isolation` RLS policy on `requests.help_requests` (`init.sql:6749`) does not bind the owner connection.

Found in the Sprint 132 planning chat (2026-09-30). Sprint 132 PR C adds a 404 for **directed** requests outside their audience; the general breadth for ordinary requests is **not** fixed there. It needs a maintainer decision on the intended visibility, for example whether to gate the response with `reachable || own || already_offered` and whether to drop `requester_email`.

- **Severity: MEDIUM** (proposed by Claude 2026-09-30; the maintainer may override). It is cross-community disclosure of request content plus requester email (PII) to any authenticated user. It is not HIGH because it needs a valid request UUID obtained through a legitimate channel, and PR S closes the two HIGH id-leaking reads (notifications, match views).
- **Owner:** the maintainer owns the visibility-policy decision; Claude implements once it is decided. It stays **separate** from the PR S authorization fixes.
- **Deadline: 2026-10-14** (the ≤ 2-week SLA for anything below high): decision plus fix, or a written, dated risk acceptance.
- **Fixed (Sprint 133 PR S; policy: maintainer 2026-10-08).** `GET /requests/:id` is readable when the caller
  is the requester, a responder on a match of **any** status (a completed helper keeps access after leaving
  the community), a member of a directed request's audience (the existing `directedAudienceSql` predicate
  stays in the SQL, so directed asks are no looser), or inside the request's visibility audience
  (`getRequestReachability`). Anything else gets the same 404 body as a missing id. `requester_email` is no
  longer selected. One reachability call serves both the gate and `viewer_relation`. **Proof:**
  `services/request-service/tests/regression/sprint-133-request-detail-visibility.test.ts` (red against the pre-fix
  route) and `tests/integration/sprint-133-request-detail-visibility.integration.test.ts` (real SQL:
  same-community 200 / other-community 404 equal to an absent id, platform 200, directed non-audience
  member 404, completed helper who left 200).

---

## BUG-057 · [2026-09-30] · **FIXED** (Sprint 132 PR S, #288, `b169472b`, v11.75.0; deployed 2026-09-30, CI/CD run 36787073927; live smoke: another user's notifications 403, spoofed `/matches?user_id` returns only the caller's matches, a non-participant `/matches/:id` 404) · **HIGH**

**Match views are not participant-scoped.** `GET /matches` (`services/request-service/src/routes/matches.ts:15-40`) applies only optional, client-supplied filters (`request_id`, `offer_id`, `status`, `user_id`), so a caller with no filters gets everyone's matches, and one with `user_id=<anyone>` gets that person's. `GET /matches/:id` (`:83-104`) checks only the id. Both return request titles and descriptions, and `/:id` also returns `requester_email` and `helper_email`. The frontend only ever passes the caller's own id (`CommitmentsTab.tsx:165`, `MyRequestsTab.tsx:61`).

Found in the Sprint 132 plan review (2026-09-30). **Scheduled (maintainer, 2026-09-30): Sprint 132 PR S**, a standalone security PR ahead of PR A (the caller must be the requester or the responder). PR C later adds the directed-request predicate on top.

**Fix (PR S):** `PARTICIPANT_PREDICATE` in `services/request-service/src/routes/matches.ts` (`r.requester_id = $n OR m.responder_id = $n`, the same definition the accept/reject/complete/delete handlers use; `POST /matches` sets `matches.offer_id` only to an active offer whose `offerer_id` equals the responder (the JWT caller, `src/routes/matches.ts` offer check), so the offerer is always the responder and the predicate needs no offerer term) is bound to the JWT caller on both reads. `GET /` ignores `user_id` (other filters still narrow it), and `/:id` 404s for non-participants. Every in-repo caller already filtered to its own matches: the web `CommitmentsTab`/`MyRequestsTab`/`matches/[id]`, the mobile feed and request detail, and the simulation workflows (`accept-offer`, `complete-match`, `dibs`, `offer`, `submit-feedback`). **Proof:** `services/request-service/tests/regression/sprint-132-match-participant-scope.test.ts` (8 of 10 red against the pre-fix routes, 10/10 after) and the root integration test above (outsider: `/:id` 404, no-filter/spoofed-filter lists empty, feedback 403; requester and helper: exact id).

**Same class, found by the PR S `/simplify` altitude review:** the feedback routes mounted on `/matches` (`services/request-service/src/routes/feedback.ts`) trusted a **query** `user_id` (`GET /matches/:id/feedback`: anyone could read a match's feedback by naming a participant) and a **body** `from_user_id` (`POST`: anyone could author feedback as either participant, although only on completed matches). Both now take the caller from the JWT. The only caller (the simulation's `submitMatchFeedback`) already sent its own id; the web app uses reputation-service's feedback endpoint instead.

---

## BUG-058 · [2026-10-01] · **fixed** (Sprint 133 PR S) · **MEDIUM**

**ADR-059's 30-day exemption cap has no live monitor.** The Sprint 125 amendment raised
`MAX_EXEMPTION_DAYS` from 7 to 30 (`scripts/audit-exemptions.js:58`). It did so on condition that
`.github/workflows/image-size-advisory-watch.yml` keeps re-measuring upstream every week, and it says
the cap "must go back to 7 in the same change" if that workflow is "removed or left failing". The
workflow watches `image-size` only (`scripts/check-image-size-upstream.js`), and `image-size` left the
tree in Sprint 128. The watch has therefore failed every Monday since at least 2026-09-14, with the
signal "metro@0.87.1 no longer declares a image-size dependency", and issue #236 is still open. The
cap is still 30. A monitor that is always red has stopped being a monitor, and nothing re-measures
upstream for any other exempted package.

Found 2026-10-01 while exempting `node-forge` GHSA-86w9-cpqp-85rv (ADR-059 amendment, Sprint 132).
That exemption was capped at 7 days by hand to respect the rule.

- **Fix options (maintainer decides):**
  - (a) Generalize the watch to every package in `security/audit-exemptions.json`, driven by the
    registry with no shadow map, and retire the image-size specifics.
  - (b) Revert `MAX_EXEMPTION_DAYS` to 7, together with its tests and ADR-059, and delete the
    obsolete workflow.

  Either way, close #236.
- **Owner:** Claude (dependency lane). **Deadline: 2026-10-15** (≤ 2-week SLA).
- **Fixed (Sprint 133 PR S, option (b), maintainer 2026-10-08):** `MAX_EXEMPTION_DAYS` is 7 again; the
  workflow, `check-image-size-upstream.js` and `sprint-125-image-size-monitor.test.ts` are deleted;
  ADR-059 amendment "cap restored to 7 days". `sprint-123-audit-exemption-gate.test.ts` derives its
  boundary from the constant, pins 7, and proves 7 days accepted / 8 rejected; a live entry stretched to
  8 days was shown to turn the regression red. #236 is closed after merge.

---

## BUG-059 · [2026-10-02] · closed (advisory withdrawn; exemption deleted in Sprint 134 PR X, v11.98.0) · **HIGH**

**`braces` GHSA-vfj7-8cjw-p6xm has no fix and is exempted for 7 days.** The advisory (stack
exhaustion on deeply nested patterns) covers every `braces` version, and 3.0.3 is the latest. It was
GitHub-reviewed 2026-10-02 22:36Z and blocked the master deploy of Sprint 132 PR A (#290, run
37077914525, attempt 2) with 18 high findings. Production reach is only `apps/mobile` → `expo` →
`@expo/cli` → `@expo/metro-file-map` → `micromatch` → `braces` (developer tooling); no service image
and no repo source reaches it. Originally exempted until 2026-10-09 (ADR-059 amendment "braces exemption");
currently exempted until the Deadline on the Owner line below.

- **Resolve by:** a patched `braces` (Dependabot security updates open a PR when one appears) or
  an upstream move of `micromatch`/`@expo/metro-file-map` off it; then delete the exemption.
  Otherwise renew by hand before the Deadline below: `npm view braces version`, the GHSA page,
  `npm ls braces --all`.
- **Owner:** Claude (dependency lane). **Deadline: 2026-10-26** (exemption expiry; ≤ 1-week SLA). **Renewed 2026-10-19** by maintainer decision after a hand re-check found no fix (3.0.3 latest, `first_patched_version: null`, not withdrawn; micromatch 4.0.8 latest still depends on `braces ^3.0.3`; production reach re-checked unchanged); `node-forge` was renewed alongside it, also to 2026-10-26. Evidence for this and the earlier renewals (2026-10-17, 2026-10-14, 2026-10-08): the ADR-059 renewal amendments.
- **Resolution (Sprint 134 PR X, 2026-10-26):** GitHub withdrew GHSA-vfj7-8cjw-p6xm on 2026-10-23 12:53Z, and
  `npm audit` no longer reports `braces`. The exemption is deleted. `braces` is still 3.0.3, with no code
  change; nothing in the tree moved. ADR-059 amendment "Security PR X".

---

## BUG-060 · [2026-10-05] · **CONFIRMED** (Sprint 133 PR B) · fixed (Sprint 133 PR Q, v11.88.0, `36a9972f`, deployed 2026-10-16) · **HIGH**

**UNVERIFIED: competing workers may lose shared-queue events other than completion.** The
maintainer-relayed PR #293 review suspects `request_created`, `karma_awarded`,
`user_joined_community` and `interaction_feedback_submitted` on `karmyq-events` are taken by
workers without matching named handlers, failing the job instead of delivering it to the intended
subscribers. This has not been reproduced. PR C repairs the reproduced `match_completed`
competition with per-service queues; the other event types remain separate later-sprint scope.
Reproduce and inspect retry/failure behavior before planning a broader delivery change.

**Confirmed (2026-10-13, Sprint 133 PR B Task B1).** Two independent proofs:

- **Mechanism, from the installed source (`bull@4.16.5`).** `getNextJob` moves ANY waiting job to active
  with `brpoplpush` (`node_modules/bull/lib/queue.js:1246`); `lib/commands/moveToActive-8.lua` has no
  job-name filter. `processJob` then fails a job whose name the worker never registered with
  `Missing process handler for job type <name>` (`queue.js:1203-1208`). A deterministic probe on a
  scratch queue reproduces exactly that failure.
- **Live, against the real notification, reputation and social-graph containers**
  (`tests/integration/sprint-133-bug-060-shared-queue.integration.test.ts`, CI run 38465333100, job
  115532264069). 60 `request_created` jobs published with the production options (`attempts: 3`,
  exponential backoff): **45 delivered, 15 permanently failed and never reached notification-service
  (25%)**; 38 jobs had at least one `Missing process handler` attempt (77 lost attempts). Every
  completed job wrote exactly one notification; every error was the missing-handler error.

**Impact today:** every event on `karmyq-events` that is handled by only some of the three consuming
services is subject to the same loss (`request_created`, `karma_awarded`, `match_created`, the offer/dibs
events, `join_request_created`, `interaction_feedback_submitted`, …). Retries reduce but do not remove it:
each attempt is a fresh draw among the attached workers.

**Scope this sprint (spec Critical Note 7):** only the new `skill_endorsement_changed` event avoids it, on
the dedicated queue `karmyq-skill-endorsement-social-graph` (ADR-100). No other event's transport changes
in Sprint 133. **Severity: HIGH** (decided 2026-10-13 in the PR #303 review): user-visible notifications are silently
dropped. **Plan (review recommendation, 2026-10-13):** a separate, urgent queue-migration PR immediately
after PR B and **before PR D**, targeting **2026-10-15**, moving the remaining events to per-consumer queues
(the `match_completed` pattern in `services/request-service/src/events/completionEvents.ts`). HIGH SLA
deadline: **2026-10-20**. Re-run `tests/integration/sprint-133-bug-060-shared-queue.integration.test.ts`
against the migrated events; its live half should then show 0 missing-handler failures.

**Fixed (Sprint 133 PR Q, #305, ADR-101; v11.88.0 `36a9972f`, deployed 2026-10-16).** Every event is routed by
`packages/shared/events/routes.ts` to the one queue its consumer owns (`karmyq-events-notification`,
`karmyq-events-reputation`), to a dedicated transport, or nowhere (unconsumed: not enqueued). A consumer refuses to
start unless its handlers equal its routes exactly. cleanup-service, which wrote `dibs_expired` and `match_reminder`
straight to `karmyq-events` with a single attempt, now publishes through the router. Nothing publishes to
`karmyq-events` any more; its legacy handlers stay for one release to drain old jobs.
`tests/regression/sprint-133-pr-q-event-routes.test.ts` gates publish sites, consumers and the registry.
`tests/integration/sprint-133-pr-q-per-consumer-queues.integration.test.ts` publishes through the real router against
the real containers. The B1 live test is unchanged (it still publishes to the legacy queue directly) and is retired
with the legacy handlers.

---

## BUG-061 · [2026-10-06] · fixed

**SECURITY:** `DELETE /api/requests/:id` (`services/request-service/src/routes/requests.ts:2117`)
authorizes the caller from `req.body.user_id` instead of the JWT (`req.user.userId`); no middleware
overrides it. Any authenticated user can cancel any request, including a private directed ask, by
sending the requester's id in the body. `PUT /:id` on the same router correctly uses the JWT. Same
body-`user_id` pattern to audit: `offers.ts:164`, `offers.ts:234`, `adminActions.ts:109`. Found
during the Sprint 132 PR C live smoke (Claude). Fix: derive `user_id` from `req.user`; regression
test that a non-requester with a forged body `user_id` gets 403 and the request stays open.

**Fixed (2026-10-06, v11.82.0).** The audit found 10 handlers in two services trusting a body
id; all now use the JWT caller. `adminActions.ts:109` was a false lead (its `user_id` is the
proposed member; the admin check already uses the JWT). Worst case: `POST
/communities/:communityId/members` took `user_id` **and `role`** from the body with no caller
check, so any logged-in user could make themselves admin of any community; it is now admin-only.
Also fixed: `PUT`/`DELETE /communities/:id`, norm create/approve/delete, `POST`/`PUT`/`DELETE
/offers`. Whether any of these were exploited on the demo was not investigated.

---

## BUG-062 · [2026-10-08] · **fixed** (Sprint 133 PR S) · **HIGH**

**Member email disclosure.** Found in the Sprint 133 planning chat (Claude). It was established by
reading the code, not by a live probe.

- `GET /api/users/:userId` is **anonymous**. There is no `authMiddleware` at the mount
  (`services/auth-service/src/index.ts:59`) or on the route (`routes/users.ts:16`), and it selects
  `email` (`:21`). Anyone holding a user id gets that user's email.
- `GET /communities/:id` (`services/community-service/src/routes/communities.ts:344`) and
  `GET /communities/:communityId/members` (`routes/members.ts:28`) return every member's
  `user_email` to any authenticated viewer. The People tab is open to non-members. The members list
  also accepts any `status`, so pending members are listed too.
- ~~Side bug: `GET /users/me/settings` is shadowed by `GET /users/:userId`.~~ **Withdrawn 2026-10-11:** a real-router probe returned 200 from the settings handler on both the base and PR S heads (2026-10-11): `/:userId` matches one path segment, so it cannot capture `/me/settings`. The
  original diagnosis came from reading registration order, not from a probe.

This also undercuts BUG-056: dropping `requester_email` from `GET /requests/:id` is pointless while
`requester_id` plus `/users/:id` gives the same email anonymously.

- **Scheduled (maintainer, 2026-10-08): Sprint 133 PR S.** `/users/:userId` requires auth and returns
  email to the user themself only. Community detail and members return `user_email` only to live
  admins (and the caller's own row). Non-admins may list only active members. (The route-order "side bug" above was withdrawn.)
- **Owner:** Claude. **Deadline: 2026-10-15** (≤ 1-week SLA for HIGH).
- **Fixed (Sprint 133 PR S).** `GET /users/:userId` takes `authMiddleware` and selects `email` only for
  the caller's own id. Community detail and `GET /communities/:id/members` shape rows with
  `services/community-service/src/utils/memberVisibility.ts`: `user_email` only for a **live** active
  admin (`communities.members`, never the JWT claim) or on the caller's own row; non-active rows
  (pending join requests and their messages) only for live admins and **moderators**, who approve joins
  (`members.ts` PUT), and for the member themself (the page derives "pending" from the caller's own row).
  A non-steward asking the members list for any `status` other than `active` gets 403. The PR's
  untruncated `.email` inventory found one more site of the same class: `GET /offers/:id` returned
  `helper_email` to any caller with no client reading it; it is dropped. Remaining email reads are the
  caller's own (auth, JWT), participant-scoped (`GET /matches/:id`), requester-owner-scoped provider
  offers (`offersDb.ts`), admin-only export (see BUG-063), internal delivery (notification subscriber)
  or messaging participants (out of scope). **Proof:** `services/auth-service/tests/regression/sprint-133-user-profile-email.test.ts`,
  `services/community-service/tests/regression/sprint-133-member-email-admin-only.test.ts` (incl. a JWT claiming
  admin without a live admin row), and the offers case in the request-service file.

---

## BUG-063 · [2026-10-10] · fixed (Sprint 134 PR A, v11.94.0) · **LOW**

**Community data export always fails: it reads a schema that does not exist.** Every handler in
`services/community-service/src/routes/export.ts` (`:68`, `:127`, `:287`, `:305`, `:342`, `:367`) queries
`community.memberships`. The schema is `communities` and the table is `members` (CLAUDE.md *Database*);
`init.sql` has no `community.memberships`. The admin check therefore throws and the export returns 500 to
everyone, admins included. It leaks nothing (it fails closed), which is why it is LOW. Found 2026-10-10 by the
Sprint 133 PR S `.email` inventory (`export.ts:122` and `:301` select member emails for the admin export).
The frontend calls it (`communityService.exportCommunityData`, `apps/frontend/src/lib/api.ts:295`).

- **Fix:** `communities.members`, plus a real-SQL test that an admin export succeeds and a member gets 403.
- **Owner:** unassigned. **Deadline: 2026-10-24** (≤ 2-week SLA).
- **Wider than filed (verified against `init.sql`, Sprint 134 planning).** The schema name was one of seven
  defect groups: `community.memberships`/`communities`/`norms`/`settings` (schema is `communities`, table
  `members`); `members.created_at` (it has `joined_at`); `help_requests.community_id` (link through
  `requests.request_communities`); `norms.approval_count` (count `communities.norm_approvals`); four
  nonexistent `settings` columns (`match_ttl_days`, `session_ttl_days`, `karma_decay_enabled`,
  `karma_half_life_months`); `trust_scores.helps_given/helps_received`; and an unqualified `created_at` date
  filter, ambiguous once `auth.users` is joined. The mocked regression test encoded the wrong names.
- **Resolution (Sprint 134 PR A):** every query repaired (maintainer: repair every section). The activity
  report's four counts are now distinct (the old Requests Completed counted the same thing as Helps Given).
  Proof: a schema-truth gate (`services/community-service/tests/regression/sprint-134-export-schema-truth.test.ts`)
  and a real-SQL integration test (`tests/integration/sprint-134-community-export.integration.test.ts`). The
  directed-surface allowlist lost its two export exceptions. **Shipped v11.94.0**: #311 merged `bf524296` (2026-10-21),
  CI/CD 39666220132 green (deploy + health). Inside the SLA (due 2026-10-24).

---

## BUG-064 · [2026-10-10] · fixed (Sprint 133 PR V, v11.89.0) · **MEDIUM**

**Standing offers have no visibility gate.** `GET /offers` (`services/request-service/src/routes/offers.ts:16-60`)
lists every `requests.help_offers` row filtered only by optional client-supplied `community_id`/`status`/`type`,
and `GET /offers/:id` (`:64`) checks only the id. Any authenticated user reads offers (title, description,
offerer name, community name) from communities they do not belong to. Found 2026-10-10 by the Sprint 133 PR S
`.email` inventory; `helper_email` was dropped from `/offers/:id` in that PR, but the breadth is a policy
question (should a standing offer follow its community's membership, like requests?) and was not changed.

- **Reviewer recommendation (PR #301 review, 2026-10-11; not yet a maintainer decision):** community
  membership plus owner access. BUG-063 should be assigned separately.
- **Owner:** the maintainer decides the intended visibility; Claude implements. **Deadline: 2026-10-24**
  (≤ 2-week SLA), or a dated risk acceptance.
- **Maintainer decision (2026-10-16, Sprint 133 planning):** readable by the **offerer and live members of the
  offer's community**; `is_public` is not consulted. Every "not yours" answer on `GET /offers/:id`,
  `PUT`/`DELETE /offers/:id` and the `POST /matches` offer lookup becomes the same 404 as a missing id (today they
  answer 403 or 400 for a foreign offer, which reveals that it exists). Fixed in **Sprint 133 PR V**
  (`docs/superpowers/plans/2026-10-16-sprint-133-pr-v-visibility.md`), together with BUG-065.
- **Fix (Sprint 133 PR V, #306):** `routes/offers.ts` `offerReadableSql` (owner or live member) on `GET /offers`
  and `GET /offers/:id`; `PUT`/`DELETE`/`PUT /privacy` and the `POST /matches` offer lookup select by id AND offerer,
  so a foreign offer is the same 404 as a missing one. Tests: `tests/integration/sprint-133-pr-v-read-boundary.integration.test.ts`
  (offer boundary, oracles on every write route), `services/request-service/tests/regression/sprint-133-pr-v-read-boundary.test.ts`.
  **Shipped:** merged as `05d29d28` (#306, v11.89.0), deployed by CI/CD 38985813305 (all services healthy, no rollback). **Smoke-covered live (2026-10-19)** after Sprint 133 PR D's
  curated reset seeded standing offers: as Maria, `GET /offers` lists both Portland Mutual Aid offers and not the Rides offer;
  `GET /offers/<rides>` is 404 (not 403); `GET /offers/<Sophia offer>` is 200; as Marcus Lee (Rides member, not the offerer)
  the Rides offer is 200. `verify:demo` `offerBoundary` passes on the same data.

---

## BUG-065 · [2026-10-10] · fixed (Sprint 133 PR V, v11.89.0) · **HIGH**

**`GET /requests?community_id=X` lists any community's requests to any authenticated user.** The browse
list (`services/request-service/src/routes/requests.ts` `GET /`, built by `utils/queryBuilder.ts`
`buildRequestsQuery`) filters only by client-supplied `community_id`/`status`/`type`/`requester_id`, with
no membership or reachability check. A non-member therefore reads full rows (title, description,
payload, requirements, requester name) of a community-scoped ask that `GET /requests/:id` now 404s
(BUG-056), so the detail gate can be bypassed in one call. Found 2026-10-10 by the Sprint 133 PR S
`/code-review`. **The admin-notes half is fixed in PR S:** `include_admin_notes=true` used to join
`requests.request_admin_notes` for any caller (the community page sends it for every viewer,
`useCommunityData.ts:182`); it is now honored only for a live admin/moderator of `community_id`.

- **Open policy question (maintainer):** apply the BUG-056 rule to the list (rows the caller can read:
  own, any-status match responder, directed audience, or reachable), or restrict `community_id` browsing
  to live members. Either way, a real-SQL test that an outsider's list omits a community-scope ask.
- **Reviewer recommendation (PR #301 review, 2026-10-11; not yet a maintainer decision):** use the detail
  route's visibility boundary for the list, keeping directed requests excluded from public browsing.
  Membership-only filtering would discard intended cross-community reach (trust-network, platform, sister
  communities). The reviewer stresses this is still a bypass of the request-privacy boundary until fixed.
- **Owner:** maintainer decides; Claude implements. **Deadline: 2026-10-17** (≤ 1-week SLA for HIGH), or
  a dated risk acceptance.
- **Maintainer decision (2026-10-16, Sprint 133 planning):** the list uses **the same boundary as the detail
  route**. Directed asks stay out of public browsing. One SQL fragment in `services/request-service/src/db/eligibility.ts`
  serves both, with a real-SQL list/detail parity test over every (viewer, ask) pair. The same planning inventory
  found four more community reads of request data gated on the JWT `communities` claim, not a live lookup
  (`routes/requests.ts:1336` community feed view, `:1422` pulse, `:1467` open-asks, `:1553` retention policy). A member
  removed from the community keeps reading them until their token refreshes. They are fixed in the same PR.
  Fixed in **Sprint 133 PR V** (`docs/superpowers/plans/2026-10-16-sprint-133-pr-v-visibility.md`), together with
  BUG-064. If PR V has not merged by the end of 2026-10-17, its Task V0 proposes a dated risk acceptance for the
  maintainer to sign.
- **Fix (Sprint 133 PR V, #306):** `db/eligibility.ts` `requestReadableSql` is the one boundary; `buildRequestsQuery`
  ANDs it on the browse branch with the viewer always bound (a spoofed `requester_id` stays browse), and
  `getRequestReachability` builds its columns from the same helpers. The four claim-gated community reads call
  `isActiveMember`. Tests: `tests/integration/sprint-133-pr-v-read-boundary.integration.test.ts` (list/detail parity
  over every viewer/ask pair by identity with three named exceptions, outsider and spoofed-requester lists, stale-claim
  403s), `services/request-service/tests/regression/sprint-133-pr-v-read-boundary.test.ts`. **Shipped:** merged as `05d29d28` (#306,
  v11.89.0), deployed by CI/CD 38985813305. Live read-only smoke as maria.reyes 15/15, with a member control: across six communities
  she is not in, a member sees 993 community-scope asks and she sees 0.

---

## BUG-066 · [2026-10-15] · fixed (Sprint 133 PR Q, v11.88.0, `36a9972f`, deployed 2026-10-16) · **MEDIUM**

**Offer and on-duty push notifications have never been sent.** The notification-service handlers for
`offer_submitted`, `offer_accepted`, `offer_declined` and `provider_went_on_duty` destructured their fields
(`requesterUserId`, `providerUserId`, `price`, `communityIds`) from `job.data`. The shared publisher wraps every
event as `{ eventType, payload, timestamp, source }`, so those fields were always `undefined`.
`sendPushToUsers([undefined], …)` found no device token (`services/notification-service/src/lib/expoPush.ts:28-35`)
and returned without sending. `provider_went_on_duty` returned even earlier, at `if (!communityIds?.length)`. Nothing
failed, so nothing was logged. The handlers were written that way in `ea43bed8` (2026-03-26), and no test covered
any of them. Found by the Sprint 133 PR Q event inventory.

**Fixed (Sprint 133 PR Q, #305).** All four read `job.data.payload`, and each returns without pushing when its recipient
is missing. `services/notification-service/tests/regression/sprint-133-pr-q-consumer-queue.test.ts` asserts the exact
push (recipient, title, body, data) for each event and that a missing recipient sends nothing.

---

## BUG-067 · [2026-10-15] · fixed (Sprint 133 PR Q, v11.88.0, `36a9972f`, deployed 2026-10-16) · **MEDIUM**

**Interaction feedback has never updated trust scores.** The reputation-service `interaction_feedback_submitted`
handler (`services/reputation-service/src/events/subscriber.ts`) ran `UPDATE reputation.trust_scores … SET …,
updated_at = CURRENT_TIMESTAMP`. `reputation.trust_scores` has no `updated_at` column (it has `last_updated`, which
`karmaService.ts` uses), so every delivery failed with `column "updated_at" of relation "trust_scores" does not exist`.
It failed all 3 attempts and was parked. Before ADR-101, BUG-060 hid it: most feedback jobs were taken and failed by
notification or social-graph workers first. The handler has been written this way since `d01a5e3b` (2025-12-13). Its
unit test mocked the query, so the column was never checked. Found by the PR Q integration test (CI run 38795162265):
the 20 feedback jobs reached reputation's own queue and all failed in the handler.

**Fixed (Sprint 133 PR Q, #305).** It sets `last_updated`. The same handler also threw on any feedback that omitted a rating
(`.toFixed` on the `numeric` string node-pg returns) and would concatenate a rating sent as a string; it now coerces
both with `Number()`. `services/reputation-service/tests/regression/
sprint-133-pr-q-consumer-queue.test.ts` checks every column the handler sets against the `reputation.trust_scores`
definition in `infrastructure/postgres/init.sql`. The PR Q integration test asserts the exact feedback totals after 20
real deliveries.

---

## BUG-068 · [2026-10-15] · fixed (code: Sprint 134 PR L; data drop: PR L2) · **MEDIUM**

**`POST /requests/matches/:matchId/feedback` always fails, so interaction feedback is never published.** The route
(`services/request-service/src/routes/feedback.ts:46`) selects `r.community_id` from `requests.help_requests`, which
has no such column: a request's communities live in `requests.request_communities` and there can be several. Postgres
raises `column r.community_id does not exist` and the route returns 500 before `interaction_feedback_submitted` is
published, so the reputation queue added by ADR-101 (and the BUG-067 handler fix) never receives a real event. Found
by the Sprint 133 PR Q `/code-review`; the PR Q integration test publishes synthetic events, so it cannot see this.

- **Open policy question (maintainer):** which community should a feedback event credit? The match's request may
  span several communities; the reputation handler updates one `trust_scores` row per `(user, community)`.
- **Owner:** the maintainer decides; Claude implements. Needs a real-SQL route test (the existing feedback tests mock
  the query). **Deadline: 2026-10-29** (≤ 2-week SLA), or a dated risk acceptance.
- **Reclassified: dead route (Sprint 133 planning, 2026-10-16).** The router is mounted at `/matches`
  (`services/request-service/src/index.ts`), so the path is `POST /matches/:matchId/feedback`, and **no client calls
  it**. The web app rates through reputation-service `POST /reputation/feedback` (`apps/frontend/src/lib/api.ts:791`),
  which writes `feedback.feedback` and already restricts attribution to one of the request's communities (BUG-013).
  The only caller is `services/simulation-service/src/api-client.ts:461`, which discards errors
  (`.catch(() => null)`), so the 500s went unnoticed. The route alone writes `requests.interaction_feedback` and,
  through the event, the `trust_scores` averages (`avg_helpfulness`, `avg_responsiveness`, `avg_clarity`). Only
  reputation's community-health endpoint (`routes/health.ts`) reads them, and they are always 0.
- **Maintainer decision (2026-10-16):** **retire it**, in the ADR-101 legacy-handler removal PR, which already edits
  the reputation subscriber and the event route table: the route, the `interaction_feedback_submitted` event (publisher,
  `packages/shared/events/routes.ts` entry, reputation handler), the simulation call, and the health endpoint's reads of
  the averages. What happens to the `interaction_feedback` table and the `trust_scores` average columns is decided in
  that PR's plan (a column drop needs a migration). Still due **2026-10-29**.
- **Fixed in code (Sprint 134 PR L, 2026-10-22).** Removed: both `/matches/:matchId/feedback` routes (GET too: it read
  only `requests.interaction_feedback`, which the failing POST never wrote), their mount and three directed-surface
  allowlist entries; `interaction_feedback_submitted` from the routing table and `services/registry.json`; the reputation
  handler, and with it reputation's consumer queue (it was the only routed event; ADR-101 amendment); the simulation's
  `submitFeedback` action and `ApiClient.submitMatchFeedback`. The policy question above is moot: nothing publishes the
  event. Tests: `services/request-service/tests/regression/sprint-134-bug-068-feedback-retired.test.ts` (real app, both paths
  reach the 404 handler with no feedback SQL), the live 404 case in `tests/integration/sprint-132-security-authz.integration.test.ts`,
  and the tightened `tests/regression/sprint-133-pr-q-event-routes.test.ts`. **Dropped in PR L2 #320**
  (`47c9a323`, v11.101.0, deployed 2026-10-27): the
  `requests.interaction_feedback` table, the four `trust_scores` columns and the three `community_health_metrics`
  averages, and the health endpoint's reads of them (with BUG-070).

---

## BUG-069 · [2026-10-16] · fixed (Sprint 134 PR K, ADR-102) · **MEDIUM** (proposed)

**Admin and moderator write checks trust the JWT `communities` claim, not live membership.** CLAUDE.md
(*Authentication*) requires authorization decisions to re-derive membership from `communities.members`; the claim is a
login-time snapshot. These sites gate writes on the claim alone, so a demoted or removed admin keeps admin powers until
the token expires (1 hour, `services/auth-service/src/routes/auth.ts:74`):
`services/request-service/src/middleware/adminAuth.ts:106` (`requireAdmin`: an admin role in **any** community admits
the caller to the `/admin/schemas` and request admin-actions routers), `services/request-service/src/routes/adminActions.ts:11`
(`isAdminOrModOfRequestCommunity`), and `services/request-service/src/routes/collectives.ts:447,485`. Files in other
services also read the claim and are **not yet classified**: `community-service` `routes/communities.ts`, `fusions.ts`,
`splits.ts`, `trust-questions.ts`; `reputation-service` `routes/providerReviews.ts`, `reputation.ts`;
`social-graph-service` `database/trustEdgeDb.ts`, `routes/trustDecayConfig.ts`. Found 2026-10-16 by the Sprint 133 PR V
planning inventory (the four request-service *read* gates of the same kind are fixed in PR V under BUG-065).

- **Fix:** one live-role helper per service, used by every gate; a real-SQL test per site where the token claims
  `admin` but the row says `member` (or `left`), expecting 403. Classify every hit of
  `grep -rn "\.communities" services/*/src` untruncated first; hint-only reads (defaults, event fan-out) stay.
- **Owner:** unassigned; the maintainer sets severity (5 services, 1-hour window). **Deadline: 2026-10-30** (≤ 2-week
  SLA at the proposed MEDIUM).
- **Fixed (Sprint 134 PR K, 2026-10-22; ADR-102).** The untruncated inventory found 136 `.communities` hits: 90 SQL
  table references, 19 other objects, 27 claim reads. 21 claim reads were gates (12 sites, 31 routes, four services:
  request, community, reputation, social-graph; the auth-service read is the `/verify` echo). Each service now has one
  `liveRole` module, `(communityId, userId)`, and every gate awaits it. The six hint-only reads and the shared tenant
  middleware's are allowlisted in `tests/regression/sprint-134-pr-k-claim-gate.test.ts`, which fails on any other claim
  read, any un-awaited live-role call, and any service read of `req.communityRole`. Real SQL:
  `tests/integration/sprint-134-pr-k-live-admin-role.integration.test.ts` (demoted admin, removed admin, live admin with
  an empty claim, on all 31 routes). `social-graph database/trustEdgeDb.ts` was SQL only. Found on the way: BUG-071.

---

## BUG-070 · [2026-10-20] · fixed and deployed (Sprint 134 PR L2 #320, v11.101.0, 2026-10-27) · **LOW** (proposed)

**The BUG-063 defect class outside the export router: queries read `help_requests.community_id`, which does not exist.**
`requests.help_requests` has no `community_id` (a request's communities are in `requests.request_communities`;
`infrastructure/postgres/init.sql` `CREATE TABLE requests.help_requests`). Found by the Sprint 134 planning `/code-review`
on #310 plus an untruncated grep of `r.community_id` across `services/*/src` (2026-10-20):

- **reputation-service, live.** `src/services/healthMetricsService.ts:18`, `:31`, `:48` (the nightly 02:00 cron
  `src/cron/healthMetricsCalculator.ts:13` → `calculateAllCommunityMetrics`) and `src/routes/health.ts:168`, `:179`, `:192`
  (the `GET /community-health/:communityId` current-metrics fallback). Every call fails with
  `column r.community_id does not exist`, so `reputation.community_health_metrics` never receives a fresh snapshot and the
  fallback 500s. It fails closed and exposes nothing.
- **request-service, dead code.** `src/services/feed/feedComposer.ts:278-288`, `:348-356`, `:516`. The `FeedComposer` class
  has no importer (`routes/feed.ts:6` uses `SocialKarmaFeedComposer`), so it never runs.

Not affected: every other `r.community_id` hit is a JavaScript row mapping over a query that selects `community_id` from a
table that has it. `services/request-service/src/routes/feedback.ts:46` is BUG-068 (retired in Sprint 134 PR L).

- **Fix (Sprint 134 PR L2):** shared `communityHealthMetrics.ts` scopes completed matches with a
  `request_communities` EXISTS; the nightly snapshot/cache and health-route fallback use the same reader.
  The dead `FeedComposer`, its dedicated tests, and its cases in mixed suites are removed (the inventory
  confirmed test importers but no production importer). The retired table and seven average/count columns
  are dropped in one migration. Per the maintainer's 2026-10-27 decision, the tunable quality weight w
  defaults to zero, is clamped to [0,1], and leaves activity/density sharing the full score 2:1:
  `(1-w) * (2*activity + density) / 3 + w*quality`. Both strength surfaces can reach 100; private ratings
  remain separate. This weighting correction changes no migration/init.sql. Real SQL cron/fallback/upsert/growth and
  community-isolation tests: `tests/integration/sprint-134-pr-l2-health.integration.test.ts` — **CI-only on
  Windows; Integration Tests is the arbiter, not local mocked SQL**. Deployed via CI/CD 40579675258
  after #320 merged `47c9a323` at 2026-10-27 20:37:13Z. Health passed. The nightly human validation
  passed on 2026-11-01 from the DB, because the reputation log rotates before the 02:00 run can be read:
  the run covered all 23 communities that existed then, and snapshots exist for every night since 10-28.
  **First-working-cron follow-up (maintainer, 2026-10-27):** isolate health/trust and milestone failures
  per community so later communities are still attempted. In the same migration, widen snapshot density
  to NUMERIC(20,4), both snapshot growth fields and cached trend percentage to NUMERIC(20,2).
  Real-SQL cases require density 12 (zero cached members), 1100% match growth, 2300% participant
  growth and cached 1100% trend while every other fixture community still receives its snapshot.
- **Owner:** Codex author/executor, Claude cross-agent reviewer (Sprint 134 PR L2; maintainer reconfirmed inclusion). **Deadline: 2026-11-03**
  (≤ 2-week SLA).

---

## BUG-071 · [2026-10-22] · fixed (Sprint 134 PR K) · **MEDIUM** (proposed)

**The requester-offer routes 403 every requester who is not a community admin somewhere.**
`services/request-service/src/index.ts` mounts `requesterOffersRouter` (`GET /requests/:id/offers`,
`PUT /requests/offers/:id/accept`, `PUT /requests/offers/:id/decline`) at `:162`, **after** the `/requests` admin-actions
mount at `:150-157`. That mount runs `...adminAuth` (`verifyToken` + `requireAdmin`) as mount-level middleware for every
`/requests` path that reaches it. Nothing earlier answers those three paths: `routes/requests.ts` has no `/:id/offers` or
`/offers/:id/*` route and no `router.use`, and `dibsRouter`'s paths are `/dibs/*`. So `requireAdmin` returns
`403 "Admin access required"` before `requesterOffersRouter` is reached. The frontend calls all three
(`apps/frontend/src/lib/api/providerApi.ts:24,29,34`). Present since 2026-03-26: `b26e7b5d` added `requesterOffersRouter`
after the admin mount that `bd63e084` added on 2026-03-23. Found 2026-10-22 by the Sprint 134 PR K inventory.

- **Impact:** product, not security. An ordinary requester cannot view, accept or decline provider offers. The gate
  over-denies; it exposes nothing.
- **Fix:** mount `requesterOffersRouter` before the admin-actions mount, as `dibsRouter` already is (its comment documents
  the same trap). Planned in Sprint 134 PR K, Task K2.
- **Fixed (Sprint 134 PR K, 2026-10-22).** The admin chain now runs only on the routes `adminActionsRouter` defines
  (`adminChainPaths`, read from the router, fails closed on a layer it cannot cover), so no other `/requests` route falls
  through `requireAdmin`; the mount order is unchanged. Reproduced first against the real app
  (`services/request-service/tests/regression/sprint-134-pr-k-live-role.test.ts`: all three routes 403 → 200/404); real SQL in the
  PR K integration test.

---

## BUG-072 · [2026-10-22] · fixed (Sprint 134 PR K) · **MEDIUM** (proposed)

**An admin of one community could rewrite another community's split assignments, and execute its approved split.**
`PUT /communities/:communityId/splits/:splitId/assignments` and `POST .../execute`
(`services/community-service/src/routes/splits.ts`) checked that the caller administers `:communityId`, then acted on
`:splitId` without checking that the split belongs to that community. `start-vote` and `vote` already check
`proposal.community_id !== communityId`. `executeSplit` only requires the caller to be an active **member** of the split's
own community (`services/fissionService.ts`). So an admin of A who is merely a member of B could execute B's approved
split through `/communities/A/...`, and any admin of A could rewrite B's assignments. Pre-existing; found 2026-10-22 by the
Sprint 134 PR K `/code-review` (the gate lines changed in PR K, the missing ownership check did not).

- **Fixed (Sprint 134 PR K, 2026-10-22).** Both handlers load the proposal after the gate and answer 404 when it is not
  the path community's, as `start-vote` does. RED first in `services/community-service/tests/regression/sprint-134-pr-k-live-role.test.ts`
  (assignments wrote with 200 and execute reached the executor); real SQL in
  `tests/integration/sprint-134-pr-k-live-admin-role.integration.test.ts` (an approved C2 split through C's path → 404, unchanged).

---

## BUG-073 · [2026-10-22] · fixed and deployed (Sprint 141 #337, v11.114.0, 2026-11-12; ADR-105) · **HIGH** (proposed)

**Platform-wide admin surfaces admit anyone who creates a community.** `requireAdmin` (request-service `/admin/schemas`:
the request UI schemas every community uses), the six trust-question writes (community-service
`/communities/trust-questions`, a global table with no community column) and `POST /reputation/provider-trust/recalculate`
(a whole-platform backfill) admit "an admin of any community". Any authenticated user can create a community, and
`POST /communities` inserts the creator as `role = 'admin'` (`services/community-service/src/routes/communities.ts:595-597`).
So in practice every user can edit global configuration. `auth.users` has no platform-role column, so there is no other
"platform admin" to check. Pre-existing: the JWT-claim gates had the same hole, because the create response carries a
refreshed token. PR K made these gates live and kept their scope; found 2026-10-22 by its `/code-review`.

- **Maintainer decision (2026-10-26):** there are two roles, **community admin** and **platform admin**. The fix is a new
  feature that adds the platform role, tabled for a future sprint (`docs/IDEAS.md` 2026-10-26 *architecture*). Its spec
  chooses how a platform admin is designated (an `auth.users` role, an allowlist in config, or a designated platform
  community) and whether `/admin/schemas` and trust questions become per-community.
- **Not fixed in PR K:** it needs a schema and policy decision, not a gate change. ADR-102 records the scope as
  inherited, not as intended.
- **Owner:** Claude implements the feature in the sprint that schedules it. **Deadline:** the 2026-10-29 one-week HIGH
  deadline is replaced by the maintainer's deferral; the gap stays open until the feature ships. No target sprint or
  review date is set yet.

**Fix (Sprint 141, ADR-105; shipped in #337 `898f23ba`, v11.114.0):**
- A platform admin is now an explicit, operator-granted row in `auth.platform_admins`, read live by
  `isLivePlatformAdmin` in request-, community- and reputation-service.
- The nine `/admin/schemas` routes, the six trust-question writes and the provider-trust backfill admit only that
  role. A community admin, including a creator, gets `403 PLATFORM_ADMIN_REQUIRED` and nothing is written.
- The admin-actions prefilter is renamed `requireAnyCommunityAdmin`, with unchanged behavior.
- `GET /users/me/platform-role` drives the UI hint.
- Tests:
  - the five `sprint-141-*` service suites (request, community, reputation, auth, simulation);
  - the frontend `sprint-141-platform-admin-ui` suite;
  - root `tests/integration/sprint-134-pr-k-live-admin-role.integration.test.ts`, with both role directions on 31
    routes against the real schema (CI-only on Windows).
- **Rollout is fail-closed:** zero grants after deploy. The demo grant is a separate, authorized data operation. Status
  becomes *fixed (deployed)* only after a verified deploy.
- **Deployed and verified 2026-11-12.** Master CI/CD run 43318586338 (attempt 2) passed 14/14 jobs, Deploy to Demo
  included. Live probe: a community admin with no grant (admin in 2 communities) gets `403 PLATFORM_ADMIN_REQUIRED` on
  `GET /api/admin/schemas`, and `GET /api/users/me/platform-role` returns `platformAdmin: false`. The demo grant and the
  granted-account 200 check wait for the maintainer's authorization.

---

## BUG-074 · [2026-10-28] · fixed (Sprint 134 BUG-074 PR, v11.105.0)

`DELETE /matches/:id` (request-service `services/request-service/src/routes/matches.ts:693-772`, pre-fix, at `d8da50f0`) has no match-status guard: a
participant can cancel a **completed** or **rejected** match. The transaction sets the match to `cancelled` and unconditionally
sets the request back to `open` (`matches.ts:740`, pre-fix), so a completed exchange can be undone after karma was awarded and a request
can accumulate several completed matches. Found during Sprint 134 PR B planning. Fix in a separate PR, not PR B (PR B only
tolerates several completed matches per request).

**Fix:** both routes now change a match only while it is `matched`, with the guard in the write
(`UPDATE ... WHERE id = $1 AND status = 'matched'`) rather than in a prior read. `DELETE /matches/:id` answers 409
`MATCH_NOT_CANCELLABLE` for any other status, takes the match row lock before the request row (the same order as complete),
and updates the request and offer only while they are still in the state this exchange put them in (request `matched`
with no other `matched` match: `completed` if another completed match remains, else `open`; offer `matched`).
`PUT /matches/:id/complete` records a mark only on a `matched` match, answers 409 `MATCH_NOT_COMPLETABLE` otherwise, and
keeps the idempotent 200 for an already-completed match on both the fast path and the race path. Tests: a mocked-SQL
contract (`services/request-service/tests/regression/sprint-134-bug-074-match-status-guards.test.ts`) and a real-SQL
status matrix with race proofs (`tests/integration/sprint-134-bug-074-match-status-guards.integration.test.ts`, CI-only
on Windows). Demo counts (read-only, 2026-10-29): 119 requests hold more than one completed match, 52 `open` and 2
`matched` requests hold a completed match, and 0 cancelled matches carry `completed_at`. Limit: no surviving
completed-then-cancelled fingerprint was found, and the cause of the non-zero rows is unconfirmed (no status history
exists). Those rows are tracked under BUG-075; no data was repaired here.

---

## BUG-075 · [2026-10-29] · fixed and deployed (Sprint 135 #327, v11.108.0, 2026-11-03)

Request-status writers outside the cancel route have no status guard, so completed asks get reopened or re-matched.
Evidence: read-only counts on the demo database, 2026-10-29 (maintainer-authorized, one read-only transaction, rolled
back): **119** requests hold more than one completed match; **52** `open` and **2** `matched` requests hold a completed
match; **0** cancelled matches carry `completed_at`. **No surviving completed-then-cancelled fingerprint found; cause
unconfirmed.** There is no status history, so the zero cannot exclude a completed → cancelled → completed sequence
(BUG-074's complete route accepts a cancelled match and its re-completion overwrites the fingerprint) or a
rejected → cancelled one. Candidate writers, from reading the code (which one produced the demo rows is unconfirmed):

- BUG-074's own routes: `DELETE /matches/:id` (any status, unconditional reopen) and `PUT /matches/:id/complete`
  (accepts a proposed, rejected or cancelled match), fixed in the BUG-074 PR.

- The reject reopen, `UPDATE requests.help_requests SET status = 'open' WHERE id = $1 AND status != 'matched'`
  (`services/request-service/src/routes/matches.ts:514`), reopens a `completed`, `cancelled` or `dibs_pending` request.
- Accept sets the request to `matched` with no request-status check (`matches.ts:361-366`).
- `POST /requests/:id/propose-match` (`services/request-service/src/routes/adminActions.ts`, about lines 95-150) has no
  request-status check, so a proposal can land on a completed ask.
- Dibs accept (`services/request-service/src/routes/dibs.ts:323-338`) inserts a `matched` match and never rejects the
  sibling `proposed` matches, so a stale proposal can outlive the exchange.
- Dibs decline and expire reopen the request unconditionally (`dibs.ts:420`, `dibs.ts:481`).

Found during BUG-074 planning. The BUG-074 PR fixes only the first bullet; the other writers, and any repair of the demo
rows, stay open here.

**Fix (Sprint 135, v11.108.0):** `services/request-service/src/db/requestStatus.ts` is now the only module that writes a
request's status (`reconcileRequestStatus`, `markRequestCancelled`; `lockRequest` gives preconditions the derived
status), plus cleanup-service's `expireDibs.ts`, whose dibs write is now guarded on `pending`. The ten writers (plus the test-only `/expire`) guard
their rows and derive the status instead of overwriting it: `PUT /matches/:id/accept`, `/reject`, `/complete`,
`POST /requests/:id/propose-match`, `POST /requests/:id/dibs`, `PUT /requests/dibs/:id/accept` and `/decline`, `PUT /requests/offers/:id/accept` (now one transaction), `PUT /requests/:id` (a body status
is refused) and `DELETE /requests/:id` (refuses completed or cancelled asks and asks with an exchange in progress;
BUG-074's `DELETE /matches/:id` derives through the same helper). New codes: 409 `REQUEST_NOT_OPEN`,
`REQUEST_NOT_CANCELLABLE`, `REQUEST_HAS_ACTIVE_EXCHANGE`; 400 `STATUS_NOT_EDITABLE`. `request_completed`, whose only
publisher was the status edit, is no longer published. A gate test fails on a request-status write outside the reviewed
list. The 2026-10-29 demo rows are **not repaired** (maintainer decision 4); a post-deploy recount of the 119 / 52 / 2
figures is the check. Tests: `services/request-service/tests/regression/sprint-135-request-status-{helper,gate,writers}.test.ts`,
`services/cleanup-service/tests/regression/sprint-135-expire-dibs-guard.test.ts` and the real-SQL root
`tests/integration/sprint-135-request-status-guards.integration.test.ts` (CI-only on Windows). No migration.

**Post-deploy recount (2026-11-03 ~19:46Z, maintainer-authorized, read-only transaction, rolled back):** 0 new
inconsistent rows after the deploy (`DEPLOYMENT SUCCESSFUL` 05:19:42Z). In the ~14.5 h since, the simulation created
455 requests, 2,271 matches, 419 completions and 25 dibs. Requests, and matches, created after the deploy:
- 0 with more than one completed match;
- 0 non-completed requests holding a completed match;
- 0 cancelled matches with `completed_at`.

No completion after the deploy, whatever the match's age, landed on a request that already held a completed match. The
all-time counts grew before the deploy, from 119 to **136** and from 52 open + 2 matched to **58 open** + 0 matched. A
by-day breakdown shows every second completion falls between 2026-10-19 and 2026-11-03 05:19Z, and every open-with-
completed row last completed by 2026-11-02. These old rows stay unrepaired (decision 4).

---

## BUG-076 · [2026-10-29] · fixed and deployed (Sprint 139 #332, v11.112.0, 2026-11-10)

The pre-push hook's TDD step reports "✓ TDD tests passed" without running a single TDD test. Two defects together:

- `.husky/pre-push:88` runs `if npm run test:tdd 2>&1 | tail -20; then`. The hook sets `set -e` but not
  `pipefail`, so the `if` tests `tail`'s exit status, which is always 0. The "passed" branch is taken whatever
  `test:tdd` returns.
- The root `test:tdd` script is `turbo run test:tdd`, but `turbo.json` defines no `test:tdd` task (its tasks are `build`,
  `dev`, `test`, `@karmyq/tests#test`, `lint`, `clean`). Turbo fails with "Could not find task `test:tdd` in project" and
  `npm run test:tdd` exits 1 (reproduced 2026-10-29).

Seen on the push of `9af57d4b` (2026-10-29). The TDD tier is report-only (CLAUDE.md, ADR-029), so nothing was blocked,
but the hook prints a green message for a step that cannot run. Noticed in that push's output; the maintainer-relayed
review of the BUG-074 plan traced the `tail` exit status.

**Fix (Sprint 139, commit `2464bcad`; shipped in #332 `8aabc50c`, v11.112.0):**
`turbo.json` defines `test:tdd` (`cache: false`, `outputs: []`, `dependsOn: ["build"]`); the root script is
`turbo run test:tdd --continue=always`; `scripts/git-hooks/pre-push` writes npm's output to a unique retained `mktemp`
log under `${TMPDIR:-/tmp}`, keeps npm's status, then prints the last 20 lines, the log path and that status. Success
needs status 0; a failed, missing or unbuildable tier is a warning, never a block. Tests:
`tests/regression/sprint-139-prepush-tdd-report.test.ts` (real installer, real hook, real push into a temp bare repo),
`tests/regression/sprint-139-tdd-boundaries.test.ts` (real Turbo graph and a clean-output temp monorepo). A real root
`npm run test:tdd` now runs 23 tasks and exits 1 on pre-existing WIP reds (reported, not fixed).
**Sprint 140 PR A (2026-11-10):** the baseline was 31 failing suites / 148 failed tests. Eleven clear unit/UI suites were
repaired to their current contracts and promoted with exact `git mv`: eight frontend suites, request
`sprint-125-provider-reach-gate`, and root `sprint-36-commitment-depth` and `preferredProviderNotification`. The other
**twenty stay red and visible** for a separately planned PR B, because they need a CI-tier design or a rewrite/retire
decision. They are: request (8) `sprint-101-actionability-state`, `sprint-107-offered-awaiting-truth`,
`sprint-89-community-pulse`, `sprint-100-pulse-truth`, `sprint-85-unified-feed`, `sprint-97-community-pulse`,
`sprint-108-admin-proposed-decision`, `admin-schemas-api`; community (2) `sprint-100-split-reexecute`,
`sprint-67-governance`; social-graph (4) `sprint-66-trust-graph-visualization`, `sprint-67-ego-network`,
`sprint-68-halflife`, `sprint-100-connection-reconcile`; root (6) `sprint-42-dibs`, `rateCards`,
`sprint-43-feed-ranking`, `preSelectProvider`, `trust-evolution-flow`, `sprint-117-demo-reset.integration.test`
(which stays at its exact path, where CI runs it last). The WIP tier is **not** green.

---

## BUG-077 · [2026-10-29] · fixed and deployed (Sprint 134 #325, v11.106.0, 2026-10-30) · **HIGH** (proposed)

**Every `match_completed` job in reputation-service fails on the badge insert, after karma is awarded.**
`checkAndAwardBadges` inserts `INSERT INTO reputation.badges (user_id, badge_type) ... ON CONFLICT (user_id, badge_type)
DO NOTHING` (`services/reputation-service/src/services/badgeService.ts:86`), but `reputation.badges.name` is
`character varying(255) NOT NULL` (`infrastructure/postgres/init.sql`, `CREATE TABLE reputation.badges`). Migration 024
(`024-prestige-badges.sql:12`) used `CREATE TABLE IF NOT EXISTS`. An older `badges` table with `name NOT NULL` already
existed, so 024 only added `badge_type`, `community_id` and `earned_at`. The insert has therefore never succeeded.
Because no badge row can exist, every helper qualifies for `first_helper` on every completion, so every job tries it.

Evidence (demo, 2026-10-29, read-only `docker logs karmyq-reputation-service`, maintainer-authorized during the PR L2
check): in the retained window, `Processing match_completed event` 497, `Karma awarded for match` 497,
`Failed to award karma for match` 498, `violates not-null constraint` 498 (`23502`, column `name`, badge
`first_helper`), `Badge awarded` 0.

Effects:
- The throw happens inside the handler's main `try` (`services/reputation-service/src/events/subscriber.ts:74`).
  The trust-evolution block after it never runs (Sprint 30 signals), and the outer catch logs a misleading
  "Failed to award karma" and rethrows, so Bull retries every completion job. Karma itself is idempotent (ADR-096).
- Prestige badges (ADR-016, Sprint 14, 2026-03-04) have never been awarded.
- The stack traces fill the container's `json-file` log (3 × 10 MB) within about two hours. That rotated away the
  2026-10-29 02:00 nightly logs, so PR L2's human validation could not be done.
- CI's real SQL runs init.sql with the same `NOT NULL`, but no test asserts a completion job's outcome. The mocked
  unit tests (`tests/unit/reputation/prestige-badges.test.ts`) never meet the constraint.

Fix direction (not decided): a migration that drops `NOT NULL` from `name` (or the insert supplies a display name);
isolate badge failures like the trust-evolution block so they cannot fail the job; a real-SQL test that completes a
match and asserts a badge row and a successful job. Found during the PR L2 log check; not fixed in the BUG-074 PR.

**Planned (maintainer decisions, 2026-10-29):** the insert supplies a name from a typed `BADGE_NAMES` map (no
migration); badges and the provider completion-rate update each get their own try/catch; going forward only, no
backfill; BUG-079 (trust evolution NaN) fixed in the same PR. Verified at planning: the table is the initial commit's
(`1dea32d1`, 2025-11-03), `init.sql:2093-2102`; the unique key exists (`init.sql:3640-3641`). Two corrections to the
evidence above: each "Processing" line is one attempt, retries included; and every reputation query also logs its SQL
(`services/reputation-service/src/database/db.ts:40`), so the log-rotation cause is **UNVERIFIED** until a post-deploy
log read. Spec: `docs/superpowers/specs/2026-10-29-sprint-134-pr-bug-077-badge-insert-design.md`.

**Fix:** the insert supplies `name` from `BADGE_NAMES` (`Record<BadgeType, string>`, so a new type without a name fails
`tsc`) and reports only rows it inserted (`rowCount === 0` is skipped). In the `match_completed` handler the provider
completion-rate update and the badge check each catch and log their own failure (`[provider-trust]`, `[badges]`, with
the match id), so only a karma projection failure fails the job. No migration, no backfill. Commits `dc6005ac` (insert)
and `528351f1` (isolation). Tests: `services/reputation-service/tests/regression/sprint-134-bug-077-badge-insert.test.ts`
and `sprint-134-bug-077-handler-isolation.test.ts` (5 of their 6 cases red before the fix; the sixth, the
karma-failure preservation case, passes before and after), and the real-SQL file `tests/integration/sprint-134-bug-077-completion-side-effects.integration.test.ts`
(the job completes on its first attempt; an injected badge failure still completes it; all five types written once;
CI-only on Windows). The log-rotation cause stays **UNVERIFIED** until the post-deploy log read.

---

## BUG-078 · [2026-10-29] · fixed and deployed (Sprint 135 #327, v11.108.0, 2026-11-03)

**Match-route writers beside BUG-074's guards still have no status guard** (siblings of BUG-075; found by `/code-review`
on the BUG-074 PR and not fixed there, under the maintainer's BUG-075 scoping). Lines are at the BUG-074 branch head;
that PR's `ALREADY_COMPLETED` hoist shifted `matches.ts` about 8 lines from BUG-075's `d8da50f0` citations.

1. **Withdrawn offers revived (medium).** Reject frees the offer with
   `UPDATE requests.help_offers SET status = 'active' WHERE id = $1` (`services/request-service/src/routes/matches.ts:506`),
   and accept frees the sibling matches' offers the same way (`matches.ts:379-387`). A helper's withdrawn offer
   becomes `active` again when the requester rejects its proposed match or accepts a sibling. Cancel now frees only a
   `matched` offer.
2. **Complete's finalize overwrites the request (medium).** `UPDATE requests.help_requests SET status = 'completed'
   WHERE id = $1` (`matches.ts:651`; its text is pinned by directed-surface allowlist hash `b8396be5…`) runs
   unconditionally. A request the requester cancelled flips to `completed` when a matched exchange on it completes,
   and a request with a second helper still `matched` closes as `completed`. Cancel's reopen now applies the opposite
   rule.
3. **A repeat mark re-stamps its own done_at (low).** `SET ${doneAtColumn} = CURRENT_TIMESTAMP WHERE id = $1 AND
   status = 'matched'` (`matches.ts:628-629`) has no `IS NULL` on the column, so a double click moves
   `requester_done_at` / `responder_done_at` forward. Cosmetic today: `completed_at`, which replay reads, is untouched.

Fix direction (not decided): one request-status reconcile used by every match-state writer (with BUG-075); offer
writes guarded on the status the exchange left them in; an idempotent done mark.

**Fix (Sprint 135, v11.108.0), one line per item:**
1. Withdrawn offers revived: reject and `closeProposals` free an offer only `WHERE status = 'matched'`, so a withdrawn
   offer stays withdrawn.
2. Complete's finalize overwrote the request: it now calls `reconcileRequestStatus`, so a cancelled request stays
   cancelled and one with another matched exchange stays matched.
3. A repeat mark re-stamped its `done_at`: the stamp is `COALESCE(done_at, CURRENT_TIMESTAMP)`, so the first time is kept.

---

## BUG-079 · [2026-10-29] · fixed and deployed (Sprint 134 #325, v11.106.0, 2026-10-30)

**Trust evolution never writes a nudge: it adds the delta to a NUMERIC value that pg returns as a string.**
`evaluateUserEvolution` computes `round2(clamp(currentValue + delta, min, max))`
(`services/reputation-service/src/services/trustEvolutionService.ts:130-132`). `currentValue` comes from
`NUMERIC(3,2)` columns (`communities.community_configs.trust_depth_weight`, `reputation.user_trust_configs.*`), and
the installed `pg` 8.23 / `pg-types` 2.2.0 registers no parser for NUMERIC (OID 1700), so it is the string `"0.60"`.
`"0.60" + 0.01` is `"0.600.01"`; `clamp` turns it into `NaN`; the upsert is rejected (CHECK `chk_utc_depth` or
`chk_utc_prior`; exact PostgreSQL error UNVERIFIED). The subscriber's inner catch logs it
(`services/reputation-service/src/events/subscriber.ts:122-125`), and `POST /reputation/feedback`'s inline evolution
meets the same function. Verified locally: `node -e` on the expression, and `pg-types` returning `typeof "string"` for
OID 1700.

Reach: only members who switched evolution on. Without a `reputation.user_trust_configs` row a member is not eligible
(`trustEvolutionService.ts:105`), as `docs/concepts/trust-model-evolution.md` describes. BUG-077 hid it on the
completion path, because the badge failure skipped the block. The unit tests mock numbers
(`tests/unit/reputation/trustEvolutionService.test.ts:30`), which is why they pass.

Fix (maintainer, 2026-10-29): `Number()` at the use site in `evaluateUserEvolution`, so `GET /reputation/trust-config`
keeps its wire format; tdd mocks return pg's strings; the BUG-077 real-SQL test asserts the exact log row
(`depth_weight` 0.60 → 0.61).

**Fixed:** `const currentValue = Number(effectiveParams[parameter])` (commit `ac0f1dd6`), which also covers
`POST /reputation/feedback`'s inline evolution. Tests: `services/reputation-service/tests/regression/sprint-134-bug-079-evolution-numeric.test.ts`
(red 3 of 3 before: `NaN` nudges and an upsert at the bound) and the BUG-077 real-SQL file's evolution log rows. The
other NUMERIC arithmetic was checked: community evolution parses its values (`communityEvolutionDb.ts:44`, `:145`), and
`computeTrustScore` only multiplies the weights (`trustScoreStrategy.ts:98`, `:103`), so neither concatenates.

---

## BUG-080 · [2026-10-29] · fixed and deployed (Sprint 139 #332, v11.112.0, 2026-11-10)

**Provider completion rate counts a match status the platform never writes, so it reads 100% for any provider with a
completed exchange.** `updateProviderCompletionRate` and `backfillAllProviderTrustScores` count
`COUNT(*) FILTER (WHERE status IN ('accepted', 'completed'))` as the denominator
(`services/reputation-service/src/services/providerTrustService.ts:77`, `:125`). Accepting a match writes `'matched'`
(`services/request-service/src/routes/matches.ts:360`); no live writer sets a match to `'accepted'`. The denominator
therefore equals the completed count, the rate is 100.00 whenever a provider has completed anything (else 0), and a
matched exchange that is later cancelled never lowers it. It feeds 30% of the provider trust score
(`providerTrustService.ts:45`). No job or request fails. Whether the curated demo writes `'accepted'` match rows
(`services/simulation-service/src/fixtures/curatedDemo/manifest.ts:266`) is UNVERIFIED.

Fix direction (not decided): define the rate (completed over matched + completed + cancelled-after-match?) and use
the statuses the routes write. Found while planning BUG-077; not fixed there.

**Fix (Sprint 139, commit `ef31e57a`; shipped in #332 `8aabc50c`, v11.112.0):** the maintainer chose completed / (completed +
cancelled), ongoing excluded (2026-11-09; ADR-042 amended). One internal `readProviderCompletionRate` serves the
`match_completed` refresh, the fail-fast manual backfill and a new provider phase of the existing 03:30 job
(`refreshAllProviderTrustScores`, per-profile isolation; `runDailyTrustScoreRefresh` keeps the two phases
independent). A cancellation is reflected by the next successful nightly run. **No demo backfill was run**; the first
successful 03:30 run after deploy refreshes historical rates. Tests:
`services/reputation-service/tests/regression/sprint-139-provider-completion.test.ts`,
`.../sprint-139-provider-nightly-refresh.test.ts`; root `tests/integration/sprint-139-trust-correctness.integration.test.ts`
(CI-only: no PostgreSQL on the Windows box).

---

## BUG-081 · [2026-10-29] · fixed and deployed (Sprint 139 #332, v11.112.0, 2026-11-10) · **LOW** (proposed, latent)

**Two trust-config readers return NUMERIC columns as strings while their types say `number`.**
`getCommunityTrustConfig` passes `trust_depth_weight` and `trust_breadth_weight` through raw
(`services/reputation-service/src/database/trustConfigDb.ts:50-51`). In the same function, `trust_feedback_threshold`
and `trust_carry_factor` are `parseFloat`ed (`:52-54`, `:58-60`). `getUserTrustConfig` returns `depth_weight`, `breadth_weight`
and `cross_community_prior` raw (`trustEvolutionDb.ts:25-37`), but `UserTrustConfig` types them as numbers (`:4-11`).
`pg` returns NUMERIC as a string. So `getUserEffectiveParams` returns `"0.60"`, which is then cached in Redis
(`effectiveParamsCache.ts:63-65`) and returned by two routes: `GET /reputation/trust-config` and
`GET /reputation/users/:userId/effective-params` (`routes/reputation.ts:594-604`).

No failure today:
- BUG-079 was the one site that added to these values. It now coerces at the use site.
- `computeTrustScore` only multiplies them (`trustScoreStrategy.ts:98`, `:103`).
- Both readers of the routes multiply by 100, which gives the same result for `"0.60"` and `0.6`:
  - the profile page (`apps/frontend/src/pages/profile.tsx:85-87`);
  - request-service's feed, which fetches `effective-params` (`services/request-service/src/routes/requests.ts:330-338`)
    and rounds `cross_community_prior * 100` (`:650`, `:726`).

The next `+` on any of them repeats BUG-079.

Fix direction (not decided): parse at the helper boundary, as the sibling fields in the same function already are.
That changes both routes' JSON from `"0.60"` to `0.6`. Redis entries cached before the deploy keep strings for up to
their 4 h TTL. The BUG-077 spec kept the wire format (maintainer decision 4) and put this out of scope. Both readers
multiply, so that change may cost less than the spec assumed. Raised by the BUG-077 PR's `/simplify` altitude pass and
`/code-review`; not fixed there.

**Fix (Sprint 139, commit `ef31e57a`; shipped in #332 `8aabc50c`, v11.112.0):** `getCommunityTrustConfig` (depth/breadth: NULL →
default, a community `0` stays `0`), `getUserTrustConfig` (overrides → number or NULL = inherit; prior → number) and
`getCommunityEvolutionConfig` (prior → number) convert with null checks; `getCachedEffectiveParams` normalizes every hit
(finite numbers, or strings matching exactly `^-?\d+(\.\d+)?$`; anything else is a miss, read from the DB and replaced),
so a legacy string entry needs no flush. No global NUMERIC type parser. BUG-079's use-site conversion stays. Tests:
`services/reputation-service/tests/regression/sprint-139-trust-numeric.test.ts`; root
`tests/integration/sprint-139-trust-correctness.integration.test.ts` (CI-only).

---

## BUG-082 · [2026-11-01] · fixed and deployed (Sprint 139 #332, v11.112.0, 2026-11-10)

**The per-query SQL log floods service logs.** `console.log('Executed query', { text, duration, rows })` runs on every
query at `services/reputation-service/src/database/db.ts:40`. The same line is in the `db.ts` of auth-service,
community-service, notification-service and request-service; cleanup-service has it at `logger.debug`.

On the demo, the reputation container's `json-file` log (3 × 10 MB) held only 03:30:10Z–05:15:28Z on 2026-11-01. The
03:30Z trust-score refresh covers 3,876 pairs with at least 6 logged queries each (`karmaService.ts:22` onward), and it
pushes the 02:00Z nightly run out of the log. So the nightly can't be checked from the log after 03:30Z; PR L2's
validation had to fall back to a DB read. The line logs SQL text, not parameters, so the cost is volume, not a leak.
Maintainer approved logging it 2026-11-01. Not scheduled.

**Fix (Sprint 139, commit `cf038909`; shipped in #332 `8aabc50c`, v11.112.0):** the five wrappers (auth, community, request, reputation,
notification `src/database/db.ts`) log success through the shared `createLogger('<service>')` at **debug** — silent at
the default `info`, one structured `Executed query` record with `{ text, duration, rows }` (never params) under
`LOG_LEVEL=debug`. A repo-wide search found no other equivalent; cleanup already did this. ADR-015 amended. Tests: each
service's `tests/regression/sprint-139-query-logging.test.ts` (real logger, faked pg).

---

## BUG-083 · [2026-11-01] · fixed (Sprint 136, v11.109.0)

**Completed-request retention runs from the last edit, not from completion.** `memoryRetentionJob.ts:108` forgets a
completed request when `h.updated_at < NOW() - window`. Completion has never stamped `help_requests.updated_at`: at
`20d930ce` the match finalize was `SET status = 'completed' WHERE id = $1` (`matches.ts:651`). So a request created more
than a window ago is forgotten on the run right after it completes. Provider-offer accept used to stamp
`updated_at = NOW()` on the request (`offersDb.ts:61` at `20d930ce`); Sprint 135 removed that stamp too.

Not fixed in Sprint 135: `reconcileRequestStatus` is status-only by spec decision (critical note 4), and retention
belongs to cleanup-service. Fix direction (not decided): retention reads the newest `matches.completed_at`, or completion
stamps a request-level time. Found by the Sprint 135 final review.

**Fix (Sprint 136, v11.109.0, `65c6faa4`):** the completed branch of `forgetExchangeContent` ages from
`COALESCE((SELECT MAX(m.completed_at) FROM requests.matches m WHERE m.request_id = h.id AND m.status = 'completed'),
h.updated_at)`. cleanup-service only, no migration, and no repair: content already forgotten cannot be restored.
Tests: `services/cleanup-service/tests/regression/sprint-136-retention-clock.test.ts` (shape) and the BUG-083 cases of
`tests/integration/sprint-136-request-followups.integration.test.ts` (real SQL: an old ask that completed yesterday is kept;
MAX, not MIN; the `updated_at` fallback).

---

## BUG-084 · [2026-11-01] · fixed (Sprint 136, v11.109.0)

**A `POST /matches` proposal can land on an ask that just closed and hold the helper's offer.** The route reads the
request's reachability before any transaction (`services/request-service/src/routes/matches.ts:158`), then inserts the
proposal (`:234`) and marks the help_offer `matched` without taking the request lock. A cancel, dibs accept or match
accept that commits in between has already run `closeProposals`, so the new proposal stays `proposed` and its offer stays
`matched` until the helper rejects it.

Not fixed in Sprint 135: the spec put `POST /matches` out of scope. Fix direction (not decided): take `lockRequest`
inside a transaction around the insert and refuse unless the derived status is `open`. Found by the Sprint 135 final
review.

**Fix (Sprint 136, v11.109.0, `92a9de66`):** after its unchanged fast path, `POST /matches` writes in one transaction:
`lockRequestForCommitment` (not open → 409 `REQUEST_NOT_OPEN`), the duplicate check again under the lock (409
`ALREADY_OFFERED`), the guarded offer hold `... WHERE id = $1 AND offerer_id = $2 AND status = 'active'` (miss → 400
`OFFER_NOT_ACTIVE`, before anything is written), then the insert. `match_created` publishes after the commit. Tests:
`services/request-service/tests/regression/sprint-136-request-followups.test.ts` (mocked SQL order) and the BUG-084
races in `tests/integration/sprint-136-request-followups.integration.test.ts` (a POST that waited on a cancel answers
409; two POSTs sharing one offer: exactly one wins).

---

## BUG-085 · [2026-11-01] · fixed (Sprint 136, v11.109.0)

**The derived `open` ignores `help_requests.expired`.** `expirationJob.ts:20-21` sets `expired = TRUE` and leaves the
status `open`. `POST /matches` refuses an expired ask (`matches.ts:168`, `reachability.expired`). Admin propose-match
(`adminActions.ts:138`), match accept on an older proposal (`matches.ts:351`) and provider-offer accept go through
`lockRequest`, which never reads `expired` (`services/request-service/src/db/requestStatus.ts`), so they still proceed.

This predates Sprint 135; before it, those paths had no status check at all. Not fixed there because deriving or
refusing on `expired` changes the status rule, which is a maintainer decision. Fix direction (not decided): derive or
refuse on `expired` in `lockRequest`. Found by the Sprint 135 final review.

**Fix (Sprint 136, v11.109.0, `92a9de66`; maintainer decision 2026-11-03: refuse, as `POST /matches` already did):**
`lockRequestForCommitment` (`src/db/requestStatus.ts`) reads an open ask as `'expired'` when `expired IS TRUE` or
`expires_at <= clock_timestamp()`. Admin propose-match, match accept, dibs create, provider-offer accept and `POST
/matches` refuse it with `REQUEST_NOT_OPEN`: 409 at the lock, except `POST /matches`'s unchanged 400 fast path for an
ask the sweep has flagged. Cancel, reject and dibs accept still read `lockRequest`, so an expired ask can be closed.
The status vocabulary does not change. Tests: the two Sprint 136 request-followups files named under BUG-084.

---

## BUG-086 · [2026-11-01] · fixed (Sprint 136, v11.109.0)

**Clients still declare a status field that `PUT /requests/:id` now refuses.** `updateRequest` at
`apps/frontend/src/lib/api.ts:583` and `apps/mobile/services/api.ts:95` still has `status?: string`. Sprint 135 refuses a
body `status` with 400 `STATUS_NOT_EDITABLE` (`services/request-service/src/routes/requests.ts:2003`). Neither client
calls `updateRequest` today (spec, Callers), so nothing breaks.

Not changed in Sprint 135: editing `apps/frontend/src/lib/api.ts` has re-raised a CodeQL `js/request-forgery` alert that
blocked a deploy before, so it belongs in a frontend PR. Fix direction (not decided): drop `status` from both
signatures. Found by the Sprint 135 final review.

**Fix (Sprint 136, v11.109.0, `419a5bb0`):** both `updateRequest` signatures drop `status`. Each `status?: string;` line
became one comment line, so `api.ts`'s later line numbers do not move. Compile-time fixtures under `@ts-expect-error`:
`apps/mobile/tests/types/update-request.typecheck.ts` (CI `Lint & Type Check`, `ci.yml:75`) and
`apps/frontend/src/lib/update-request.typecheck.ts` (`next build` type-checks it, proven by injection; CI `Test Frontend`,
`test.yml:106`). Both checks are required on `master`.

---

## BUG-087 · [2026-11-02] · fixed (Sprint 136, v11.109.0)

**The Sprint 126 dry-run integration test fails when reputation's 03:30 trust-score refresh overlaps its fingerprint
window.** reputation-service
schedules `refreshAllTrustScores` at `'30 3 * * *'` (`services/reputation-service/src/cron/trustScoreRefresh.ts:59`). It upserts a
trust score for every active membership, and the CI test stack (`tests/docker-compose.test.yml`) runs that cron live.
`tests/integration/sprint-126-standing-backfill.integration.test.ts:204-212` fingerprints `reputation.trust_scores` before
and after a dry run and asserts they are equal.

Evidence (PR #327 CI run 41571898963, 2026-11-03):
- the test ran 03:29:56–03:30:03Z;
- the reputation-service container logged "Trust-score refresh complete: 9 evaluated, 0 failed";
- the rows that appeared are exactly the suite's 9 seeded memberships, each at score 0.

The cron's 9 upserts account for the whole diff, and the karma and activity fingerprints did not change. The PR it
failed on touches neither reputation-service nor the backfill. A run fails this way only when the refresh commits between
the test's two fingerprints. Spanning 03:30 is necessary but not sufficient.

Fix direction (not decided): keep the crons off in the test stack, for example an env flag that reputation-service's
`index.ts:130-133` honours, set in `tests/docker-compose.test.yml`. That touches reputation-service and the test
infrastructure, outside Sprint 135's scope. Found while answering the PR #327 review.

**Fix (Sprint 136, v11.109.0, `82d8f6ef`):** `initTrustScoreRefresh` and `initHealthMetricsCalculator` return before
scheduling anything, the `RUN_METRICS_ON_STARTUP` run included, when `SCHEDULED_JOBS_DISABLED` is exactly `"true"`
(`src/cron/scheduledJobs.ts`). Absent or any other value keeps the jobs on. `tests/docker-compose.test.yml` sets it on
`reputation-service-test`. Tests: `services/reputation-service/tests/regression/sprint-136-scheduled-jobs-flag.test.ts`
and the root gate `tests/regression/sprint-136-test-stack-crons-gate.test.ts` (every stack service with a
`cron.schedule(` sets the flag and returns on it; negative fixtures).

---

## BUG-088 · [2026-11-03] · fixed (Sprint 137, v11.110.0)

**An expired ask keeps its open proposals, and their help offers stay held.** Sprint 136 (BUG-085) refuses a match
accept on an ask past its expiry (`lockRequestForCommitment`, `services/request-service/src/routes/matches.ts`), as the
maintainer decided. The proposal stays `proposed` and its help offer stays `matched`: nothing closes proposals on
expiry. `services/cleanup-service/src/jobs/expirationJob.ts` only sets `expired = TRUE`, and its hard delete skips any
ask with a match. Until the helper withdraws (match reject frees the offer) or the requester cancels (`closeProposals`),
that offer cannot back another request: `POST /matches` answers 400 `OFFER_NOT_ACTIVE`.

Before Sprint 136 the same proposal could still be accepted, so this is the cost of the decided refusal, not a
regression in the rule. The exits are documented in `docs/guides/fulfilling-requests-guide.md`. Fix direction (not
decided; maintainer): the expiration sweep closes an expired ask's proposals and frees their offers, or the helper's view
says the ask expired. Found by `/code-review` on the Sprint 136 PR.

**Correction (2026-11-04, Sprint 137 planning): the hold can outlive the ask.** "Its hard delete skips any ask with a
match" is wrong for `hardDeleteExpiredData`. That job deletes every flagged ask 7 days after flagging
(`expirationJob.ts:85`, no match filter), and `matches_request_id_fkey` is `ON DELETE CASCADE` (`init.sql:6348`). So the
proposals go with the ask, while their help offers, which no foreign key touches, stay `matched` with no match left
to free them. The skip quoted above is the retention job's expired-and-unmatched delete
(`memoryRetentionJob.ts:143`), a different path. **Decided (maintainer, 2026-11-04):** the expiration sweep closes an
expired ask's proposals and frees their offers. Scheduled for Sprint 137
(`docs/superpowers/specs/2026-11-04-sprint-137-exchange-integrity-design.md`).

**Fix (Sprint 137, v11.110.0, `920d1241`):** `markExpiredData` ends with `releaseExpiredHolds()` (hourly cron and `POST
/jobs/mark-expired`). D1, per flagged-expired open ask with a proposal and in its own transaction: lock the ask, free the
offers its proposals hold (only while `matched`, and only when no other proposed, matched or completed match holds
them), then reject the proposals. D2, one guarded statement: free `matched` offers that no proposed, matched or
completed match references (the hard-delete cascade case above). It logs `asksReleased`, `proposalsClosed` and
`strandedOffersFreed` and writes no `help_requests` row. Tests:
`services/cleanup-service/tests/regression/sprint-137-release-expired-holds.test.ts`,
`services/cleanup-service/tests/unit/expirationJob.test.ts` and
`tests/integration/sprint-137-exchange-integrity.integration.test.ts` (real SQL, CI only).

---

## BUG-089 · [2026-11-03] · fixed (Sprint 137, v11.110.0)

**A help offer's state is not guarded: its owner can write any status, and an expired offer can back a proposal.**
- `PUT /offers/:id` (`services/request-service/src/routes/offers.ts`, the `updateOffer` route) writes a body `status`
  as-is. The owner can set a `matched` offer, held by a live proposal, back to `active`, then attach it to a second
  proposal. That defeats the guarded hold Sprint 136 added to `POST /matches` (BUG-084), which is `status = 'active'`.
- `POST /matches` checks the offer's `status` only, on the fast path (`findOwnOffer`) and in the guarded hold. The
  expiration job sets `help_offers.expired = TRUE` and leaves the status `active`, so an expired offer can still be
  attached to a new proposal. This predates Sprint 136; the old route had no hold check at all.

Fix direction (not decided): an offer's status changes only through its exchanges (as `STATUS_NOT_EDITABLE` does for
requests), and the hold also requires `expired IS NOT TRUE`. Found by `/code-review` on the Sprint 136 PR.

**Fix (Sprint 137, v11.110.0, `fa27e0c0`):** `PUT /offers/:id` refuses a body `status` with 400 `STATUS_NOT_EDITABLE` (after
its ownership 404). `POST /matches` refuses a flagged-expired offer on the fast path and holds only `status = 'active'
AND expired IS NOT TRUE AND (expires_at IS NULL OR expires_at > clock_timestamp())`, a miss answering the existing 400
`OFFER_NOT_ACTIVE`. Match reject and cancel free the offer through `releaseOffer`, and `closeProposals` frees only
offers no other proposed, matched or completed match holds, each guarded by an I1 snapshot-version predicate.
- **B4, the gate:** `services/request-service/tests/regression/sprint-137-offer-status-gate.test.ts` scans the runtime
  services and pins every `help_offers` status writer to a reviewed list, so a new status write fails the build until
  it is reviewed.
- **B5, the shared-offer release rule:** rows created before the fix can already back several matches (the old edit
  and the missing expiry arm both allowed it), so every release leaves an offer `matched` while any other proposed,
  matched or completed match references it. `sprint-137-exchange-integrity.test.ts` (B1, B2, B5) covers the routes;
  `tests/integration/sprint-137-exchange-integrity.integration.test.ts` runs the SQL for real (CI only).

---

## BUG-090 · [2026-11-03] · fixed (Sprint 137, v11.110.0)

**`POST /requests/offers` (provider offer) can land on an ask that just closed or expired.** `validateRequestForOffer`
(`services/request-service/src/db/providerOffersDb.ts`) reads the request's `status` and `expired` flag on the pool, then
`createProviderOffer` inserts a pending `provider.offers` row, with no request lock and no `expires_at` check. A cancel
committing in between, or an ask past `expires_at` before the sweep runs, gets a pending provider offer, and the
requester is notified (`offer_submitted`). The offer can never be accepted: provider-offer accept refuses a closed or
expired ask (Sprint 135 / Sprint 136). This is the provider-offer sibling of BUG-084, outside Sprint 136's scope.

Fix direction (not decided): validate and insert under `lockRequestForCommitment`, as `POST /matches` now does. Found by
`/code-review` on the Sprint 136 PR.

**Correction (2026-11-04, Sprint 137 planning):** the route is **`POST /providers/offers`**. `providerOffersRouter`
defines `router.post('/offers')` (`src/routes/providerOffers.ts:18`) and is mounted on `/providers` (`src/index.ts:84`).
No `POST /requests/offers` exists. Scheduled for Sprint 137.

**Fix (Sprint 137, v11.110.0, `b1a57dd3`):** `POST /providers/offers` keeps its fast paths, then in one transaction runs
`lockRequestForCommitment` (an ask that closed or expired meanwhile answers 409 `REQUEST_NOT_OPEN`, with no insert), the
duplicate check and the insert on the same client. The requester lookup and `offer_submitted` run after commit. Tests:
`services/request-service/tests/regression/sprint-137-exchange-integrity.test.ts` (section C) and the integration file
above.

---

## BUG-091 · [2026-11-04] · fixed (Sprint 137, v11.110.0)

**An edit after forgetting writes content that is never forgotten.** `PUT /requests/:id`
(`services/request-service/src/routes/requests.ts:1975`) lets the requester edit the title, description and urgency of
an ask in any status. It checks neither `status` nor `content_forgotten_at`. The retention job forgets a completed ask
once and selects only `content_forgotten_at IS NULL` (`services/cleanup-service/src/jobs/memoryRetentionJob.ts:99`).
So text written over the sentinel after forgetting is kept forever. No web or mobile screen calls this edit
(`updateRequest` has no caller in `apps/frontend/src` or `apps/mobile`); it is reachable through the API only.

Found while planning Sprint 137, when weighing the maintainer's open question on the retention clock (COALESCE vs GREATEST,
Sprint 136 code-review #9). GREATEST would not close it. **Decided (maintainer, 2026-11-04):** keep COALESCE, and
`PUT /requests/:id` refuses a completed or cancelled ask.

**Fix (Sprint 137, v11.110.0, `edcdc4d6`):** `PUT /requests/:id` keeps its ownership 404 and body-status 400, then locks the
ask (`lockRequest`) and refuses a completed or cancelled one with 409 `REQUEST_CLOSED`; the `UPDATE` also requires
`content_forgotten_at IS NULL`, and a zero-row result returns the same 409, so nothing is written over a forgotten ask's
sentinel. Tests: `services/request-service/tests/regression/sprint-137-exchange-integrity.test.ts` (section A) and the
integration file `tests/integration/sprint-137-exchange-integrity.integration.test.ts`.

---

## BUG-092 · [2026-11-04] · fixed and deployed (Sprint 139 #332, v11.112.0, 2026-11-10)

**Cleanup-service and simulation-service run their tdd tier in their blocking `test`.** ADR-029 and `tests/claude.md`
say the `tdd/` tier reports only. But `services/cleanup-service/package.json:12` is `"test": "jest"`, and its
`jest.config.js:8-12` adds `**/tests/tdd/**/*.test.ts` to `testMatch`. `services/simulation-service` is the same
(`"test": "jest --passWithNoTests"`, with a config that matches `tests/tdd`). Every other service's `test` is
`npm run test:unit && npm run test:regression`.

Root `npm test` runs each workspace's `test` through Turbo, and so does the pre-push hook. So a red tdd file in either
workspace blocks the push, and a test-first commit there cannot land red. Cleanup's config line dates from Sprint 54
(`d8674302`).

Found by the Codex review of the Sprint 137 plan (finding 3). Sprint 137 sequences around it: the cleanup tdd file is
committed with its implementation. Fix direction (not decided): give both workspaces the tiered `test` script the
others use.

**Fix (Sprint 139, commit `96966f6a`; shipped in #332 `8aabc50c`, v11.112.0):** both workspaces now use tiered scripts (`test` =
`test:unit && test:regression`, plus `test:tdd`) with explicit unit/regression/tdd `testMatch`; cleanup no longer
inherits the root patterns that also pulled in `tests/integration/`. Simulation's passing 17-test
`sprint-134-demo-env-file` suite, blocking only through the old sweep, moved to `tests/regression/`. Gate:
`tests/regression/sprint-139-tdd-boundaries.test.ts` (real `--listTests`, temp marker copies, the promoted suite pinned by
name). `apps/landing` keeps the bare layout; its `tests/tdd/` is empty today.

---

## BUG-093 · [2026-11-05] · fixed (Sprint 138, v11.111.0)

**One-shot standing offer.** An offer that backed a completed exchange stays `matched` forever. Every release path
(`releaseOffer`, `closeProposals`, the cleanup sweep) counts a `completed` match as a hold, and Sprint 137's B1
(`PUT /offers/:id` refuses a body status, the BUG-089 fix) removed the body-status reactivation that previously let the
offerer reuse it. Recovery today: withdraw it and post a new offer.

Found by Sprint 137's `/code-review`. Deferred because reopening body-status edits would reopen BUG-089, and whether an
offer should be reusable after a completed exchange is a product question (Sprint 137 spec, *Out of scope*).

**Fix (Sprint 138, v11.111.0, `2c096f7a`, `139ef92d`, `d29194cb`):** maintainer decision, a standing offer is reusable.
`PUT /matches/:id/complete`'s final mark calls `releaseOffer` after the request is reconciled (lock order match,
request, offer), freeing the offer unless another proposed or matched exchange still uses it; a first mark frees
nothing and a withdrawn offer stays withdrawn. The hold rule in all four copies (`releaseOffer`, `closeProposals`,
cleanup D1 and D2) is now proposed or matched only, so the first hourly sweep after deploy frees offers stuck behind
past completions. Tests: `services/request-service/tests/regression/sprint-138-reusable-offers.test.ts`,
`tests/regression/sprint-137-release-sql-parity.test.ts`,
`services/request-service/tests/regression/{sprint-135-request-status-writers,two-phase-completion}.test.ts`,
`services/cleanup-service/tests/regression/sprint-137-release-expired-holds.test.ts`,
`tests/integration/sprint-138-reusable-offers.integration.test.ts` (real SQL, CI only) and the flipped cases in
`tests/integration/sprint-137-exchange-integrity.integration.test.ts`.

---

## BUG-094 · [2026-11-05] · fixed (Sprint 138, v11.111.0)

**A freed-after-expiry offer shows unexpired for up to an hour.** `markExpiredData` flags expired offers (only
`status = 'active'`) before `releaseExpiredHolds` frees matched offers back to `active`, so an offer whose `expires_at`
has passed is freed with `expired = FALSE` until the next hourly run. `POST /matches`' clock check still refuses it, so
there is no integrity effect, but surfaces reading the `expired` column show it as live meanwhile.

Found by Sprint 137's `/code-review`. Deferred as cosmetic and self-healing within the hour. Fix direction: reorder the
flag and release steps.

**Correction (Sprint 138 planning, 2026-11-06):** no listing reads `expired` today. `GET /offers` filters on status
only (`services/request-service/src/routes/offers.ts:39`; that is BUG-096), so the visible effect is on `POST /matches`'
fast path and on the hard-delete clock, which starts up to an hour late. The Sprint 138 fix is in every release
statement (each sets `expired` when `expires_at` has passed), not a reorder.

**Fix (Sprint 138, v11.111.0, `2c096f7a`):** every release (`releaseOffer`, `closeProposals`, cleanup D1 and D2) sets
`expired = TRUE` in the same statement when the offer's `expires_at` has passed. Tests:
`services/request-service/tests/regression/sprint-138-reusable-offers.test.ts`,
`tests/regression/sprint-137-release-sql-parity.test.ts` (the SET clause is identical in all four copies),
`tests/integration/sprint-138-reusable-offers.integration.test.ts`.

---

## BUG-095 · [2026-11-05] · fixed (Sprint 138, v11.111.0)

**`requests.matches.offer_id` is unindexed** (`infrastructure/postgres/init.sql:4975-4993` lists the matches indexes).
Every guarded offer release (`NOT EXISTS ... m.offer_id = o.id`) and the hourly D2 sweep scan `matches`.

Found by Sprint 137's `/code-review`. Deferred as fine at demo scale; a partial index
`ON requests.matches(offer_id) WHERE offer_id IS NOT NULL` needs a migration.

**Fix (Sprint 138, v11.111.0, `872d0b1b`, `49d71e4e`):** migration `20261106-matches-offer-id-index.sql` adds the partial
index `idx_matches_offer_id`; `init.sql` is regenerated by the `regenerate-init-sql.yml` workflow. Test:
`tests/regression/sprint-120-init-sql-drift-gate.test.ts`.

---

## BUG-096 · [2026-11-06] · fixed (Sprint 138, v11.111.0)

**The offers list shows expired offers.** `GET /offers` (`services/request-service/src/routes/offers.ts:25-73`, the
`/offers` page via `apps/frontend/src/pages/offers/index.tsx:43`) filters on `o.status = $1` and the visibility
boundary only. It never checks `expired` or `expires_at`, so an offer the hourly job has flagged expired is still
listed as active. Every offer created through the API gets an `expires_at` from the community's `offer_ttl_days`
(default 60, `offers.ts:137-143`).

Found while planning Sprint 138: reusable offers free history retroactively, and freed offers past their 60 days would
reappear on the `/offers` page. Fix (Sprint 138, maintainer 2026-11-06): the list adds
`o.expired IS NOT TRUE AND (o.expires_at IS NULL OR o.expires_at > NOW())`. `GET /offers/:id` is unchanged.

**Fix (Sprint 138, v11.111.0, `d1f413eb`):** `GET /offers` hides expired offers (flagged, or `expires_at` passed) for
every status filter. Tests: `services/request-service/tests/regression/sprint-138-reusable-offers.test.ts`,
`tests/integration/sprint-138-reusable-offers.integration.test.ts`.

---

## BUG-097 · [2026-11-08] · fixed and deployed (Sprint 139 #332, v11.112.0, 2026-11-10)

**The offers list's expiry filter also hides in-use and owner-only views.** F1 from Sprint 138's `/code-review` (PR
#331); the maintainer kept it as shipped on 2026-11-08, with this follow-up. `GET /offers`
(`services/request-service/src/routes/offers.ts:41-42`) applies its expiry filter
(`o.expired IS NOT TRUE AND (o.expires_at IS NULL OR o.expires_at > NOW())`) to every status filter. So
`?status=matched` hides an offer whose `expires_at` passed while its exchange is still in progress (the hourly flag only
touches `active` offers, so the clock arm alone hides it), and an owner no longer sees their own expired active offer in
the list. Possible fix: scope the expiry arms to `status = 'active'`. Low severity, UX.

**Fix (Sprint 139, commit `559b2364`; shipped in #332 `8aabc50c`, v11.112.0):** `GET /offers` uses
`AND (o.status <> 'active' OR o.offerer_id = $2 OR (unflagged AND unexpired))` inside the unchanged readable boundary, and
list items gain `expires_at` / `expired`. The `/offers` page, which read `response.data.data` after the API client had
already unwrapped the envelope (so it set `undefined` and crashed), reads `response.data.offers`, shows a load error with
Retry, and labels an expired active offer **Expired** and an expired matched one **Matched** + **Offer expired**. The
same `.data.data` defect was fixed on `/offers/new` and `/matches/[id]` (scope expansion; see BUG-098 for the
unverified rest). Holds still refuse an expired offer. Tests:
`services/request-service/tests/regression/sprint-139-offer-visibility.test.ts`, the rewritten Sprint 138 C case,
`apps/frontend/tests/regression/sprint-139-offers-page.test.tsx` and `.../sprint-139-unwrapped-payloads.test.tsx`; root
`tests/integration/sprint-139-offer-visibility.integration.test.ts` (CI-only).

---

## BUG-098 · [2026-11-10] · fixed and deployed (Sprint 140 PR A #334, v11.113.0, 2026-11-11)

**Several frontend reads still assume a double-wrapped response.** The API client's response interceptor
(`apps/frontend/src/lib/api.ts:81-91`) unwraps the `{ success, data }` envelope, so `response.data` IS the payload.
Sprint 139 found three pages reading `response.data.data` instead (the offers list, `/offers/new`, `/matches/[id]`) —
each set `undefined` and crashed or showed a false "not found" — and fixed them. The same pattern remains, unverified,
in `src/contexts/MessagingContext.tsx:200,224,228,299`, `src/pages/settings/preferences.tsx:118,127,136,194,204`,
`src/pages/invite/[code].tsx:50`, `src/pages/admin/trust-questions/index.tsx:44`, `src/components/InlineChat.tsx:61`,
`src/components/FloatingChat.tsx:53` and `src/hooks/useMessaging.ts:178`. Each is a defect only if its endpoint answers
through `sendSuccess` (an envelope with both `success` and `data`); a service that sends a bare body is not unwrapped,
so trace each endpoint's payload before changing it. Found by Sprint 139's Task 5 process review (grep-all-instances).
Sprint 139's `/code-review` confirmed one: `GET /communities/trust-questions` answers through `sendSuccess`, so
`admin/trust-questions` reads `res.data.data.questions` on `{ questions }`, throws, and always shows "Failed to load
questions".
Fix direction (not decided; from Sprint 139's `/simplify` altitude pass): type the `api.ts` service wrappers with their
unwrapped payloads so `tsc` rejects a double unwrap, or add a regression gate on `.data.data` — either fixes the class
without touching the interceptor.

**Fixed (Sprint 140 PR A; shipped in #334 `24bed69b`, v11.113.0).** Every listed site was traced to its endpoint. Five consumers were confirmed
defects and now read `response.data` once: admin trust-questions, preferences (load and add-interest; the unwrapped
`data.success` guard is gone), `MessagingContext` (four reads), `InlineChat` and `FloatingChat`. Three are correct and
unchanged, because their client bypasses the interceptor: `invite/[code].tsx:50` (raw `axios.get`), the `api.ts`
refresh fallback (raw `axios.post`) and `useMessaging.ts` (raw `fetch`). The interceptor is unchanged, and the class-wide
typed-wrapper or gate fix stays a carry-forward (the spec forbids it in PR A). Tests:
`apps/frontend/tests/regression/sprint-140-{trust-question,preferences,messaging}-responses.test.tsx`; the messaging file
also pins the three raw-client controls.

---

## BUG-099 · [2026-11-10] · fixed and deployed (Sprint 140 PR A #334, v11.113.0, 2026-11-11)

**The offers page's "All" status filter shows only active offers.** `apps/frontend/src/pages/offers/index.tsx`'s Status
`<select>` has an "All" option with `value=""`, which sends no `status` parameter, and `GET /offers` defaults a missing
status to `active` (`services/request-service/src/routes/offers.ts:27`). So "All" never lists matched or withdrawn
offers. Pre-existing; found by Sprint 139's Task 5 process review. Fix direction (not decided): give the route an
explicit "all statuses" value, or drop the option.

**Fixed (Sprint 140 PR A, ADR-103 §2; shipped in #334 `24bed69b`, v11.113.0).** The option sends `status=all`. The route binds NULL for exactly `all`
behind `($1::text IS NULL OR o.status = $1)`, so `$1`/`$2` and the optional numbering are unchanged. Omitted still means
`active`, and the audience and Sprint 139 expiry predicates still apply. Tests:
`services/request-service/tests/regression/sprint-140-offer-status-all.test.ts`,
`apps/frontend/tests/regression/sprint-140-offers-all-filter.test.tsx`, and root
`tests/integration/sprint-140-offer-status-all.integration.test.ts` (CI-only; pending until PR A's CI run).

---

## BUG-100 · [2026-11-10] · fixed and deployed (Sprint 140 PR A #334, v11.113.0, 2026-11-11) · **security (proposed severity: MEDIUM)**

**`GET /communities/my/communities` trusts a query-string `user_id`.** The route
(`services/community-service/src/routes/communities.ts:266-288`) reads `user_id` from `req.query` and lists that
user's active communities; it never compares it with the authenticated caller (`req.user.userId`). So any signed-in
user can list another user's community memberships by changing the id — the claim-vs-identity class ADR-064 and ADR-082
close elsewhere ("the authenticated identity always comes from the verified JWT"). Pre-existing: about ten frontend call
sites already pass the caller's own id; Sprint 139's `/offers/new` picker adds one more of the same shape and does not
widen it. Found by Sprint 139's `/security-review`. Fix direction (not decided): derive the user from the JWT and ignore
or reject a mismatching `user_id`, with a cross-user denial test like the reputation boundary suite's.

**Fixed (Sprint 140 PR A, ADR-103 §1, §3; shipped in #334 `24bed69b`, v11.113.0).** The route reads `req.user.userId` only. A legacy `user_id` is
ignored whether it is omitted, the caller's own id or a foreign id, and a token without a user id gets 401 before any
query. Fixing the route would have switched on the simulation's id-less nominate/ratify workflows at the next deploy,
so both actions now have weight 0 in every profile until the ratification-quorum decision is made. Tests:
`services/community-service/tests/regression/sprint-140-my-communities-identity.test.ts`,
`services/simulation-service/tests/regression/sprint-140-governance-actions-disabled.test.ts`, and root
`tests/integration/sprint-140-community-membership-identity.integration.test.ts` (two real users; CI-only, pending
until PR A's CI run).

---

## BUG-101 · [2026-11-11] · open

**Remaining Claude Edit/Write hooks use an unsupported input environment variable or stale
commands.** Captured from [Claude's PR #335 review](https://github.com/ravichavali/karmyq/pull/335#issuecomment-6809294318),
item 7; fixing these hooks is outside that PR's scope. The reminder fixed by #335 reads stdin
JSON, but the other handlers in [.claude/settings.json](../.claude/settings.json) still read
`CLAUDE_TOOL_INPUT_FILE_PATH`, which Claude Code does not supply. The dist/generated-file guard
therefore never blocks and uses non-blocking exit 1 even on its intended rejection path.
Prettier, simulation type-checking and PostToolUse feedback checks consequently do not run for
their intended edits. The root `npx tsc --noEmit` handler runs on every edit despite the absence
of a root TypeScript config, and the integrity handler references
`simulation/maintenance/check-integrity.js`, deleted in `12d6a146`. The root context's generated-file
protection claim overstates the effective guard. Repair the original handlers against the
documented stdin/exit-code interface and prove both rejection and allowed paths; do not bypass
the normal Git/CI gates.

---

## BUG-102 · [2026-11-13] · fixed and deployed (Sprint 143 #340, v11.116.0, 2026-11-19)

**Self-service rejoin of an inactive membership returns 500.** Reported in Claude's Sprint 142 plan review.
`services/community-service/src/routes/members.ts:106-133` detects active/pending memberships but falls
through to INSERT for an inactive row, conflicting with the existing `(community_id, user_id)` uniqueness;
the catch returns an internal error. Staff can reactivate through the status PUT instead. Captured for a
later fix; not reproduced live and not included in Sprint 142's quorum scope.

**Resolution:** the join handler now classifies the existing row before writing. A voluntary `left` row rejoins
public as active ordinary `member` or private as pending ordinary `member`, resets any stored staff role, adjusts
the counter only for active rejoin, and returns a refreshed token only for active membership. Removed/rejected
`inactive` rows return 409 `MEMBERSHIP_RESTORE_REQUIRES_STAFF` rather than attempting an INSERT. Conditional
rejoin updates and 23505 mapping make concurrent attempts one success plus one conflict, never a duplicate-insert
500. Real-DB coverage is in `tests/integration/sprint-143-governance-lifecycle.integration.test.ts`.

---

## BUG-103 · [2026-11-15] · fixed and deployed (Sprint 144, ADR-106, v11.117.0)

**`communities.communities.current_members` drifts away from the real active-member count.** Found while
planning Sprint 143 (BUG-102). The DELETE member handler (`services/community-service/src/routes/members.ts`,
soft delete near line 526) decrements the counter unconditionally, including when the row was a pending
applicant who was rejected or cancelled (pending joins were never counted) or a row that was already inactive.
The staff `PUT /communities/:communityId/members/:userId` status transitions (`inactive` → `active` and back)
never adjust the counter. The join capacity check (`current_members >= max_members`, members.ts:103) reads the
drifted value. Sprint 143 makes only the statements it already edits correct (DELETE decrements only an active
row; self-rejoin increments only on an active rejoin). The PUT transitions and any existing drift on the demo
are out of scope; the size of the demo drift is unmeasured (it needs a demo DB read).

**Sprint 143 correction:** the DELETE counter statement now runs only when the locked target was active, covering
pending self-leave and staff removal of pending/left/inactive rows. The self-service join increment runs only for
an active insert/rejoin, so private pending joins and rejected inactive restoration do not change the counter.
The staff status PUT transitions and pre-existing stored drift remain open exactly as described above; no demo
read or repair was performed.

**Resolution (Sprint 144, ADR-106):** the database now owns the counter. Migration
`20261119-community-member-count-trigger.sql` installs a sync trigger on `communities.members` (each row's
active-delta, applied to its one community), a column guard on `communities.communities` that ignores every other
write (old binaries, a failed build and rollbacks cannot double-count), and `communities.recount_current_members()`,
which the migration runs once to converge the stored drift (the one authorized demo write, at deploy). Every
hand-written `±1` is removed from community-service and social-graph-service, and approval now counts. Capacity is
re-checked after each admitting write in the same transaction (400 `COMMUNITY_FULL` rolls it back). Proof:
`tests/integration/sprint-144-staff-write-integrity.integration.test.ts` (trigger deltas, `xmin` no-write evidence,
guard, flag discipline, recount idempotence and replay, admission races) and the root gate
`tests/regression/sprint-144-no-member-count-deltas.test.ts`. Any later repair uses the recount function.

**Deployed 2026-11-23:** [#341](https://github.com/ravichavali/karmyq/pull/341), squash `71773476`.
[CI/CD 45066293676, attempt 2](https://github.com/ravichavali/karmyq/actions/runs/45066293676/attempts/2)
passed 14/14 jobs; the deploy log confirms the migration above committed (one applied) and 9/9 healthy services.
No demo drift measurement was taken in this post-merge record.

---

## BUG-104 · [2026-11-18] · fixed and deployed (Sprint 144, v11.117.0)

**The PUT last-admin guard can be bypassed with a non-canonical UUID.** Found in Claude's PR #340 review.
`services/community-service/src/routes/members.ts:380` compares PostgreSQL's canonical `user_id` value directly with
the unnormalized `userId` path parameter. An uppercase or otherwise non-canonical UUID can therefore make the target
check fail even when the target is the sole active admin, allowing demotion or deactivation past the guard. The
maintainer chose to log this separately rather than expand PR #340.

**Resolution (Sprint 144):** the member routes canonicalize every request-supplied id they compare in JavaScript
at parse (`services/community-service/src/utils/uuid.ts`, `canonicalUuid`): PUT and DELETE path ids and the staff
POST body `user_id`. A malformed id is 400 `VALIDATION_ERROR` before any SQL. The PUT's sole-admin check compares
canonical ids under the target-plus-admins row lock. Proof: the real-DB cases "refuses the sole admin's demotion /
deactivation through an uppercase UUID" (400 `LAST_ADMIN`, row unchanged) and the mocked route cases in
`services/community-service/tests/regression/sprint-144-staff-put-route.test.ts`.

**Deployed 2026-11-23:** [#341](https://github.com/ravichavali/karmyq/pull/341), squash `71773476`;
[CI/CD 45066293676, attempt 2](https://github.com/ravichavali/karmyq/actions/runs/45066293676/attempts/2),
Deploy to Demo successful, 9/9 healthy services.

---

## BUG-105 · [2026-11-18] · fixed and deployed (Sprint 144, v11.117.0)

**Moderator reactivation can restore a stored admin role.** Found in Claude's PR #340 review.
`services/community-service/src/routes/members.ts:326-334` allows moderators to make status-only updates, and the
UPDATE at `:384-390` changes `status` without constraining the existing role. Reactivating an inactive row whose
stored role is `admin` therefore restores an active admin through a moderator-only operation. The maintainer chose
to log this separately rather than expand PR #340.

**Resolution (Sprint 144, decisions 4 and 8):** the PUT executes the transition table in
`services/community-service/src/utils/staffTransitions.ts`. Moderators may only approve (`pending → active`, which
writes `role='member'`) and reject (`pending → inactive`). Any other moderator request is 403 `FORBIDDEN`, except
that a request against a `left` row or a same-state retry is 409 for every caller. Nobody reactivates:
`inactive → active` is 409 for an admin (403 for a moderator), and an admin instead lifts the block
(`inactive → left`, role reset to `member`) so the person rejoins themselves. The caller's live role is read inside the locked transaction. Proof:
the real-DB cases "refuses a moderator trying to lift the block on / reactivate an inactive stored admin", "refuses a
moderator deactivating a non-last admin" and the Codex F3 lift-then-rejoin path, plus
`services/community-service/tests/regression/sprint-144-staff-transitions.test.ts`.

**Deployed 2026-11-23:** [#341](https://github.com/ravichavali/karmyq/pull/341), squash `71773476`;
[CI/CD 45066293676, attempt 2](https://github.com/ravichavali/karmyq/actions/runs/45066293676/attempts/2),
Deploy to Demo successful, 9/9 healthy services.

---

## BUG-106 · [2026-11-19] · fixed and deployed (Sprint 145, v11.118.0)

**Invitation acceptance admits a member without the capacity check and silently ignores an existing membership row.**
Found while planning Sprint 144 (BUG-103). `POST /invitations/accept` in
`services/social-graph-service/src/routes/invitations.ts` (member INSERT near line 154) inserts
`communities.members` with `ON CONFLICT (community_id, user_id) DO NOTHING` and no `status`, so it uses the
column default `active`. It never compares the community's `current_members` with `max_members`, and it runs
as separate `pool.query` calls with no transaction. When the invitee already has a `left`, `inactive` or
`pending` row, the INSERT is a no-op, yet the invitation is still marked accepted and the handler still returns
success. Until Sprint 144 the handler also incremented `current_members` unconditionally. That double count is
removed by Sprint 144 (ADR-106 moves the counter into a database trigger). The capacity bypass and the
silent no-op are not fixed by Sprint 144; they remain open here.

**Fixed (Sprint 145, [PR #342](https://github.com/ravichavali/karmyq/pull/342), squash `95d5e8c1`; deployed
2026-11-24 by [CI/CD 45473083712](https://github.com/ravichavali/karmyq/actions/runs/45473083712)).** Acceptance is one
transaction on one social-graph client (`src/services/invitationAcceptance.ts`). It locks the invitation, then
share-locks the inviter's member row and update-locks the invitee's in ascending user id, and re-reads the
inviter's live authority on that client. If the share lock found no inviter row, it refuses 403 even when the
live-role read would now see one (PR #342 review): authority is never taken from an unlocked row. It classifies the invitee row and post-checks status and capacity after
the admitting write, then consumes the invitation and writes attribution. Approved D1–D3: an active invitee gets a
no-write 200 (`already_member: true`, `accepted_at: null`); a pending invitee is promoted; any live active member
may admit to a private community. Blocked, NULL and unknown rows get 409. Every refusal persists nothing. A repeat
admission through the same inviter keeps 409 `INVITATION_CONFLICT` with an alternate-path message. Unit and route
proof is in the social-graph regression tier. The real-DB state, rollback and race proof is
`tests/integration/sprint-145-admission-integrity.integration.test.ts`, which passed in PR #342 CI (78/78 at
`e9be2a26`; no local database). The demo was not exercised through an authenticated call. Generation is unchanged
(BUG-109).

---

## BUG-107 · [2026-11-19] · fixed and deployed (Sprint 147, v11.120.0)

**Staff direct-add makes an arbitrary user an active member without their consent.** Found in Codex's Sprint 144
plan review (round 2, R1). `POST /communities/:communityId/members` (`services/community-service/src/routes/members.ts`,
handler near line 176, INSERT near line 255) lets an active admin insert any user id as `active`. The person never
asked to join and is never asked to accept. The route has been admin-only since BUG-061, and no web, mobile or
simulation screen calls it (`apps/frontend/src/lib/api.ts` `addMember` is unused). The full-stack test fixtures
(`tests/fixtures/index.ts` `createAdmin`, `addMember`) and the Sprint 132 security tests rely on it. The maintainer
chose to keep it as a documented exception in Sprint 144 (spec decision 10). Retiring it, or turning it into an
invitation the person accepts, is later work.

**Fixed (Sprint 147; ADR-106 decision 10 retired).** The maintainer chose retirement on 2026-12-01.
The route is an authenticated tombstone: every UUID caller gets 410 `MEMBER_DIRECT_ADD_RETIRED`, with no SQL,
transaction or event, and a missing or non-UUID caller gets 401. The unused web wrapper and the dormant shared
API-client method are removed. The fixtures enroll by real invitation acceptance, and the Sprint 132/144/145 tests
now use the supported admission paths. Proof: `services/community-service/tests/regression/sprint-147-direct-add-retired.test.ts`
and root `tests/integration/sprint-147-admission-consent.integration.test.ts` (real DB in CI).

**Deployed (2026-12-02, v11.120.0).** [PR #344](https://github.com/ravichavali/karmyq/pull/344) merged as
`d00212f8`. [CI/CD run 46948088521](https://github.com/ravichavali/karmyq/actions/runs/46948088521), attempt 2,
concluded success with all 14 jobs successful, including Deploy to Demo and its nine-service health sweep.
The external wrong-password `POST /api/auth/login` probe returned the expected 401 `UNAUTHORIZED`.

---

## BUG-108 · [2026-11-19] · fixed and deployed (Sprint 145, v11.118.0)

**The duplicate-create join reports `joined: true` for a caller whose existing membership is not active.** Found in
the Sprint 144 `/code-review` (finding 4); the behavior predates Sprint 144 (ADR-062). `POST /communities` with the
name and location of an existing public community upserts the caller with `ON CONFLICT (community_id, user_id) DO
NOTHING` (`services/community-service/src/routes/communities.ts`, duplicate-create join). When the caller already has
an `inactive` (blocked), `pending` or `left` row, the insert does nothing, yet the response says `joined: true` with
`role` falling back to `member`. The refreshed token correctly omits the community, so nobody is admitted. But the
caller is told they joined, and the path skips the rules `POST /communities/:communityId/join` applies. That route
answers `MEMBERSHIP_RESTORE_REQUIRES_STAFF` for a blocked row, rejoins a `left` row, and refuses a duplicate pending
request. The fix is to route this case through the join route's `classifyExistingMembership`. Sprint 144 kept the
existing behavior and only added the capacity post-check and the stored count.

**Fixed (Sprint 145, PR #342, squash `95d5e8c1`; deployed 2026-11-24; ADR-062 amended).** Inside the
existing transaction, the join locks the caller's row `FOR UPDATE`, re-reads the community's status and access on
that client, and applies `classifyExistingMembership`. No row and `left` are admitted as ordinary members and
capacity-checked after the write. `active` is an idempotent no-op that keeps its role. `pending` → 409 `CONFLICT`.
Blocked, NULL and unknown → 409 `MEMBERSHIP_RESTORE_REQUIRES_STAFF`. A community that went private rolls any
tentative write back and answers the existing pointer. The post-commit role fallback is gone: a refreshed token
without the community answers 409 `MEMBERSHIP_CHANGED`. A lost INSERT race re-reads the community before it
classifies the winner, so a winner whose transaction made the community private or inactive gets the pointer or
400 rather than `joined: true` (PR #342 review). Real-DB proof is the Sprint 145 root integration file, which passed
in PR #342 CI.

---

## BUG-109 · [2026-11-23] · fixed and deployed (Sprint 147, v11.120.0) · **security (severity not yet triaged)**

**Invitation generation accepts an arbitrary community id without verifying the caller's live membership and
increments that caller's sent statistics for the community.** Found in Claude's Sprint 145 design review;
source re-verified by Codex at `32754735`. `POST /invitations/generate` reads `X-Community-ID` (or a token's current
community hint) and checks only that caller and community ids are present
(`services/social-graph-service/src/routes/invitations.ts:9–19`). It then looks up the caller's name, generates a
code, inserts `auth.user_invitations` with `invitee_id=NULL` (`:46–53`) and increments
`auth.inviter_stats.total_invitations_sent` (`:58–66`), without reading `communities.members`.

At the handler level an authenticated outsider can therefore mint codes for a supplied public or private
community and inflate their sent count there. The current acceptance handler also lacks a live inviter check
(`:110–160`), so such a code can admit its holder to that community as active. This is source-derived security
evidence, not a demo-server exploit reproduction; no demo data was accessed. Do not assume database RLS supplies
the missing application authorization (see `docs/gotchas/database-roles-bypass-rls-so-rls-is-not-an-isolation-proof.md`).

Sprint 145 (deployed in v11.118.0) added an acceptance-side live-inviter gate under BUG-106: acceptance
reads the inviter's active membership in the stored community inside its transaction, so an outsider-minted code,
including one generated earlier, is refused with 403 and admits no one. **BUG-109 itself stays open:** generation
still mints codes without a membership check and still inflates `total_invitations_sent`.
It would not fix generation or sent-stat inflation. Generation's membership gate and statistics writes remain
**outside Sprint 145 implementation scope** and this bug stays open; no dependency, migration or data operation
is authorized by recording it. Future work must derive generation authority from live membership rather than
the header or JWT community hint.

**Fixed (Sprint 147; ADR-102 amended).** Generation now runs as one transaction on one client
(`services/social-graph-service/src/services/invitationGeneration.ts`). It share-locks the caller's active member row
in the selected community, then reads the live role on that client. An absent lock is always 403, and claims, the
hint and other communities never authorize. The header and hint only *select* the community: a malformed non-empty
header is 400, and there is no platform fallback. A colliding code is never reused (`DO NOTHING`, at most 3 attempts,
then 503 `ADMISSION_RETRY`), and only a new code adds one sent statistic. Proof:
`services/social-graph-service/tests/regression/sprint-147-invitation-generation.test.ts` and root
`tests/integration/sprint-147-admission-consent.integration.test.ts` (real DB in CI).

**Deployed (2026-12-02, v11.120.0).** [PR #344](https://github.com/ravichavali/karmyq/pull/344) merged as
`d00212f8`. [CI/CD run 46948088521](https://github.com/ravichavali/karmyq/actions/runs/46948088521), attempt 2,
concluded success with all 14 jobs successful, including Deploy to Demo and its nine-service health sweep.
This is deployment evidence; the external login probe does not exercise invitation authorization.

---

## BUG-110 · [2026-11-25] · fixed and deployed (Sprint 146, v11.119.0) · test only

**The Sprint 145 integration case "invitation versus staff add" fails whenever the staff add wins the last-slot
race.** `lastSlot()` requires exactly one 200 response
(`tests/integration/sprint-145-admission-integrity.integration.test.ts:790` at `379177af`), but a staff add answers 201 Created
(`services/community-service/src/routes/members.ts:288`; the Sprint 144 suite already asserts `[201, 400]` for it at
`tests/integration/sprint-144-staff-write-integrity.integration.test.ts:459`). A staff win therefore returns
`[400 COMMUNITY_FULL, 201]`: no 200, so the test fails with `Received array: []`.

The test is wrong, not the product: the race still admits exactly one member. Nothing in the test decides which
contender wins. It is whichever trigger update runs first after the barrier releases, so the case passes only when
the invitation wins. It failed on PR #343 CI run 45680564241, attempts 1 and 2 (head `379177af`, 726/727, no
service error logged), and passed on `73e93812` (run 45679554686), whose code is identical. The case's staff-win
branch (`:819-822` at `379177af`) has never run, because the shared check fails first. The failing assertion also reports only
the count of 200s, not either response, so the log could not show which outcome occurred.

**Fix (Sprint 146, bundled on PR #343 because it blocked that PR's CI).** `lastSlot()` takes each contender's
success status (default `[200, 200]`; the staff-add case passes `[200, 201]`). It compares both outcomes, written
as `"<status> <error>"`, in one `toEqual`: the winner's success status beside `400 COMMUNITY_FULL`, in either
order. A failure now prints both responses. A synthetic check of the committed lines passed all 11 outcome pairs;
the old line fails on a staff win, as in CI. The fix does not control which contender wins, so a green run proves
only the branch that ran; fixing the winner order is a follow-up. CI/CD run 45720042129 on the fix commit
`31708656` passed 14/14 jobs, with Integration Tests 727/727 including this case. A passing log does not record
which contender won, so the staff-win branch is not yet known to have run.

**Shipped (2026-11-30).** PR #343 merged as squash `d9ae85ac`. CI/CD run 46490276078 on it passed 14/14 jobs,
Integration Tests 727/727 and Deploy to Demo included. The winner-order follow-up is still open.

**Follow-up coverage (Sprint 147, deployed v11.120.0).** The staff-add pair is gone, because staff direct-add is retired
(BUG-107). Each of the six supported last-slot pairs now runs both winner orders deterministically, 12 named
cases, through `tests/helpers/admissionOrder.ts`. A disposable per-call trigger parks both real requests at their
own member write, and the helper releases the designated winner first. The original contention cases stay as
separate proof. BUG-110's status (shipped test fix) is unchanged.
The coverage shipped in PR #344 (`d00212f8`); its master CI/CD run 46948088521, attempt 2, passed Integration Tests
and Deploy to Demo (14/14 successful jobs).

---

## BUG-111 · [2026-12-01] · fixed and deployed (Sprint 148, v11.121.0)

**A member whose name has no ASCII letters or digits can never generate an invitation code.** Found in the Sprint 147
`/code-review`, confirmed against source. `auth.generate_invitation_code` builds the name segment with
`UPPER(REGEXP_REPLACE(p_inviter_name, '[^A-Za-z0-9]', '', 'g'))` (`infrastructure/postgres/init.sql:200-201`), so a
name such as `李明` or `—` yields `KARMYQ--2026-XXXX`. The `invitation_code_format` CHECK requires
`^KARMYQ-[A-Z0-9]+-...` (`init.sql:949`), so the INSERT raises 23514. That is not a retryable code, and
`POST /invitations/generate` answers an opaque 500 `INTERNAL_ERROR` every time. The pre-Sprint-147 handler failed
the same way. Sprint 147 did not change it.

**Fixed in Sprint 148:** `20261202-invitation-code-hardening.sql` uses `MEMBER` when the
ASCII-stripped segment is empty (including NULL), and a full uppercase UUID-v4 suffix. Its CHECK
keeps issued four-character links valid, without rewriting history. Root SQL tests cover ASCII,
mixed-script, non-Latin, emoji-only, empty and NULL names plus catalog drift rollback. The actual
generation/preview/acceptance roundtrip for a non-Latin inviter and legacy links is covered in
`tests/integration/sprint-148-invitation-codes.integration.test.ts`.

**Deployed (2026-12-03, v11.121.0).** [PR #345](https://github.com/ravichavali/karmyq/pull/345) merged as
`89f3595d`. [CI/CD run 47163456584](https://github.com/ravichavali/karmyq/actions/runs/47163456584), attempt 2,
concluded success with all 14 jobs successful, including Deploy to Demo and its nine-service health sweep.
The deploy log reports `20261202-invitation-code-hardening.sql applied successfully` (1 migration). An
external preview probe of an unknown code returned the new 400 `INVITATION_UNAVAILABLE` envelope. No
authenticated generation was run against the demo, so the non-Latin roundtrip is proven by the root
integration test, not live.

---

## BUG-112 · [2026-12-03] · open · triaged 2026-12-03 · low severity

Maintainer-authorized read-only demo catalog snapshot, supplied by Claude: RLS is off for
`auth.user_invitations` on live database `karmyq_prod` at master `d00212f8`, although
`009_social_graph.sql` enables it and is in the live migration ledger. The snapshot's migration
role is superuser `karmyq_prod`. This mismatch predates Sprint 148 deployment and is out of scope for
its invitation-code migration.

**Triage (2026-12-03, Claude, maintainer-authorized).** The live facts come from one read-only, rolled-back
catalog query as `karmyq_prod`; no row data was read and nothing was changed.

- **Scope: exactly the three tables migration 009 creates.** `init.sql` enables RLS on 24 tables; live has it
  on 21. The three missing are `auth.user_invitations`, `auth.social_distances` and `auth.inviter_stats`, and
  none of them has any policy live. No live table has policies with RLS off.
- **Likely cause (inferred, consistent with every observation; there are no logs from the time).** The
  `init.sql` of 2026-02-13 (`a1eaa469`) created these tables and their indexes with no RLS. The migration
  runner's first demo pass recorded `009_social_graph.sql` as applied at 2026-02-14 04:55:40. Its `run_psql`
  then had no `ON_ERROR_STOP` (`git show a1eaa469:scripts/apply-migrations.sh`, lines 32-38), and 009 carries its own top-level
  `BEGIN;`/`COMMIT;`. Its `CREATE INDEX idx_invitations_inviter` has no `IF NOT EXISTS`, so it would fail on
  the existing index and abort the transaction. The file's own `COMMIT` then rolls the whole body back, and the
  runner's ledger insert after it commits alone, as `docs/gotchas/migration-appliers-disagree-on-transaction-wrapping.md` describes.
  Result: 009 is in the ledger, but its RLS and policies never applied.
- **Impact today: none observable.** Every service session connects as `karmyq_prod`, which is superuser with
  `bypassrls` (6 sessions from 5 client addresses), so RLS is enforced on no table for app traffic on the demo
  ([gotcha](gotchas/database-roles-bypass-rls-so-rls-is-not-an-isolation-proof.md)). The invitation queries carry explicit
  predicates: by code (`services/social-graph-service/src/index.ts:82`,
  `src/services/invitationAcceptance.ts:87`) or by inviter/invitee plus community (`src/routes/invitations.ts:95`, `:111`).
- **Latent trap.** Restoring 009's policies as written would break invitations under any role RLS applies to.
  Preview runs with no user context, and `current_setting('app.current_user_id')` without `missing_ok` raises.
  The select policy only shows invitations in communities the caller already belongs to, which hides an
  invitee's own invitation from acceptance. `src/services/pathComputation.ts:362` reads the whole invitation graph.
- **Wider risk, not checked.** Other migrations ledgered in the same 2026-02-14 first pass that carry their own
  `BEGIN`/`COMMIT` could also be recorded but not applied. A schema-only diff of live against `init.sql`
  would find any.

**Recommendation (not done).** Do not enable RLS on live as a one-off. Decide these tables' policy design
together with moving services off a superuser role, then repair through a migration. Add a live schema drift
check so a ledgered-but-unapplied migration is caught.

---

## BUG-113 · [2026-12-03] · fixed in Sprint 153 (ADR-111), deployed 2026-12-13 (#355, v11.127.0) · low severity

Maintainer decision: defer the member-state "Sign in again" gap from Sprint 148 / PR #345.
After a lost acceptance response, the full membership read can confirm membership and set
`recovery='member'` (`apps/frontend/src/pages/invite/[code].tsx:138`), while `confirmed` remains null:
only the successful acceptance response sets it at line 180. The sign-in link at line 367 therefore
still returns to `/invite/<code>`, despite membership being confirmed; the joining guide's general
confirmed-join wording does not cover this remaining state accurately.

Proposed fix: `(confirmed || recovery === 'member') ? '/login' : signInHref`, plus a regression test
for that state. This is recorded as a known low-severity limitation, not fixed or tested as resolved
in this PR. The confirmed-acceptance refresh-state fix remains in place.

**Fixed (Sprint 153):** "Sign in again" goes to `/login` once membership is confirmed by either the acceptance
response or the membership read. Test: `apps/frontend/tests/regression/sprint-153-bug-113-invite.test.tsx`.

---

## BUG-114 · [2026-12-03] · FIXED in v11.122.0 (#347, `f32086f3`), deploy-verified 2026-12-04

**CI deploys cannot roll back code.** The "Pre-deploy cleanup" step (`.github/workflows/ci.yml:448-449`) runs
`git reset --hard origin/master` on the demo host before `scripts/deploy.sh:62` records `PREVIOUS_COMMIT`. So the
rollback point is always the commit being deployed. The deploy log for `89f3595d` shows
`Current commit: 89f3595d (rollback point)` at line 291 (CI/CD run 47163456584, attempt 2).
`deploy.sh` has only one rollback, at `:157-161` on migration failure, and it checks out that same commit. A failed
health check has no rollback path at all. `CLAUDE.md` ("rollback on failure") and `ci.yml:525` ("Auto-rollback
capability") both claim auto-rollback.

**Fix (Sprint 149 PR A):** the honest fix, not a new rollback. CI's "Pre-deploy cleanup" step writes the host's HEAD to
`~/.karmyq-deploy-rollback-point` before `git fetch`/`reset`, and aborts the reset if it cannot; `scripts/lib/deploy-rollback-point.sh`
`read_rollback_point` exports it as `DEPLOY_ROLLBACK_POINT` (surviving `deploy.sh`'s re-exec); `deploy.sh` logs
`Rollback point: <sha>` (the commit the host was on before the run: the last commit checked out, which may be a deploy that failed). On migration failure `deploy.sh` no longer checks anything out and says no automatic rollback
ran. `CLAUDE.md`, `ci.yml` and `docs/GITHUB_ACTIONS_SETUP.md` no longer claim auto-rollback. To restore, revert the
merge on master through a PR. **Deploy proof to collect after the merge deploy:** the deploy log shows
`Rollback point: <sha>` with the previous master commit (not the merge commit). **Deploy proof (2026-12-04, CI/CD run 47413018980 attempt 2):** the log reads `Rollback point: d800110c`, the previous master, while `HEAD is now at f32086f3`.

---

## BUG-115 · [2026-12-03] · FIXED in v11.122.0 (#347, `f32086f3`), deploy-verified 2026-12-04

**Relative doc links 404 on the landing site.** ADRs, concept pages, guides, service `CONTEXT.md` and
`docs/ARCHITECTURE.md` are written with GitHub-style relative links (`ADR-083-….md`, `../adr/…`,
`../../services/…`). `MarkdownContent.tsx` (react-markdown, no link handling) rendered them as raw relative hrefs,
so from `/docs/concepts/adr-063-…` the link resolved to `/docs/concepts/ADR-083-….md`, a 404. Counts before the fix
(relative link targets in generated `content` fields): 178 in concepts/ADRs, 11 in guides, 38 in service docs.
The bug predates Sprint 149; the plain-words sections made it visible because they must link the amending ADR.

**Layer:** the generator, which knows the source path and the file system; the page is a dumb renderer. Fix:
`rewriteDocLinks` + `buildDocRoutes` in `scripts/generate-docs.ts`, applied to every emitted markdown field (service
docs, architecture, ADR `plain`/`builders`/`content`, concept pages, guides). Published targets map to site routes;
everything else maps to a GitHub blob URL; code fences and spans are untouched. Test:
`apps/landing/tests/regression/sprint-149-doc-links.test.ts` (unit rule + every real source through the real renderer: all ADRs, guides, concept pages, service CONTEXT files and ARCHITECTURE; an exact per-kind source count guards against a loop that silently iterates nothing).

**Fix round 1.** Bare site-slug links (`[x](provider-mode)`, `(adr-043-three-score-model)`, 11 in the real sources) now map
to `/docs/guides/<slug>` or `/docs/concepts/<slug>`.

**Residual (not fixed by PR A):** 40 known dead links remain in the source docs (pre-existing authoring errors: targets
that do not exist in the repo; ADR-029's link to `CLAUDE.md` is the 40th, dead because git tracks `claude.md` and
GitHub paths are case-sensitive, which only Linux CI saw until the gate switched to git's tracked paths; the guide's `/about/memory` is now an absolute `https://karmyq.com/about/memory` link). They are
inventoried in `apps/landing/tests/regression/fixtures/sprint-149-known-dead-doc-links.json`; the real-file test requires the
dead set to equal that fixture exactly, so a new dead link fails and a fixed one forces its entry out.

**Deploy proof to collect after the merge deploy:** the live karmyq.org/karmyq.com ADR-063 page's ADR-083 link
resolves (200). **Deploy proof (2026-12-04):** `https://karmyq.org/docs/concepts/adr-063-canonical-trust-metric-and-unified-graph/` (200) links `/docs/concepts/adr-083-contextual-belonging-graph-rendering`, which returns 200 with the ADR-083 page (plain words first, *For builders* closed). The known-dead inventory holds 40 links.

---

## BUG-116 · [2026-12-11] · open, logged by Sprint 152, not scheduled · **proposed severity: MEDIUM** (proposed, maintainer to confirm)

**Area:** security

**ADR-003 and the module notes said the database isolates communities; it does not.** Found by the 2026-12-11 ADR
accuracy audit (`docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`, section 2) and logged by Sprint 152.

- **The record's claim:** [ADR-003](adr/ADR-003-multi-tenant-rls.md) chose row-level security so that the database
  hides other communities' rows, and rejected app-only filtering as too risky. `claude.md` (*Database*) and
  `infrastructure/claude.md` (*Key Tables*) said a query that skips `setDbContext` "sees nothing rather than erroring".
- **The code at `a39ae1f`:** `infrastructure/postgres/init.sql` creates 26 policies and enables RLS, but has no
  `FORCE ROW LEVEL SECURITY` (0 matches). Services connect as the database's bootstrap superuser (`karmyq_user` in
  `infrastructure/docker/docker-compose.yml:9`, `:86`; the live demo measured `rolsuper` and `rolbypassrls` true, per
  the gotcha below), and superusers bypass RLS. `dbContextMiddleware` sets `set_config(..., true)` through a separate
  `pool.query` outside a transaction (`packages/shared/middleware/dbContext.ts:32-37`), so the setting reaches no later
  query. A query without a community filter therefore sees every community's rows.
- **Why it matters:** the docs told builders the database was a second guard. Isolation today comes only from the
  `WHERE community_id = …` clauses in application code, the alternative ADR-003 rejected. A missing clause leaks data
  with no database backstop. Related: BUG-055 above (fixed; its notes record the same owner and no-FORCE facts)
  and the gotcha `docs/gotchas/database-roles-bypass-rls-so-rls-is-not-an-isolation-proof.md`.
- **Sprint 152 PR A** corrected the wording in ADR-003, `claude.md`, `infrastructure/claude.md`,
  `docs/ARCHITECTURE.md` and `tests/README.md`. It changes no code.
  Making RLS a real guard (a non-owner role subject to RLS, `FORCE ROW LEVEL SECURITY`, and context set on the
  checked-out client inside a transaction) is a separate decision for the maintainer.

---

## BUG-117 · [2026-12-11] · fixed in Sprint 153 (ADR-111), deployed 2026-12-13 (#355, v11.127.0) · **proposed severity: MEDIUM** (proposed, maintainer to confirm)

**Area:** community

**Any signed-in user, member or not, can see who invited each member of a community, though ADR-019 says who vouched
for you stays private.** Found by the 2026-12-11 ADR accuracy audit (section 2) and logged by Sprint 152. The audit
said "every member"; the Sprint 152 PR A review (Codex) found that non-members get it too.

- **The record's claim:** [ADR-019](adr/ADR-019-referral-chain-trust.md) says members see that you were referred, "not
  by whom, unless you choose to share", and that your voucher's identity stays hidden "unless they choose to reveal".
- **The code at `a39ae1f`:** `GET /communities/:communityId/members` is mounted behind `authMiddleware` and
  `optionalTenantMiddleware`, which lets a non-member through (`services/community-service/src/index.ts:132-138`;
  `packages/shared/middleware/tenant.ts:118-123`). The route checks the caller's live role only for non-active lists;
  the default active list is returned to any caller, whose live role may be `null`
  (`services/community-service/src/routes/members.ts:43-81`). It selects `m.invited_by` and
  `inviter.name as invited_by_name` (`:55`, `:57`), and `shapeMemberRows` removes only email and join message for
  anyone who is not an admin or the member themself (`services/community-service/src/utils/memberVisibility.ts:26-38`).
  The members tab shows "Invited by {name}" to non-staff viewers
  (`apps/frontend/src/components/community/tabs/ActiveTab.tsx:194-195`). There is no setting to share or hide it. The
  record's referral tables and endpoints were never built.
- **Why it matters:** the record promises a privacy that the product does not give, and the gap reaches anyone with an
  account, not only fellow members. BUG-062's fix still lets any signed-in caller list active members, without emails;
  the inviter link is the part the record says is private. Either the record or the code is wrong;
  the maintainer decides which. The severity was raised from the first draft's LOW because the audience is any
  signed-in user.

**Fixed (Sprint 153):** the maintainer chose the code (D2). The member list answers only live active members; others
get 403 before any row is read. A member's inviter goes only to the member, the community's live admins and the two
parties of the invitation; every member row goes through the shared member allowlist
([ADR-111](adr/ADR-111-member-data-disclosure.md), R1, R2, R4), and ADR-019 is amended to match. Test:
`services/community-service/tests/regression/sprint-153-member-privacy.test.ts`.

---

## BUG-118 · [2026-12-11] · fixed in Sprint 155 (not deployed) · **proposed severity: LOW** (proposed, maintainer to confirm)

**Area:** reputation

**A community's karma and trust half-life settings are saved and shown, but scoring ignores them.** Found by the
2026-12-11 ADR accuracy audit (section 2) and logged by Sprint 152.

- **The records' claim:** [ADR-011](adr/ADR-011-reputation-decay.md) says each community can switch decay on or off and
  change the half-life. [ADR-044](adr/ADR-044-community-trust-questionnaire.md)'s question "How long should acts
  be remembered?" sets `karma_decay_half_life_days` and `trust_decay_half_life_days` from the answer.
- **The code at `a39ae1f`:** karma decay is a fixed six-month half-life
  (`services/reputation-service/src/services/karmaService.ts:102`, `:151`), and feedback weighting defaults to six
  months (`services/reputation-service/src/database/feedbackDb.ts:14`). The stored columns
  (`infrastructure/postgres/init.sql:1121`, `:1124`) are read by no scoring code; the cleanup service reads a
  different setting only for a log report (`services/cleanup-service/src/jobs/reputationDecayJob.ts:86`). The
  community page still shows "{n} day half-life" from the setting
  (`apps/frontend/src/components/community/tabs/ProfileTab.tsx:259-262`).
- **Why it matters:** an admin who picks a 30-day memory sees it confirmed on the page, while members' karma still
  fades over six months.

---

## BUG-119 · [2026-12-11] · fixed in Sprint 155 (not deployed) · **proposed severity: LOW** (proposed, maintainer to confirm)

**Sprint 155 fix:** Fusion carries the consolidated bond forward (D8); existing fusions are not repaired.

**Area:** community

**After a fusion, a carried bond loses its 70% weight on the next interaction.** Found by the 2026-12-11 ADR accuracy
audit (section 2) and logged by Sprint 152.

- **The record's claim:** [ADR-058](adr/ADR-058-fusion-mechanism.md) says trust between members carries into the
  merged community at 70% of its weight.
- **The code at `a39ae1f`:** fusion copies each bond with `raw_weight × 0.70`, `last_interaction_at = NOW()` and zero
  interaction counts, and `ON CONFLICT DO NOTHING` keeps only the first copy when a pair had a bond in both
  communities (`services/community-service/src/services/fusionService.ts:3`, `:112-120`). The next interaction
  recomputes `raw_weight` from the counts alone (`services/social-graph-service/src/database/trustEdgeDb.ts:132-135`,
  `:141-145`), so the carried weight is replaced. Resetting `last_interaction_at` also restarts the bond's decay.
  Present since `06ac3785` (Sprint 70).
- **Why it matters:** merged communities lose the trust history the record says they keep, after one interaction.

---

## BUG-120 · [2026-12-12] · fixed in Sprint 153 (ADR-111), deployed 2026-12-13 (#355, v11.127.0) · **security (severity not yet triaged)**

**Area:** community

**A norm named its proposer and approvers to readers outside the community.** Found by the Sprint 153 read sweep.

**Fixed (Sprint 153):** norm text, status and approval count stay open; the proposer and approvers go to live active members only (R1). Test: `services/community-service/tests/regression/sprint-153-community-reads.test.ts` (norms).

---

## BUG-121 · [2026-12-12] · fixed in Sprint 153 (ADR-111), deployed 2026-12-13 (#355, v11.127.0) · **security (severity not yet triaged)**

**Area:** community

**Community links and fusion proposals named the admins behind them to readers who were not admins of either community.** Found by the Sprint 153 read sweep.

**Fixed (Sprint 153):** those people fields go only to a live admin of either party community, in reads and in write responses. Test: `services/community-service/tests/regression/sprint-153-community-reads.test.ts` (links, fusion proposal detail).

---

## BUG-122 · [2026-12-12] · fixed in Sprint 153 (ADR-111), deployed 2026-12-13 (#355, v11.127.0) · **security (severity not yet triaged)**

**Area:** community

**Creating a community whose name matched a private one pointed at that community together with its creator.** Found by the Sprint 153 read sweep.

**Fixed (Sprint 153):** the pointer names the community and leaves out its creator unless the caller is a live member (R1). Test: `services/community-service/tests/regression/sprint-153-community-reads.test.ts` (create that matches a private community).

---

## BUG-123 · [2026-12-12] · fixed in Sprint 153 (ADR-111), deployed 2026-12-13 (#355, v11.127.0) · **security (severity not yet triaged)**

**Area:** community

**The staff member update answered with the whole member row, whatever the caller was allowed to see.** Found by the Sprint 153 read sweep.

**Fixed (Sprint 153):** the response is cut to the caller's audience by the shared member allowlist (R2). Test: `services/community-service/tests/regression/sprint-153-community-reads.test.ts` (staff member update response).

---

## BUG-124 · [2026-12-12] · fixed in Sprint 153 (ADR-111), deployed 2026-12-13 (#355, v11.127.0) · **security (severity not yet triaged)**

**Area:** community

**Community detail and the community list carried creator fields and member rows for any signed-in caller.** Found by the Sprint 153 read sweep.

**Fixed (Sprint 153):** community fields and counts stay open; creator fields and member rows follow the caller's live standing (R1). Test: `services/community-service/tests/regression/sprint-153-member-privacy.test.ts` (detail, list).

---

## BUG-125 · [2026-12-12] · fixed in Sprint 153 (ADR-111), deployed 2026-12-13 (#355, v11.127.0) · **security (severity not yet triaged)**

**Area:** messaging

**Conversation reads and writes did not check that the caller was one of the conversation's two parties.** Found by the Sprint 153 read sweep.

**Fixed (Sprint 153):** every read, write and socket join requires the caller to be a party of the conversation's match, read from the match; create takes the parties from the match; the participant list carries the two parties only, with email on the caller's own entry (R4). Test: `services/messaging-service/tests/regression/sprint-153-conversation-parties.test.ts`, `sprint-153-participant-allowlist.test.ts`.

---

## BUG-126 · [2026-12-12] · fixed in Sprint 153 (ADR-111), deployed 2026-12-13 (#355, v11.127.0) · **security (severity not yet triaged)**

**Area:** cleanup

**Cleanup job routes accepted callers who were not platform admins.** Found by the Sprint 153 read sweep.

**Fixed (Sprint 153):** they require a live platform admin, read at request time. Test: `services/cleanup-service/tests/regression/sprint-153-platform-admin-jobs.test.ts`.

---

## BUG-127 · [2026-12-12] · fixed in Sprint 153 (ADR-111), deployed 2026-12-13 (#355, v11.127.0) · **security (severity not yet triaged)**

**Area:** request

**Joining a collective request yourself could set a role other than member.** Found by the Sprint 153 read sweep.

**Fixed (Sprint 153):** a self-join is always as a member. Test: `services/request-service/tests/regression/sprint-153-collective-self-join.test.ts`.

---

## BUG-128 · [2026-12-12] · fixed in Sprint 153 (ADR-111), deployed 2026-12-13 (#355, v11.127.0) · **security (severity not yet triaged)**

**Area:** social-graph

**Trust graphs and relationship memory could include people who were no longer active members of the community a tie belongs to; an unused network route did not check membership.** Found by the Sprint 153 read sweep.

**Fixed (Sprint 153):** the community graph, the neighbourhood walk and relationship memory keep only active members of each tie's community, and go out through the shared allowlists (R1, R4, P7); the unused route is removed. Test: `services/social-graph-service/tests/regression/sprint-153-graph-membership.test.ts`.

---

## BUG-129 · [2026-12-12] · fixed in Sprint 153 (ADR-111), deployed 2026-12-13 (#355, v11.127.0) · **security (severity not yet triaged)**

**Area:** social-graph

**Relationship context listed communities the viewer was not in.** Found by the Sprint 153 read sweep.

**Fixed (Sprint 153):** it lists only communities the viewer is an active member of (R1). Test: `services/social-graph-service/tests/regression/sprint-153-graph-membership.test.ts` (relationship-context community lists).

---

## BUG-130 · [2026-12-12] · fixed in Sprint 153 (ADR-111), deployed 2026-12-13 (#355, v11.127.0) · **security (severity not yet triaged)**

**Area:** request

**The feed could return requests the caller was not allowed to read.** Found by the Sprint 153 read sweep.

**Fixed (Sprint 153):** it returns only open, unexpired requests the caller may read, from communities the caller is active in; each card goes through the request-card allowlist (R1, P6). Test: `services/request-service/tests/regression/sprint-153-request-reads.test.ts` (feed request read).

---

## BUG-131 · [2026-12-12] · fixed in Sprint 153 (ADR-111), deployed 2026-12-13 (#355, v11.127.0) · **security (severity not yet triaged)**

**Area:** request

**Curated community stories named a helper who was no longer an active member.** Found by the Sprint 153 read sweep.

**Fixed (Sprint 153):** a helper is named only while an active member (R1). Test: `services/request-service/tests/regression/sprint-153-request-reads.test.ts` (community stories).

---

## BUG-132 · [2026-12-12] · fixed in Sprint 153 (ADR-111), deployed 2026-12-13 (#355, v11.127.0) · **security (severity not yet triaged)**

**Area:** request

**The dibs suggestion could draw candidates from communities the requester was not active in, and carried a connection path.** Found by the Sprint 153 read sweep.

**Fixed (Sprint 153):** candidates and the nominee check use only the request's communities the requester is active in; the suggestion makes no path call and its path is always empty (R1, P4). Test: `services/request-service/tests/regression/sprint-153-request-reads.test.ts` (dibs candidate).

---

## BUG-133 · [2026-12-12] · fixed in Sprint 153 (ADR-111), deployed 2026-12-13 (#355, v11.127.0) · **security (severity not yet triaged)**

**Area:** social-graph

**Connection paths and trust cards could be read for any pair of members, with no reason to see them.** Found by the Sprint 153 read sweep.

**Fixed (Sprint 153):** they are shown only where the viewer meets the person: the parties of a match or provider offer, the requester of an open request the viewer may read, and the owner of a provider profile. Anything else gets the no-path response. The path routes are service-to-service only (R3, P3). Test: `services/social-graph-service/tests/regression/sprint-153-internal-paths.test.ts`, `services/request-service/tests/regression/sprint-153-path-context.test.ts`.

---

## BUG-134 · [2026-12-15] · fixed in Sprint 162

karmyq.org landing header: the "Karmyq" logo wordmark overlaps the "Story" nav link, and nav items and CTAs wrap onto two lines ("How it works", "Explore the live demo", "Join the Platform", "Join the Founding Circle") at a ~1700px-wide viewport. Seen in a screenshot from the maintainer.

**Still there, and at every width (Sprint 162):** with the site's own fonts (Inter 500 at 14 px, Fraunces 600 at 24 px, measured from the font files), the row needs 1166 px on one line. Its container, `max-w-6xl` less padding, gave it 1056 px at most, however wide the window.

**Fixed (Sprint 162):** the container is `max-w-7xl`, the gaps are tighter (the row now needs 1110 px), labels do not wrap and the wordmark does not shrink. Below 1280 px the menu button takes over; it used to start below 768 px. Test: `tests/regression/sprint-162-landing-rendered.test.ts` opens the built site in a browser in CI's landing job and checks each item's lines, position and gap at 1280, 1440 and 1920 px with a scrollbar, and the menu at 1279, 768 and 390 px.

---

## BUG-135 · [2026-12-15] · fixed in Sprint 162 · Settings form shows unsaved TTL controls

The Settings form historically sent `match_ttl_days` and `session_ttl_days`, but the settings PATCH handler never persisted them. Sprint 155 leaves the controls alone; changes still do not save.

**Fixed (Sprint 162):** the two fields, their defaults and their place in the save request are gone; Settings shows only what it can save. No retention rule was added or changed. Test: `apps/frontend/tests/regression/sprint-155-decay-settings.test.tsx`.

## BUG-136 · [2026-12-15] · fixed in Sprint 162 · Config copy selects a missing column

The config copy-from handler in `services/community-service/src/routes/config.ts` selects `c.visibility_mode` from `communities.communities`, which has no such column, so the copy fails.

**Fixed (Sprint 162):** visibility is read from the source's `community_configs` row. The same people may copy as before: the target's founder while an active member, from a public community or one they are an active member of. `hybrid` is not public here. A target with no config row gets 404, not a false success. Test: `tests/integration/sprint-162-config-copy.integration.test.ts`.

## BUG-137 · [2026-12-15] · open · Some older split children have no live founder

Existing split children keep their recorded founder (D17). The executing admin only joined one child, so the other child's config PUT founder gate can have no eligible caller. Address this with a future founder-succession decision.

## BUG-138 · [2026-12-15] · open · Request wizard offers custom types the route rejects

`RequestWizard.tsx` lists published custom-schema types, but `POST /requests` rejects non-built-in types before applying the community allowlist. Accepting those types belongs to ADR-032 Phase 4, not Sprint 155.

## BUG-139 · [2026-12-16] · fixed in Sprint 156, deployed 2026-12-17 (#360, v11.130.0) · Root tests workspace never type-checks clean

`tsc --noEmit -p tests/tsconfig.json` exits 2 with 66 errors in files no recent sprint touched: Playwright specs under `tests/e2e/` (`tsconfig.json` includes `**/*.ts`) and older `tests/tdd/` files. No CI job type-checks this workspace (`.github/workflows/ci.yml:74-78` covers shared, auth, community, messaging and mobile). So "`tsc` in each changed workspace" can never pass here, and the one local compile check for root integration tests, which cannot run without a database but which ts-jest type-checks strictly in CI, is buried in unrelated errors. Found while resolving Sprint 155 Task 13 (spec correction C5); until fixed, compare errors by file against the branch diff.

**Fixed (Sprint 156, `4b7bb09e`), for the root tests project:** `tests/tsconfig.json` now excludes `e2e/` and `load/`, five `tdd/` files got module scope, and `npm run type-check --workspace=tests` (`tsc --noEmit`) exits 0 locally (checked 2026-12-16). CI's lint job runs that step (`.github/workflows/ci.yml:79`), and `tests/regression/sprint-122-ci-type-check-gate.test.ts` lists the workspace. `e2e/` and `load/` each got their own `tsconfig.json` and type-check clean locally; CI does not run them (BUG-144). The never-run `schema-management.spec.ts` that caused part of the noise was retired (BUG-143).

## BUG-140 · [2026-12-16] · fixed in Sprint 156, deployed 2026-12-17 (#360, v11.130.0) · Pre-push TDD phase runs a destructive reset against the default dev database

`.husky/pre-push:93` runs every workspace's TDD tier on every push, whatever the database settings. Root `tests/tdd/sprint-117-demo-reset.integration.test.ts` calls `executeReset({ apply: true })` (`:357`) with the reset's fingerprint, backup and lock stubbed (`:65-67`). Its database is `tests/setup.ts:54`'s default, `localhost:5432/karmyq_db`, the local development database of `.env.example:10`. `setup.ts` sets it before the test file loads, so the file's own default (`:44`), the disposable compose database on port 5433, is never used; and `setup.ts:12-13` would first load a `DATABASE_URL` from `.env.demo` or `.env.production`. On a machine with the local development stack running, a push would run the curated reset's destructive path against that database. Inferred from the code, not reproduced: nothing listens on 5432 on the Windows box, where all 22 kept hook logs show the file refused at its first read. The community, request and social-graph TDD tiers also connect to 5432 by default. Found while resolving Sprint 155 Task 13 (spec correction C7).

**Fixed (Sprint 156, `f5f6201e`, `ba7e440f`):** the reset suite moved to `tests/destructive/`, which default Jest ignores. Only `tests/jest.destructive.config.js` selects it, through `npm run test:destructive`. The suite needs `KARMYQ_RESET_TEST_DATABASE_URL` plus a nonce that matches a marker table the script writes into the disposable Compose database, read read-only before any write. It never falls back to `DATABASE_URL`. The 14 other DB-dependent WIP suites (nine write, four only read, one never initialises its pool) moved to `tests/db-wip/` in their services, behind the same marker guard (PR #360 review round 1). CI runs the reset as the last integration step. See ADR-029's Sprint 156 amendment and `docs/gotchas/reset-tests-require-disposable-db-marker.md`. Not covered here: the live demo reset has its own, environment-only guard (BUG-145).

## BUG-141 · [2026-12-16] · fixed in Sprint 156 (mitigated), deployed 2026-12-17 (#360, v11.130.0) · Landing docs-generation cleanup fails on Windows with EPERM

In the pre-push hook at `86e0535d` (Sprint 155), `fs.rmSync(guard, { recursive: true, force: true })` at `apps/landing/tests/regression/docs-generation.test.ts:86` failed with `EPERM, Permission denied` on its scratch directory `apps/landing/tests/.outdir-guard-*`. The blocking landing test failed, the push failed, and the directory was left behind. The same test passed in the forced suite at the same SHA just before, and again on retry. Seen once, on the Windows box.

**Fixed (mitigated) in Sprint 156 (`93d9a769`, `1495e34a`):** the test's two cleanup sites now use `removeDir` (recursive `rmSync` with `maxRetries: 5`, `retryDelay: 100`). If the body failed and cleanup also fails, the original error is rethrown with the cleanup failure added to its message and stack, so Jest shows both. A cleanup-only failure now fails the test. The EPERM is intermittent, so five green Windows runs do not prove it is gone. This closes it as mitigated: a bounded retry, and a persistent failure is now visible.

## BUG-142 · [2026-12-16] · open · No repo-wide check for untyped PostgreSQL COALESCE binds

PostgreSQL resolves an all-parameter COALESCE to text when no argument has a declared type. Sprint 155 fixed the decay settings upsert and checks its casts, but future SQL can repeat the mistake. Add a repository-wide gate with typed and uncast examples. Logged from PR #358 round 2 (N1).

## BUG-143 · [2026-12-16] · retired in Sprint 156 (not fixed) · Admin schema-management e2e spec never ran

`tests/e2e/admin/schema-management.spec.ts` imported `./fixtures/auth`, a file that was never committed (introduced in `e15ef5fc`). The spec also sat outside Playwright's `testDir` (`./tests`, `tests/e2e/playwright.config.ts:13`), so no run ever reached it. ADR-105 listed it as needing a platform-admin fixture.

**Retired, not fixed (Sprint 156, D1, `4b7bb09e`):** the maintainer chose to delete the spec instead of adding a fixture. The behavior it described has no replacement test; a future admin e2e test starts fresh. **Orphan sweep (2026-12-16):** `git grep` for `schema-management.spec` and `e2e/admin` across tracked files, excluding generated landing docs, finds only dated records (earlier specs, plans, the sprint 141/142/155 handoffs in the archive, this sprint's own spec and plan) and ADR-105's consequence line, which now carries a dated retirement note. The generated landing copy of ADR-105 changes by regeneration, not by hand.

## BUG-144 · [2026-12-16] · open · E2E and load projects are not type-checked in CI

`tests/e2e` and `tests/load` have their own `tsconfig.json` and type-check clean locally (`tests/claude.md`), but no CI step runs them. Doing so needs an install of each project, and `ci.yml` has none. The maintainer deferred an audited `npm ci --ignore-scripts` install on 2026-12-16. Follow-up only: nothing implemented in Sprint 156.

## BUG-145 · [2026-12-16] · open · The live demo reset guard is environment-only

Sprint 156 made the test-suite reset prove its target with a provisioned marker. The live (demo) reset still decides by environment (`DEMO_RESET_MARKER` and related settings), not by a marker row provisioned in the target database. A mis-set environment variable can point it at the wrong database. Follow-up only: not part of Sprint 156, and the tests-side marker must stay out of the migrations and `init.sql`, so a live marker needs its own design.

## BUG-146 · [2026-12-16] · open · test.yml integration step cannot fail the workflow

`.github/workflows/test.yml:75` runs `npm run test:integration || echo "No integration tests configured"`, so a failing integration run passes that step (the lint steps at `:62` and `:103` fail open the same way). `ci.yml` is the blocking gate, which limits the harm, but `test.yml` shows green for a red integration run. Follow-up only: logged by Sprint 156, not changed.

## BUG-147 · [2026-12-16] · open · Other routes still reach a developer database with DATABASE_URL set

Found by the Sprint 156 final review (same mechanism as BUG-140). Three routes. The first two were not introduced by Sprint 156 and are not closed by it (follow-up only). The third is new in Sprint 156 and was closed in the same PR (review round 1).

- **Root tests workspace, non-routine runs.** `tests` watch, coverage and a bare `cd tests && npx jest` discover every `integration/*.integration.test.ts` (`tests/jest.config.js:6`, `testMatch: ['**/*.test.ts']`, only `destructive/` ignored at `:8`). `tests/setup.ts:54` sets `DATABASE_URL` to the dev database (`localhost:5432/karmyq_db`) before each file's own 5433 fallback (for example `tests/integration/auth-flow.integration.test.ts:19-20`) is read, so fixture-writing suites run against the dev database.
- **Cleanup and request services, direct `npm test`.** With `DATABASE_URL` set, `cd services/cleanup-service && npm test` runs the global `forgetExchangeContent()` (`services/cleanup-service/src/jobs/memoryRetentionJob.ts:62`) through the regression suite `sprint-90-forgetting-integration` (gated on `DATABASE_URL` at `:22`). That job is global: it updates every aged completed request and its messages, and deletes expired requests past their window, in every community. The request-service suite `sprint-90-retention-policy` (`:79`) is gated the same way; it writes and then deletes its own fixture users, community and requests in the target database. Under Turbo this is safe only because Turbo's strict env mode strips `DATABASE_URL` from the task (`turbo.json` lists no pass-through).
- **Explicit `npm run test:db-wip` had no target guard. Closed in Sprint 156 (PR #360 review round 1):** `test:db-wip` now runs `scripts/run-db-wip-tests.sh`, which provisions the reset suite's marker in the Compose database, and each `jest.db-wip.config.js` runs `tests/destructive/setup.ts` as its first setup file, so a run without a matching marker is refused before any suite or service module loads and `DATABASE_URL`/`DB_*` from the shell are never a target (`tests/regression/sprint-156-reset-isolation.test.ts`, "refuses an unprovisioned target"). As found: in community-, social-graph- and request-service the script ran `jest.db-wip.config.js` (comment at `:3` only asked for a disposable `DATABASE_URL`). Nothing enforced it: the suites write through the service pool to whatever `DATABASE_URL` the shell carries (community `src/database/db.ts:10`, request `src/database/db.ts:10`, social-graph `src/config/database.ts:4-6`), and social-graph falls back to `DB_*` when it is unset (`src/config/database.ts:9-14`), and four files fall back to the dev database at `localhost:5432` (`services/community-service/tests/db-wip/sprint-67-governance.test.ts:7`, `services/social-graph-service/tests/db-wip/sprint-66-trust-graph-visualization.test.ts:7`, `sprint-67-ego-network.test.ts:7`, `sprint-68-halflife.test.ts:7`). The docs named the disposable target but nothing checked it. The fix is the `setupFiles` guard this entry proposed, reusing `tests/destructive/setup.ts` itself rather than a copy. Review round 2 found that the runner still forwarded every argument to Jest, whose CLI accepts `--setupFiles`, `-c` and `--projects`. Any of them could drop the guard while the shell's `DATABASE_URL` stayed in place. The runner now passes only filtering and reporting arguments, refuses the rest before provisioning, and unsets `DATABASE_URL`/`DB_*` (`sprint-156-reset-isolation`, "passes only allowlisted Jest arguments"). A hand-typed `npx jest --config jest.db-wip.config.js --setupFiles ...` bypasses the runner by choice and stays a direct run, like the routes above.

## BUG-148 · [2026-12-16] · open · Archived handoffs keep relative links from their old location

`.claude/handoff/README.md` archives a handoff with a plain `mv` into `archive/`, one directory deeper. Links written for the old location break: `../../docs/...` needs one more `../`, and `archive/<file>` becomes a plain `<file>`. Found by Codex in PR #360 review round 1 (the Sprint 155 record, fixed in that PR). A sweep on 2026-12-16 found 124 broken relative links in 23 older archives, all already on master. Sprint 156 adds the rewrite step to the README's archiving section. Follow-up: a check over archived handoffs and a one-time repair of the 23 files.

## BUG-149 · [2026-12-29] · fixed in Sprint 163, deployed 2026-12-30 (#379, v11.133.9) · Anyone can read any community's configuration

`GET /communities/:id/config` (`services/community-service/src/routes/config.ts:25`) answers without a sign-in and for every visibility mode, so the settings of a private community (visibility, member cap, karma and trust numbers, enabled request types) can be read by anyone who has its id. It returns no names or member data. Fixing BUG-136 did not change this: the copy route checks access, the read route does not. The maintainer decides whether a configuration is public by design or should follow the community's visibility. Found while planning Sprint 162; not in its scope.

**Decision and fix (Sprint 163):** only active members read it. The route answers 401 signed out, 403 to anyone who is not an active member now (a pending applicant and a founder who left included) and 404 when there is no config row. The open Thriving Communities listing stays, for public and hybrid communities. The same sweep found that `GET /communities/:id` told non-members about a split or fusion under way; those are now for members too (ADR-111). Tests: `tests/integration/sprint-163-community-admission.integration.test.ts`.

## BUG-150 · [2026-12-29] · open, needs a decision · The public site says help between neighbors carries no star ratings, but the app asks for one

After an exchange, the request page asks "Rate this exchange" with five stars (`apps/frontend/src/components/RatingPrompt.tsx`), sent as private feedback that feeds the trust score (`POST /reputation/feedback`). karmyq.org's "How it works" says there are "no star ratings on the help neighbors give each other" (`apps/landing/src/lib/landingContent.ts`). Nobody else sees the stars, so the sentence is right about what is shown and wrong about what is asked. "No public star ratings" would match both. Found while choosing screenshots in Sprint 162, which leaves that screen off the site; the wording is the maintainer's.

## BUG-151 · [2026-12-29] · fixed in Sprint 163 · Fusion hides its buttons after a failed step

In Stewardship → Fusion, a failed load, vote or merge replaces the whole panel with the error (`apps/frontend/src/components/community/tabs/FusionTab.tsx`, `if (error)`), so the member has to leave the section to try again. Split had the same fault; Sprint 162 fixed it there and left Fusion alone, which is outside its scope. Fusion also lets two of its steps run at once and shows whichever load answers last, which Split no longer does (`useExclusiveWrite`, `docs/gotchas/page-state-outlives-the-community-it-was-loaded-for.md`).

**Fixed (Sprint 163):** the Fusion panel follows Split's: a failed load, answer, vote or merge is said beside the buttons, which stay and can be tried again; one step runs at a time and waits for the reread detail; an answer for an earlier proposal, community or account is dropped. Test: `apps/frontend/tests/regression/sprint-163-vote-panels.test.tsx`.

## BUG-152 · [2026-12-29] · partly fixed in Sprint 163, deployed 2026-12-30 (#379, v11.133.9); PR B finishes it · Several community rules can be set but nothing applies them

Settings, the configuration editor and the templates offer a member cap, join approval, request approval, a karma lockout for new members and responses from outside. They are saved in `communities.community_configs`, but no service reads them when someone joins, posts or answers: joining goes by `communities.access_type` and the size limit by `communities.max_members` (`services/community-service/src/routes/members.ts:125`), both set when the community is created. Visibility decides only whether the configuration is listed on Thriving Communities and who may copy it. `docs/guides/admin-community-guide.md` describes these rules as if they applied. Found while checking what a configuration copy changes (Sprint 162), whose own wording now says that access stays as it is. The maintainer decides whether to apply each rule or to stop offering it.

**Decision and first part (Sprint 163 PR A):** join approval and the member cap work. The community row holds both, the founder changes them in Settings, and every way in reads them under one lock (ADR-030, ADR-106). The settings that nothing applies are withdrawn: request approval, the karma lockout, responses from outside, and also the base karma pool, the longest trust path and joining as an interaction. A stops offering them on the create, Settings and public-configuration screens, in the templates and in the setup questions; the question about reviewing requests is no longer asked. PR B removes the code left behind them, corrects the remaining guides and adds a permanent check on what may be offered. Still open until B merges.

## BUG-153 · [2026-12-29] · fixed in Sprint 163 · A split or merge vote has a closing date that nothing applies

Opening a vote sets `voting_ends_at` seven days ahead, and the page and the notification say when voting closes, but no code reads the date: votes are accepted after it, and a vote that never reaches its quorum and majority stays open for good, which also blocks a new proposal for that community (`docs/guides/community-fission.md` says a later version will reject it; `services/community-service/src/routes/splits.ts`, `routes/fusions.ts`). The maintainer decides what happens on the day: close as rejected, extend, or let the organizer close it. Separately, a merge vote (`routes/fusions.ts`, `POST .../vote`) still checks that voting is open before it records the vote, not together with it, so one that crosses the approval is counted late. Sprint 162 fixed that for splits (`inPhase` in `src/database/splitsDb.ts`) and left Fusion alone, as in BUG-151.

**Fixed (Sprint 163):** a proposal that has not passed by its date is rejected, and a new one can be proposed (plan decision D6). `services/community-service/src/database/voting.ts` closes it under the proposal's lock, by the database's clock read after the lock, whenever a read, a vote or a new proposal meets it; a sweep every five minutes closes the rest. A late vote answers 422 `VOTING_CLOSED`. Every fusion step now runs in one transaction (`inFusionPhase`), so a merge vote is counted together with the others. Tests: `tests/integration/sprint-163-votes-that-end.integration.test.ts`, `services/community-service/tests/regression/sprint-163-votes.test.ts`.

## BUG-154 · [2026-12-29] · fixed in Sprint 163 · A trust evolution cycle can write over a setting saved while it ran

The reputation service reads a community's cross-community prior, helper share and path length, works out a nudge and then writes the result (`services/reputation-service/src/services/communityEvolutionService.ts`, `applyCommunityConfigNudge` in `src/database/communityEvolutionDb.ts`). A founder's save between the read and the write is lost for those three values. It needs evolution switched on and a save in the same moment, so it is rare. The fix is the one Sprint 162 gave the configuration save: read the row `FOR UPDATE` in the transaction that writes it (`docs/gotchas/a-check-outside-the-row-lock-lets-writes-cross.md`). Found while sweeping the writers of `communities.community_configs`.

**Fixed (Sprint 163):** the nudge rereads the row `FOR UPDATE`, with the opt-out and the cooldown, in the transaction that writes it and its log. The path length no longer evolves, since no request uses it. Test: `tests/integration/sprint-163-evolution-crossing.integration.test.ts`.

## BUG-155 · [2026-12-30] · open · A split proposal cannot be withdrawn before voting

A split in discussion has no withdrawal action. Its active proposal blocks a replacement even if the proposer made a mistake before voting opened. Sprint 163 records this gap; withdrawal behavior and UI need a later decision and are not part of PR C.

## BUG-156 · [2026-12-31] · open · Merge votes count people in ways the vote rule doesn't describe

Found while fixing BUG-153, and unchanged by it. Someone who belongs to both communities of a merge has one vote, not one in each: `communities.fusion_votes` is unique on proposal and person, so a second vote, cast from the other community, changes the first one's answer and weight and stays under the first community. And a vote stays in the tally after its member leaves, while the member count it is measured against drops, so turnout can pass 100%. A merge is counted when someone votes, not when people leave: if departures alone lift both communities over the thresholds and nobody votes again, the merge is still rejected on its closing date, although the page shows the thresholds as met. (A split measures turnout against the list of members it was proposed with, so departures don't change its total.) The maintainer decides whether a member of both votes twice, and whether a departed member's vote still counts.

## BUG-157 · [2026-12-31] · open · A retried event can notify the same person twice

The event queue runs a failed job again from its start (three attempts, `packages/shared/events/publisher.ts`). Handlers in `services/notification-service/src/events/subscriber.ts` that tell several people stop at the first failure, so the retry repeats the notice for those already told: `request_created` (members and matched providers) and `join_request_created` (admins). Sprint 163 fixed the four vote notices this way, as Sprint 132 did for `match_completed`: a line in `ONCE_PER` (`notificationService.ts`) and a loop that tries everyone. The others need a decision per type on what makes two notices the same one; a second join request after leaving is a new one, for example. Sprint 164 added `match_created`, `match_accepted` and `match_cancelled`, by their match. See `docs/gotchas/a-failed-queue-job-runs-again-from-its-start.md`.

## BUG-158 · [2027-01-02] · fixed in Sprint 164 · No helper was ever reminded that it is time to leave

The reminder job in `services/cleanup-service/src/jobs/matchReminderJob.ts` selected `m.requester_id` and the ask's title from `requests.matches`, which has neither. Every run failed in the database, the job caught the error and logged it, and no `match_reminder` was published. Its unit test answered for the database, so it passed. Found in Sprint 164 PR A while taking the title out of the job's payload.

**Fixed (Sprint 164):** the requester comes from the ask, and the payload holds ids. Test against real SQL: `tests/integration/sprint-164-match-reminder.integration.test.ts`.

## BUG-159 · [2027-01-02] · fixed in Sprint 164 · A refresh token that was used twice never ended the session

ADR-052 says that a used refresh token that comes back revokes every token of that person. The lookup left revoked tokens out, and a used token is always revoked, so the rule was never reached. Two refreshes at the same moment could also both succeed, because the check and the mark were two statements. Found in Sprint 164 PR A while making a password reset end every session.

**Fixed (Sprint 164):** the check and the mark are one statement under the account row's lock, and a token that comes back more than ten seconds after its use ends every session of the account, access tokens included, in every service. Tests: `tests/integration/sprint-164-signing-out.integration.test.ts`.

## BUG-160 · [2027-01-02] · open · The push switch is stored, and nothing reads it

`notifications.global_preferences.push_enabled` and the same column for one event can be set through `PUT /notifications/:userId/preferences`, but `sendPush()` (`services/notification-service/src/lib/expoPush.ts`) and its callers never look at them. A member who switched push off still gets pushes. It has been so since pushes were built. No screen offers the switch. Found by Codex in round 1 of Sprint 164 PR A, because a new sentence in the module notes said otherwise.

**Not fixed in PR A:** its scope is email. Fix direction: read the switch in `sendPush()`'s `load`, held with `holdSwitches`, and decide with the maintainer whether a setting for one event may override the general one, as it does for in-app notices, or not, as for email.
