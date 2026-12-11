# Karmyq ADR accuracy audit

> Checked against `ee0840f4`; Sprint 152 PR A acts on sections 4 and 2 (D2). Later code may differ.

**Date**: 2026-12-11
**Checked against**: `master` at `ee0840f4` (v11.124.0, #350). PR #351 (Sprint 151) read for context only (ADR-109).
**Scope**: all 106 ADRs in `docs/adr/` (001 to 108; there is no 025 or 026).
**Method**: every ADR read in full; each concrete claim (behaviour, files, components, tables, events, numbers,
formulas, status, and the plain-words "Does it still hold?" paragraph) checked against the code, callers, migrations,
`init.sql`, `package.json` and git history. "Dead code" (present but never called) counts as not in effect.
Eight auditors worked in parallel on batches; I spot-checked the highest-impact findings myself (ADR-001, 003, 011,
019, 035). No repo files were changed.

## Headline

- **61 of 106 ADRs have at least one claim that no longer matches the code. 10 more are doubtful. 35 hold.**
- **34 have a wrong Status line.** Most still say Accepted or Proposed for work that shipped months ago; a few should
  be Superseded or Deprecated (list in section 4). For a handful (012, 013, 028, 053, 096) the status is the only
  problem.
- The bigger group describe behaviour that **changed, was never built, or was replaced** without a record saying so.
  ADR-001 is one of these.
- A handful point at **possible code problems**, not only doc drift. Those need a decision before anyone rewrites
  the record (section 2).

### Why earlier validation missed ADR-001

Three earlier passes touched these records, and none was designed to check behaviour against code:

1. **Sprint 149 PR B (plain-language rewrite)** was told not to change any fact (PR B plan, critical note 21). It wrote
   each "Does it still hold?" paragraph by reading *other ADRs*, not code. ADR-001's says "We found no later record
   that changes how you type a place". That was true: no record changed it. The code changed it.
2. **The 2026-12-04 and 2026-12-08 IDEAS.md entries** logged source errors found during that rewrite (statuses, JWT
   claim name, sample SQL). They were found by reading text, so they catch contradictions between documents, not
   between a document and the code.
3. **Knowledge graph A (ADR-108)** explicitly left factual disputes out: "Static extraction does not settle factual
   or policy disputes" (IDEAS.md, 2026-12-09). ADR-109 (Sprint 151) keeps that line: decision 9 says no producer
   exists for `governs` / `realized-by` edges, so the graph never links an ADR to the code it governs.

So a removed feature with no superseding ADR is invisible to all three. That is the gap the proposal in section 5
closes.

---

## 1. The known case: ADR-001

- **Claim** (`ADR-001:15-17`, `:62-68`, `:128-132`): request text is parsed for "from X to Y" / "at X"; the parser
  (`apps/frontend/src/lib/requestParser.ts`) is wired into `dashboard.tsx:328-365` and geocodes automatically.
  Plain words (`:23`): "We found no later record that changes how you type a place."
- **Evidence**: `parseRequestDescription` has no callers anywhere in `apps/`. `requestParser.ts` survives;
  `components/ExtractedDataChips.tsx` imports only its type and is itself imported by nothing. Location now comes
  from schema-driven fields: `RequestWizard` → `DynamicForm` → `FieldRenderer` → `LocationField` → `LocationPicker`
  (ADR-032). That is ADR-001's own rejected **Alternative 2** ("separate location fields").
- **Changed in**: `1841fd76` (2026-03-22) "feat(ux): Sprint 35 — Request Wizard + Service Hiring v9.10.0",
  whose message says "Replaces inline NLP smart-text form with a type-first 3-click wizard". It deleted the import
  and the `parseRequestDescription` call from `dashboard.tsx`.
- **Suggested disposition**: mark **Superseded** (by the Sprint 35 request wizard, `1841fd76`; ADR-032 for the
  schema-driven fields), rewrite "Does it still hold?". Optionally delete `requestParser.ts` and
  `ExtractedDataChips.tsx` as dead code (separate, code change).
- **Confidence**: high.

ADR-005 (minimalist dashboard) died in the same commit and is in the same state.

---

## 2. Findings that may be code problems, not just stale text

These need your call on which side is right (the record or the code) before the ADR is edited. Each is detailed in
the appendix.

| ADR | What the record says | What the code does | Kind |
|---|---|---|---|
| **003** RLS | The database hides other communities' rows (defence in depth). | Policies exist, but no `FORCE ROW LEVEL SECURITY`, services connect as the table owner (bypasses RLS), and `dbContextMiddleware` sets `set_config(..., true)` outside a transaction, so it lasts one statement (`packages/shared/middleware/dbContext.ts:32-37`). Isolation comes from app-level `WHERE` clauses: the ADR's rejected Alternative 4. Already known in `docs/BUGS.md:1505` and gotcha `database-roles-bypass-rls-so-rls-is-not-an-isolation-proof`, but the ADR and `claude.md:159` / `infrastructure/claude.md:76` still say a query without context "sees nothing" (it sees everything). | Security doc risk |
| **019** referral chain | Who vouched for you stays private unless they share it. | `community-service/src/routes/members.ts:57` returns `invited_by_name` to every member (Sprint 152 correction: and to any signed-in non-member; see BUG-117); `ActiveTab.tsx:194-195` shows "Invited by X". Referral tables, endpoints and referrer requirements were never built. | Privacy decision |
| **011, 044** decay settings | Communities choose a karma/trust half-life (the questionnaire asks "How long should acts be remembered?"). | Half-life is hard-coded at 6 months (`reputation-service/src/services/karmaService.ts:102`, `feedbackDb.ts:14`). The per-community setting is stored and never read, yet the settings page previews decay from it, so the preview does not match what members see. | UI misleads admins |
| **045** cohesion | "Active members" and a bounded density formula. | Active = joined in the last 90 days (looks like a bug); density can exceed 1; path part uses `1 − avg/4`. | Possible bug |
| **058** fusion | Merged bonds carry 70% of strength. | Copied bonds get `last_interaction_at = NOW()` (decay reset) and zero counts, so the next interaction overwrites the carried 70%; pairs in both communities keep one edge. Since `06ac3785`. | Possible bug |
| **056** intrinsic decay | 30-day half-life. | Formula is `exp(-t/(S·30))`: 30 days is a time constant, so the real half-life is about 20.8 days; the record's table disagrees with itself. | Formula vs words |
| **035** karma pool | Default pool 15; awards always sum to the pool. | No `BASE_KARMA_POOL`; seeds use 100. Type multipliers (Sprint 62), the questionnaire's 60/60 split (pays 1.2×), milestone bonuses and a 3-community cap mean payouts do not sum to the pool. | Formula vs words |
| **015, 024** metrics | Services expose Prometheus metrics; simulation provides metrics. | `prom-client` is in no `package.json`. Prometheus still scrapes simulation on 9099 and `deploy.sh` opens that port, but the endpoint was deleted in `12d6a146` (2026-03-12). Grafana simulation panels have no source. | Dead config |
| **032** server-driven UI | Redis cache, A/B variants, admin validate. | Redis layer never built; A/B never served (no client sends `user_id`); the admin editor's validate call hits an endpoint that does not exist. | Broken admin call |
| **055** governance | Founder group of 5–6; constrained/mature split gates powers; roles rotate; "trust score 50" bar. | Founder group never built; split is display-only; roles never rotate; the bar is a sum of undecayed bond weights, not the ADR-037 score. | Never built |
| **009** ephemeral data | 60 days to expire, 90 to delete; match/session limits. | Expire at each row's own `expires_at` (hourly), hard delete 7 days later; match/session limits never built. | Never built |

**Dead code surfaced along the way**: `requestParser.ts` + `ExtractedDataChips.tsx` (ADR-001), `LeftSidebar.tsx` +
`RightSidebar.tsx` (ADR-005), `MilestonePost.tsx` (ADR-016), the five per-type request forms (ADR-007, since `b51e9f6b`).

---
## 3. Every ADR at a glance

Verdict: **OK** holds as written · **STALE** at least one claim contradicted by code · **DOUBTFUL** likely wrong or
partly unverifiable. "In IDEAS" = the 2026-12-04/08 IDEAS.md entries already mention this ADR (not necessarily the
same finding). Full evidence (file:line, commits, confidence) is in the appendix.

| ADR | Verdict | Main problem | Suggested disposition | In IDEAS |
|---|---|---|---|---|
| 001 NLP location | STALE | Parser unused since Sprint 35 wizard | Superseded (`1841fd76`, ADR-032) | no |
| 002 Geocoding cache | STALE | Lookup order differs; direct Nominatim only as fallback (`a62322b7`); entries expire (30 d server, 24 h browser) | Amend; Implemented | yes |
| 003 RLS | STALE | RLS does not bind; isolation is app-level (sec. 2) | Amend "still holds"; your call on intent | yes |
| 004 Microservices | STALE | Status only (live) | Implemented; amended by 071, 101 | yes |
| 005 Minimalist dashboard | STALE | Sidebars gone (`50879c89`), free-text box gone (`1841fd76`), single feed (`c5954d16`) | Superseded by ADR-066 | no |
| 006 API response | DOUBTFUL | Helpers not used "across ALL services"; `meta.requestId` missing; dead doc paths | Amend; partially implemented | yes |
| 007 Polymorphic requests | STALE | New built-in type needs a migration (fixed enum); per-type forms unused (`b51e9f6b`) | Amend | yes |
| 008 3-column layout | OK | Already Superseded | — | no |
| 009 Ephemeral data | STALE | Real lifecycle differs; limits never built (sec. 2) | Amend; Implemented (partial) | yes |
| 010 JWT multi-community | STALE | Claim is `communities`, not `communityMemberships`; status | Amend; Implemented | yes |
| 011 Reputation decay | STALE | Per-community half-life ignored (sec. 2) | Your call; then amend | no |
| 012 Realtime | STALE | Status only | Implemented | no |
| 013 Monorepo | STALE | Status; old snippets (`pipeline`, `authenticateToken`) | Implemented; amend snippets | yes |
| 014 Testing strategy | STALE | curl scripts / `node test-auth-service.js` gone; E2E manual, outside gates; `docs/testing/` gone | Amend; point to 029/088/104 | no |
| 015 Observability | STALE | No app metrics ever; dead simulation scrape (sec. 2) | Amend; fix config | yes |
| 016 Prestige | DOUBTFUL | No thank-you feature; `MilestonePost.tsx` unused since `50879c89` | Amend phase claims | yes |
| 017 Cohort layers | STALE | Admin layer chip removed (`6be9373e`); counts moved to public cards (`dbbb0c2d`); API fields never built | Amend | no |
| 018 Splitting | STALE | Names feed-service (folded by ADR-071); `split_proposals` called "planned" but built | Amend | no |
| 019 Referral trust | STALE | Inviter shown to all members; referral system never built (sec. 2) | Your call; then amend | yes |
| 020 Trust-first | DOUBTFUL | No blocking; removal is admin action, not vote; feed logs impressions | Amend | yes |
| 021 Trust path filter | STALE | Community default filter never built | Superseded by 022/030 | yes |
| 022 Multi-tier feed | STALE | Tiers backend-only; no client sets scope; RLS/per-type rules absent; distances capped at 4 | Implemented (backend); amend | yes |
| 023 Infra standardization | STALE | `/opt/karmyq`, `validate-env.sh`, `docs/environments` never built | Deprecated | yes |
| 024 Simulation | DOUBTFUL | "Metrics" are logs only; reset list misses `config_templates` | Amend | yes |
| 027 Docker optimisation | STALE | Multi-stage build already everywhere (`2f088353`); cites missing ADR-026 | Superseded by 028 | yes |
| 028 Workspace Docker | STALE | Status only | Implemented | yes |
| 029 TDD | OK | — | — | yes |
| 030 Community config | STALE | Status; DB weight constraint dropped (`00336942`); cites 031–033 for other topics | Implemented (Phase 1); amend | yes |
| 031 Unified feed | STALE | All 4 phases built (`160ca2e1`), not 3; demand column, batch endpoint never built | Implemented (backend); amend | yes |
| 032 Server-driven UI | STALE | Phases 1–2 shipped; Redis/A-B/validate gaps (sec. 2); md5→sha256 (`0c2893dd`) | Implemented (partial); amend | yes |
| 033 Offer fulfilment | STALE | Parts shipped (`dd79d942`); UI unreachable since `50879c89`; reminder job still runs | Your call: finish or Deprecate | yes |
| 034 Multi-layer trust | STALE | Path search 3 hops not 4 (`f035ba4d`); community layer always 2° (`b5b9a097`) | Amend | no |
| 035 Karma pool | STALE | Pool 100, payouts don't sum (sec. 2) | Amend | yes |
| 036 Private feedback | STALE | Status (shipped `ba634616`) | Implemented | no |
| 037 Multi-signal trust | STALE | Defaults 0.6/0.4 not 0.5/0.5 | Amend; point to ADR-046 | yes |
| 038 Cross-community carry | DOUBTFUL | Carry only on own-score view; reach and dibs read stored score | Amend or fix code | yes |
| 039 Decay consistency | STALE | Inactive members' ratings don't fade; 12-month window is a cliff; depth/breadth never decay | Amend or fix code | no |
| 040 Community trust | OK | — | — | no |
| 041 Two-layer services | STALE | Status (shipped `89d2cbe2`); says ADR-095 "would" gate | Implemented | yes |
| 042 Provider trust | STALE | Plain words: ADR-095 "would" | Amend plain words | yes |
| 043 Three-score model | STALE | Score 2 inputs; provider completion and visibility | Amend | yes |
| 044 Questionnaire | STALE | Now in DB (`52db2fc9`); decay answers do nothing (sec. 2) | Your call; then amend | no |
| 045 Cohesion | STALE | Formula and "active" differ (sec. 2) | Your call; then amend | yes |
| 046 Trust evolution | OK | — | — | no |
| 047 Evolution engine | OK | — | — | no |
| 048 Feed ranking v2 | STALE | Builders table still `social_graph.connections` 0/50/100; uses `trust_edges_live` since `c5954d16` | Amend builders | yes |
| 049 Error visibility | DOUBTFUL | "All 11 services"; 8 of 10 use the middleware | Amend count | no |
| 050 Group communities | STALE | Group karma/trust never built; `activity_joined` unconsumed | Amend | no |
| 051 Explore/exploit dibs | OK | — | — | yes |
| 052 Security hardening | DOUBTFUL | Says ADR-076 "would add" origins; done `9fb3308a` | Amend cross-ref | no |
| 053 Feed philosophy | STALE | Status (shipped `b637e7dc`) | Implemented; amended by 066 | no |
| 054 Trust graph | STALE | `karma_given_count`/`event_count` never written; old 6-month half-life at `pathComputation.ts:253`; queue renamed (`ff3f394e`) | Amend or fix code | yes |
| 055 Governance | STALE | Parts never built (sec. 2) | Amend | yes |
| 056 Intrinsic decay | STALE | Half-life ≈20.8 d (sec. 2); `requestTtlSweepJob.ts` deleted (`7d39fd65`) | Your call; amend | no |
| 057 Fission | STALE | One-split limit by unique index (`4c2af914`); split copies edges/karma, promotes admin (`cee2c221`) | Amend | no |
| 058 Fusion | DOUBTFUL | Decay reset on merge (sec. 2) | Your call (bug?) | no |
| 059 Dependency gate | OK | Decision §2 shows old command; amendment covers it | — | yes |
| 060 Code scanning | OK | Direct-push reasoning outdated (already in IDEAS) | — | yes |
| 061 Supply chain | OK | Secret-scanning settings live in GitHub | — | yes |
| 062 Idempotent creation | OK | — | — | no |
| 063 Canonical trust metric | OK | — | — | no |
| 064 Authorize from identity | STALE | Cancel-route follow-up fixed (`3af26251`) | Amend | yes |
| 065 Domain roles | STALE | Join is a form to `/founding-circle`, not mailto (`9fb3308a`) | Amend | no |
| 066 Unified feed | OK | — | — | yes |
| 067 Payload vocabulary | OK | — | — | no |
| 068 Community page IA | STALE | Pulse checks live membership (`05d29d28`); sixth tab "Shared things" (`235b5446`); ADR-083 live | Amend | no |
| 069 Retention | OK | — | — | no |
| 070 Visible decay | OK | — | — | no |
| 071 Fold feed service | OK | — | — | yes |
| 072 Dibs scope | OK | — | — | yes |
| 073 Provider link-up | STALE | Status (`1c843da6`); directory no longer public (`f1197a17`) | Implemented; amend | yes |
| 074 Error contract | STALE | Status (`4d3e7f20`); known gaps still accurate | Implemented (partial) | no |
| 075 karmyq.org relaunch | STALE | Status (`bceb0343`); join by form not email | Implemented; amend | no |
| 076 Founding circle | STALE | Status (`9fb3308a`, `124caea3`, `cd721d08`) | Implemented | no |
| 077 Trust topology | OK | Calls ADR-084 "not yet in place" | Amend one line | no |
| 078 Connection reconciliation | STALE | Status (`4c2af914`) | Implemented | no |
| 079 Design system v2 | STALE | Plain words: ADR-107 "would require" contrast; gate is live | Amend plain words | no |
| 080 Geocoding policy | OK | — | — | yes |
| 081 Belonging graph | STALE | D1 replaced: hub view uses `CommunityHubGraph` (`01af3f97`) | Amend (record D1 change) | no |
| 082 Disclosure boundary | OK | — | — | no |
| 083 Contextual rendering | STALE | Status (`e7880f00`) | Implemented | no |
| 084 Connection visibility | STALE | Status (`89ccf4d7`) | Implemented | yes |
| 085 Invited arrival | DOUBTFUL | "Stale path for 7-day TTL" false since `b0267c8f`; `WelcomeModal.tsx:46` also writes gate key | Amend | yes |
| 086–091 | OK | — | — | 087–090 yes |
| 092 AGPL | STALE | Plain words: ADR-095 "would" | Amend plain words | no |
| 093, 094 | OK | — | — | no |
| 095 Provider directory | STALE | Status (`f1197a17`); calls ADR-096 "would store 0" | Implemented | yes |
| 096 Standing projection | STALE | Status (`9083a79a`) | Implemented | yes |
| 097 Knowledge registry | OK | — | — | no |
| 098 Trusted proxy | STALE | Proposed, shipped `96ffa619` (v11.64.0) | Implemented | yes |
| 099–101 | OK | — | — | yes |
| 102 Live membership | STALE | Sprint 147 amendment shipped (`d00212f8`, v11.120.0) | Implemented | yes |
| 103 Listings | STALE | Proposed, shipped `24bed69b` (v11.113.0) | Implemented | yes |
| 104, 105, 107 | OK | 105: first platform admin on demo not verifiable | — | no |
| 106 Member count | STALE | Sprint 147 amendment shipped (`members.ts:200-212`, `d00212f8`) | Implemented | yes |
| 108 Knowledge graph | DOUBTFUL | Says "on the Sprint 150 branch"; merged as `ee0840f4` | Amend after deploy check | no |

## 4. Status reconciliation list

One PR can fix all of these; each needs only a commit or deploy citation.

- **To Implemented** (shipped, still Accepted/Proposed): 002, 004, 009 (partial), 010, 011, 012, 013, 022 (backend),
  028, 030 (Phase 1), 031 (backend), 032 (partial), 036, 041, 053, 073, 074 (partial), 075, 076, 078, 083, 084, 095,
  096, 098, 103; amendments of 102 and 106.
- **To Superseded**: 001 (Sprint 35 wizard, ADR-032), 005 (ADR-066), 021 (ADR-022/030), 027 (ADR-028).
- **To Deprecated**: 023. Possibly 033 (your call: finish or retire).
- **Check after deploy is confirmed**: 108.
- Every plain-words section that cites one of these as "Accepted"/"would" needs the same pass (041, 042, 052, 077,
  079, 092, 095 and others; the IDEAS 2026-12-08 entry already asks for this).

---

## 5. Making this repeatable

### What already exists, and what it covers

| Mechanism | Covers | Misses |
|---|---|---|
| ADR format gate + `readability-check.js` (ADR-107) | Shape and wording | Truth |
| `adr-trim-audit.js` (ADR-107) | A rewrite kept every decision | Whether the decision still matches code |
| Knowledge graph A (ADR-108) | Evidence-backed inventory; index-vs-header status mismatches; broken Related links | Claims about behaviour (explicitly out of scope) |
| ADR-109 `describes:` sidecars (Sprint 151, PR #351) | `docs/concepts/*` pages name the ADRs they explain, with `owner`, `checked`, `review_by` ≤ 6 months; `feedback:check` warns when a named source changes | ADRs themselves carry no review date; no `governs`/`realized-by` edges (decision 9), so a code change never flags the ADR it contradicts |
| Gotcha sidecars (`docs/gotchas/*.json`) | `scope` file list + `expires` (~6 months) | Only gotchas, not ADRs |
| process-reviewer agent | Asks whether ADR updates "exist" for a PR | Not whether a PR silently invalidated an older ADR |
| ADR-091 Verification before assertion | The principle | No mechanism applies it to ADRs |

**What's missing**: (a) a link from each ADR to the code that realises it, (b) a review date on the ADR itself, and
(c) a periodic pass that reads code, not other ADRs. ADR-001 needed (a): the Sprint 35 diff touched
`dashboard.tsx` and `requestParser.ts`, which ADR-001 names, and nothing noticed.

### Options, cheapest first

1. **Status-vs-ship check (mechanical, CI advisory).** A script that flags any ADR still Accepted/Proposed more than
   N days after a commit message or BUGS.md entry cites it as shipped. Most of the 34 status errors in section 4
   have such a citation. Fits Knowledge graph C's "promote checks" or a small standalone task.
2. **ADR claims sidecar (reuses ADR-109's pattern).** `docs/adr/ADR-NNN.realizes.json` with `paths` (files or globs the
   decision lives in), `symbols` (functions, tables, events it names), `owner`, `checked`, `review_by` (same 6-month
   clamp). Two checks fall out:
   - `feedback:check` warns when a staged diff touches a `realizes` path ("ADR-001 may be affected").
   - `kg check` warns when a named symbol no longer exists or has no callers (ADR-001: `parseRequestDescription`).
   This gives ADR-109 the `realized-by` edge its decision 9 says has no producer, and it stays evidence-based (the
   maintainer writes the link; nothing is inferred). Bootstrap from this audit: the appendix already names the files
   for most ADRs.
3. **`Last verified` line in the ADR header** (`**Last verified**: 2026-12-11 against ee0840f4`), set only by an
   evidence pass like this one. The format gate can require it and warn when older than 6 months. Cheaper than 2 but
   catches nothing between passes.
4. **Periodic agent pass (judgment).** A quarterly, or per-arc, audit like this one, run as a skill with this audit's
   brief, writing an IDEAS.md entry with dispositions. Per ADR-104, run it once per arc, not per PR, and only on ADRs
   whose `realizes` paths changed since `Last verified`. Cost today: about 2.2M tokens for 106 ADRs; with option 2
   filtering, a small fraction.
5. **process-reviewer row.** "For each ADR whose `realizes` paths this PR touches: still accurate? If not, amend or
   supersede in this PR." Turns the sidecar warning into a review question.

**My suggestion** is 1 + 2 + 5, with 4 as the backstop: the sidecar is the piece that makes the others cheap, and it
is the same shape ADR-109 already ships for concept pages. Where it goes is yours to decide: an IDEAS.md entry now,
folded into Knowledge graph C (Sprint 152, which already has "promote checks"), or its own small sprint after B
deploys.

---

## 6. Fixing the records (waits for your go-ahead)

A possible split, so each PR stays reviewable:

- **PR 1, statuses and cross-references only** (section 4): mechanical, ~40 files, each with a commit citation.
- **PR 2, substantive amendments** where the code is right and the record is wrong (e.g. 001, 002, 005, 007, 014,
  017, 018, 034, 048, 057, 064, 065, 068, 081, 085).
- **Your decisions first** on section 2 (003, 009, 011/044, 019, 033, 035, 038, 039, 045, 054, 055, 056, 058): each is
  either "amend the record" or "fix the code", and some may deserve a BUGS.md entry instead.

---

## Appendix: full findings by batch

ADR-001 is in section 1. Batches below are the auditors' notes as written, with file:line evidence, commit and
confidence per claim.

---

### ADR audit, batch 1 (ADR-002 to ADR-014)

Checked at master `ee0840f4`. Paths are repo-relative. "init.sql" means `infrastructure/postgres/init.sql`.

### ADR-002: 3-Tier Geocoding Cache Architecture — Status in file: Accepted
Verdict: STALE

- **Claim** (ADR-002:4, :25): Status Accepted, "decided, not marked as in place".
  - **Evidence**: All four layers are shipped and in use: `apps/frontend/src/lib/geocoding.ts:55-210` (`searchAddresses`, called by `components/requests/shared/LocationPicker.tsx` and `components/EnhancedAutocomplete.tsx`), `services/geocoding-service/src/geocodingService.js`, table `geocoding_cache` at init.sql:2158. ADR-080 (Implemented) treats the cache as built.
  - **Changed in**: shipped before the ADR was written (service and table predate 12b6ab08 2025-12-29).
  - **Suggested disposition**: amend Status to Implemented, amended by ADR-080 (a62322b7).
  - **Confidence**: high
- **Claim** (ADR-002:12-17, :57-94, plain words "ADR-080 keeps the same order of checks"): order is IndexedDB common places, then localStorage, then backend cache, then Nominatim on any miss.
  - **Evidence**: `geocoding.ts:45-54,66-136`: the order is (1) IndexedDB common places, (2) IndexedDB API cache (a tier the ADR does not have), (3) backend, (4) localStorage "legacy", (5) direct Nominatim. Step 5 runs only when the backend is unreachable with a non-timeout error. It does not run on a backend timeout or on any backend answer, including 429 or 500 (`:124-131`). "Cached in all tiers" happens only on that direct path (`:183-195`).
  - **Changed in**: localStorage was already behind the backend at d3a3d56a (2025-12-27, before the ADR). The "backend reachability failures only" rule came in a62322b7 (2026-06-22, "Sprint 109: Geocoding cache hardening").
  - **Suggested disposition**: amend: rewrite the layer list and flow to the five-step order, and fix the plain-words "same order" sentence.
  - **Confidence**: high
- **Claim** (ADR-002:21, :117, plain words "no ... expiry for saved answers"): "Currently no expiration".
  - **Evidence**: backend `geocoding_cache.expires_at DEFAULT now() + '30 days'` (init.sql:2162). Reads filter `expires_at > NOW()`, writes reset it to 30 days, and expired rows are deleted (`geocodingService.js:118,170,201`). Client IndexedDB API cache has a 24 h TTL (`geocodingCache.ts:180-214`). localStorage has a 24 h TTL (`geocoding.ts:194`).
  - **Changed in**: the 30-day expiry predates the ADR (25bab571 / d3a3d56a, 2025-12-27).
  - **Suggested disposition**: amend: state the 30-day server TTL and 24 h client TTLs, and drop "no expiry" from plain words.
  - **Confidence**: high
- **Claim** (ADR-002:14, :61, :191, :208-216): about 38 seeded common places, and a schema of `query, results, created_at`.
  - **Evidence**: the IndexedDB seed has 14 `search_key` entries (`geocodingCache.ts:304-318`). A separate hard-coded list of about 32 entries is in `geocoding.ts:230+` (`getCommonLocations`, used by `EnhancedAutocomplete.tsx:85`). Table columns are `query, results, cached_at, expires_at, hit_count, last_accessed, source` (init.sql:2158-2166).
  - **Changed in**: not found
  - **Suggested disposition**: amend the seed count and schema snippet, or mark them historical.
  - **Confidence**: medium (the count depends on which list the ADR meant)

### ADR-003: Multi-Tenant Row-Level Security (RLS) Database Design — Status in file: Accepted
Verdict: STALE

- **Claim** (ADR-003:10, :12, :158, plain words "the database itself then hides the rows"): RLS enforces isolation as a guarantee and a defence in depth.
  - **Evidence**: policies exist (26 `CREATE POLICY`, init.sql:6772-7102), but none uses `FORCE ROW LEVEL SECURITY`. The schema is created by `POSTGRES_USER`, which owns every table (`infrastructure/claude.md:24-26`). Services connect as that user in dev and CI, so the table owner bypasses every policy. The repo says so itself: `docs/BUGS.md:1505` ("services connect as the table owner and there is no FORCE ROW LEVEL SECURITY") and `:1515`, and `docs/superpowers/specs/2026-11-19-sprint-144-staff-write-integrity-design.md:592` ("RLS is not the isolation proof"). Separately, `dbContextMiddleware` (`packages/shared/middleware/dbContext.ts:32-37`) calls `set_config(..., true)` through `pool.query` outside a transaction. The setting is local to that one autocommit statement, so later queries on the pool never see it. `setDbContext` (`:124`) has zero callers in `services/`. Isolation in practice comes from explicit predicates in application code, which is the ADR's rejected Alternative 4.
  - **Changed in**: not found. The bypass appears to date from the start (dbContext.ts first added 43475e4a 2025-11-15).
  - **Suggested disposition**: amend: keep the decision text as intent, add a "Does it still hold?" note that RLS policies exist but do not bind the owner role, so isolation is enforced in app queries. Cross-check `claude.md:159` and `infrastructure/claude.md:76`, which claim a query that skips the context "sees nothing" (outside this batch, but same error).
  - **Confidence**: high for dev and CI. Production role not verifiable (see could not judge).
- **Claim** (ADR-003:41-44, :60-67): every multi-tenant table carries `community_id NOT NULL`, including `help_requests`, `matches`, `notifications`, `conversations`.
  - **Evidence**: `requests.help_requests` has no `community_id` (only `directed_to_community_id`). Membership is via `requests.request_communities` (init.sql:2764), and the policy joins through it (init.sql:7074-7076). `requests.matches`, `messaging.conversations` and `notifications.notifications` have no `community_id`. Their policies key on request_id, request_match_id or user_id (init.sql:6968, 7008, 7082).
  - **Changed in**: d6b67e9c 2025-12-01 (match/junction-based policies already present before the ADR).
  - **Suggested disposition**: amend the Implementation and Scope sections to describe junction-table and user-scoped policies.
  - **Confidence**: high
- **Claim** (ADR-003:52-56, :164-184): middleware `authenticateToken`, `extractCommunityContext`, `requireRole`, and a JWT claim `communityMemberships[{communityId, role: member|admin|owner}]`.
  - **Evidence**: the shared middleware is `authMiddleware`, `tenantMiddleware`, `dbContextMiddleware` (`packages/shared/middleware/auth.ts:139`, `dbContext.ts:22`). None of the ADR's three names exists. The JWT claim is `communities: [{id, role: 'admin'|'member', name}]` (`auth.ts:8-16`). `services/auth-service/tests/unit/jwtClaims.test.ts:6,19` asserts `communityMemberships` is absent.
  - **Changed in**: 69ea9947 2026-02-19 ("adminAuth checks 'communities' not 'communityMemberships'") shows the name was never the issued claim.
  - **Suggested disposition**: amend the snippets, or mark them illustrative.
  - **Confidence**: high

### ADR-004: Microservices Event-Driven Architecture — Status in file: Accepted
Verdict: STALE

- **Claim** (ADR-004:4, :16): Status Accepted, "not marked as in place".
  - **Evidence**: the architecture is live: 9 production services plus simulation (`services/registry.json`), Bull queues in `packages/shared/events/{publisher,consumer,routes}.ts`. The plain-words paragraph already lists the later changes correctly (ADR-071, -099, -100, -101).
  - **Changed in**: n/a
  - **Suggested disposition**: amend Status to Implemented; amended by ADR-071 and ADR-101.
  - **Confidence**: high
- **Claim** (ADR-004:149-184, :240): shared code at `packages/shared/src/middleware|types|schemas|utils`, `publishEvent`/`EventSubscriber` from `@karmyq/shared/utils/events`, file `packages/shared/src/utils/events.ts`, and the event list at :198-208.
  - **Evidence**: `packages/shared/src/utils/` holds only `__tests__`. Events live in `packages/shared/events/` (`publisher.ts`, `consumer.ts`, `routes.ts`). Middleware is in `packages/shared/middleware/`. `EventSubscriber` exists only as a notification-service local (`services/notification-service/src/events/subscriber.ts`). `karma_awarded`, `notification_sent`, `message_sent` and `request_updated` are in none of `EVENT_ROUTES`, `DEDICATED_EVENTS` or `UNCONSUMED_EVENTS` (`routes.ts:11-51`).
  - **Changed in**: ADR-101 work, 36a9972f (Sprint 133 PR Q).
  - **Suggested disposition**: amend the paths, or mark the Implementation Notes historical and point to `packages/shared/events/routes.ts` as the event registry.
  - **Confidence**: high
- **Claim** (ADR-004:221): "Currently frontend calls services directly" (no gateway).
  - **Evidence**: nginx routes `/api/auth/`, `/api/communities/` and so on to each service (`infrastructure/nginx/karmyq.com.conf:97-178`).
  - **Changed in**: not found
  - **Suggested disposition**: amend the Future Considerations note, or leave it as historical.
  - **Confidence**: medium

### ADR-005: Minimalist Dashboard Design — Status in file: Accepted
Verdict: STALE

- **Claim** (ADR-005:10, :58-65, :161, :168-172): the dashboard has a natural-language quick-create textarea, two collapsible sidebars (`LeftSidebar.tsx` karma, `RightSidebar.tsx` health), and a Matched Requests section.
  - **Evidence**: `apps/frontend/src/pages/dashboard.tsx:1-20,234,257` renders `TabBar` + `UnifiedFeed` + `CommitmentsTab`/`MyRequestsTab` + `SpeedDialFab` -> `RequestWizard` (type-first wizard). There is no textarea and no sidebars. `LeftSidebar.tsx`/`RightSidebar.tsx` still exist but nothing imports them; the only hit is a comment at `profile.tsx:208`. The single unified feed is close to the ADR's rejected Alternative 3 (feed-first).
  - **Changed in**: 50879c89 2026-03-21 "Sprint 34 — UX Redesign Navigation & Feed Foundation" (sidebars removed from dashboard). 1841fd76 2026-03-22 "Sprint 35 — Request Wizard" (NL textarea removed). c5954d16 2026-06-04 "Sprint 85: Unified Feed — Dashboard Home (ADR-066)".
  - **Suggested disposition**: mark Superseded by ADR-066 (with ADR-079), cite 50879c89/1841fd76, and fix the plain-words paragraph, which still reads as if the layout were the current decision. Consider deleting or flagging the dead sidebar components.
  - **Confidence**: high

### ADR-006: Standardized API Response Format — Status in file: Accepted
Verdict: DOUBTFUL

- **Claim** (ADR-006:38, :120-125, :181-186): helpers used "across ALL backend services", and every response includes `meta.requestId`.
  - **Evidence**: the helpers exist (`packages/shared/utils/response.ts:79-344`) and the frontend unwrap interceptor exists (`apps/frontend/src/lib/api.ts:137-145,206`). Adoption is still partial. Counts of `sendSuccess`/`sendPaginated` against raw `res.json`/`res.status().json` in `src/` (non-test): reputation 2/92, request 40/307, community 31/167, social-graph 5/65, messaging 2/24, notification 2/22. reputation-service has 31 hand-built `success: true` bodies and 0 `meta:`. Many errors are hand-rolled, e.g. `{ success: false, error: 'User not authenticated' }` with the message in `error`. `requestId` is optional in the helpers (`response.ts:19,93`).
  - **Changed in**: n/a (migration never completed; plain words already says it was partial when written).
  - **Suggested disposition**: amend "Does it still hold?" to say the migration is still incomplete today, with services that mostly hand-roll envelopes without `meta`. Keep Status Accepted, or mark it partially implemented.
  - **Confidence**: medium (counts are grep-level; some raw `res.json` calls build compliant envelopes)
- **Claim** (ADR-006:173, :190-191): helpers at `packages/shared/src/utils/response.ts`, and the standard documented in `docs/API_RESPONSE_STANDARD.md`.
  - **Evidence**: the file is `packages/shared/utils/response.ts` (`packages/shared/src/utils/` holds only `__tests__`). The doc was deleted.
  - **Changed in**: doc deleted in 0df6c58a 2026-01-14 "refactor: major cleanup and simplification of codebase".
  - **Suggested disposition**: amend the paths and drop the dead reference.
  - **Confidence**: high

### ADR-007: Polymorphic Request System ("Everything App") — Status in file: Implemented (v9.0.0)
Verdict: STALE

- **Claim** (ADR-007:28-29, :131, :258-264, :306 "No schema changes for new types ✅ Validated"): new request types need no DB migration.
  - **Evidence**: `help_requests.request_type` is `public.request_type_enum` ('generic','ride','borrow','service','event') (init.sql:121-127). A sixth built-in type needs `ALTER TYPE` (a migration) plus a new arm in the Zod `discriminatedUnion` (`packages/shared/src/schemas/requests/index.ts:48`). Custom per-community types go through `requests.ui_schemas` (init.sql:2824), which is ADR-032's mechanism, not this one.
  - **Changed in**: enum since migration 009 (the ADR's own summary at :296 admits the enum).
  - **Suggested disposition**: amend: say built-in types need an enum migration, and custom types go through ADR-032 `ui_schemas`.
  - **Confidence**: high
- **Claim** (ADR-007:14, :220, :258-262): each kind has its own form component (`{Type}RequestForm.tsx`), and adding a type means adding a form.
  - **Evidence**: `RideRequestForm`, `ServiceRequestForm`, `EventRequestForm`, `GenericRequestForm` and `BorrowRequestForm` in `apps/frontend/src/components/requests/` have no importers. The only hit is a comment in `inventory/InventoryItemForm.tsx:4`. Creation goes through `RequestWizard` -> `DynamicForm` (schema-driven).
  - **Changed in**: b51e9f6b 2026-02-08 "feat: server-driven UI with DynamicForm and schema API". 1841fd76 2026-03-22 (wizard).
  - **Suggested disposition**: amend the plain-words "form and type name" sentence and the "Adding New Types" steps to point at ui_schemas/DynamicForm (ADR-032). Note the dead form components.
  - **Confidence**: high
- **Claim** (ADR-007:51, :220, :224-236): `community_id UUID NOT NULL` on `help_requests`, `apps/frontend/src/types/requests.ts`, and a `REQUEST_TYPES` constant in `packages/shared/src/types/requests.ts`.
  - **Evidence**: no `community_id` column (junction `request_communities`). The frontend types are `apps/frontend/src/types/request-payloads.ts`. No `REQUEST_TYPES =` exists in `packages/shared`.
  - **Changed in**: not found
  - **Suggested disposition**: amend, or mark the snippets historical.
  - **Confidence**: medium

### ADR-008: 3-Column Dashboard Layout (V7) — Status in file: Superseded by ADR-005
Verdict: OK
Checked that the 3-column layout is gone (dashboard.tsx has no sidebars) and that the plain words already note ADR-005 does not describe today's dashboard. Once ADR-005 is marked superseded (see above), consider pointing this record's "current design" reference (ADR-008:57) at ADR-066/079.

### ADR-009: Ephemeral Data Design — Status in file: Accepted
Verdict: STALE

- **Claim** (ADR-009:4, :23): Status Accepted, not in place.
  - **Evidence**: built in `services/cleanup-service/src/index.ts:281-410` (node-cron) and `jobs/expirationJob.ts`, with per-community TTL columns in `communities.settings` (init.sql:1469-1472) and `communities.calculate_expires_at` (init.sql:231-250).
  - **Changed in**: 62424be7 2025-11-15 (before the ADR).
  - **Suggested disposition**: amend Status to Implemented, amended by ADR-069.
  - **Confidence**: high
- **Claim** (ADR-009:17, :62-73): a request is marked expired 60 days after creation and hard-deleted at 90 days after creation. One 2 AM job does both.
  - **Evidence**: soft expiry runs hourly (`'0 * * * *'`, index.ts:309). It keys on the row's `expires_at`, set from the community TTL, and only for `status='open'` requests and `status='active'` offers (`expirationJob.ts:19-36`). The 2 AM job hard-deletes rows that have been expired for more than 7 days, by `updated_at` (`expirationJob.ts:150-176`). Expired unmatched requests are also deleted after 30 days by `memoryRetentionJob.ts:29,146-150` (ADR-069).
  - **Changed in**: the 7-day grace dates from 62424be7 2025-11-15, so the ADR's 90-day figure was never in effect.
  - **Suggested disposition**: amend the plain words and Cleanup Logic: hourly soft expiry at `expires_at`, hard delete 7 days later.
  - **Confidence**: high
- **Claim** (ADR-009:13-15, :46-55): there are `match_ttl_days: 90` and `session_ttl_days: 30`, and matches and sessions are deleted.
  - **Evidence**: no `match_ttl_days`/`session_ttl_days` anywhere in init.sql or services. cleanup-service never touches `auth.sessions` or refresh tokens, and ADR-069 keeps matches by design.
  - **Changed in**: not found (never built)
  - **Suggested disposition**: amend: drop match and session TTLs from the defaults, or note they were never built.
  - **Confidence**: high
- **Claim** (ADR-009:6, :109): `docs/MULTI_TENANT_GUIDE.md`.
  - **Evidence**: absent.
  - **Changed in**: not found
  - **Suggested disposition**: amend (drop the dead reference).
  - **Confidence**: high

### ADR-010: JWT-Based Multi-Community Authentication — Status in file: Accepted (amended by ADR-102)
Verdict: STALE

- **Claim** (ADR-010:4, :19): Status Accepted, not in place.
  - **Evidence**: shipped: `services/auth-service/src/routes/auth.ts:58-75` signs `{userId, email, communities, currentCommunityId}` with a 1 h expiry.
  - **Changed in**: n/a
  - **Suggested disposition**: amend Status to Implemented (amended by ADR-102).
  - **Confidence**: high
- **Claim** (ADR-010:35-57, :75): the claim is `communityMemberships[{communityId, role, name}]`.
  - **Evidence**: the claim is `communities[{id, role, name}]` (`packages/shared/middleware/auth.ts:8-16`). `services/auth-service/tests/unit/jwtClaims.test.ts:6,19` asserts `communityMemberships` is undefined.
  - **Changed in**: 69ea9947 2026-02-19 (fix aligning a consumer with `communities`).
  - **Suggested disposition**: amend the JWT snippet and middleware names (`authMiddleware`/`tenantMiddleware`, not `authenticateToken`/`extractCommunityContext`/`requireRole`).
  - **Confidence**: high
- **Claim** (ADR-010:91, :31): stateless, with no session storage.
  - **Evidence**: refresh tokens are stored server-side in `auth.refresh_tokens` (init.sql:789) and rotate on `/auth/refresh` (registry.json, ADR-052). Access tokens last 1 h.
  - **Changed in**: ADR-052 work (not pinned)
  - **Suggested disposition**: amend: note ADR-052 refresh-token storage alongside ADR-102.
  - **Confidence**: medium
- **Claim** (ADR-010:9, :121): `docs/MULTI_TENANT_GUIDE.md`, `packages/shared/src/middleware/auth.ts`.
  - **Evidence**: the guide is absent. The middleware is at `packages/shared/middleware/auth.ts`.
  - **Changed in**: not found
  - **Suggested disposition**: amend the paths.
  - **Confidence**: high

### ADR-011: Reputation Decay System (Social Karma v2) — Status in file: Accepted
Verdict: STALE

- **Claim** (ADR-011:4, :16): Status Accepted, not in place.
  - **Evidence**: 6-month half-life decay is live in `services/reputation-service/src/services/karmaService.ts:79-137` (`getUserKarmaWithDecay`, used by `routes/reputation.ts:311` and `utils/disclosureAuth.ts:99`).
  - **Changed in**: n/a
  - **Suggested disposition**: amend Status to Implemented.
  - **Confidence**: high
- **Claim** (ADR-011:14, :62-69): each community can switch decay on or off and change the half-life (`karma_decay_enabled`, `karma_half_life_months`).
  - **Evidence**: no `karma_decay_enabled` exists anywhere. Two per-community knobs are stored and validated: `communities.settings.reputation_half_life_months` (init.sql:1473, `community-service/src/routes/settings.ts:135-138`) and `communities.community_configs.karma_decay_half_life_days` (default 0, init.sql:1121, `routes/config.ts`). Neither is read by reputation-service. `karmaService.ts:102,151` hard-codes `HALF_LIFE_MS = 6 months`, and `disclosureAuth.ts:24` hard-codes 180 days. The SQL `reputation.calculate_decayed_karma(uuid,uuid)` that does read the setting (init.sql:611-650) has no caller in services. The settings "decay preview" (`settings.ts:266-268`) shows the community's configured half-life, which does not match the karma members actually see.
  - **Changed in**: not found (config never wired)
  - **Suggested disposition**: amend: state that decay is fixed at 6 months platform-wide and the per-community setting is stored but not applied. Possibly file a bug for the misleading preview.
  - **Confidence**: high
- **Claim** (ADR-011:51-53): the service stores `base_karma` and `earned_at`.
  - **Evidence**: it computes from `reputation.karma_records.points` and `created_at` (`karmaService.ts:110-113,145-160`).
  - **Changed in**: not found
  - **Suggested disposition**: amend the column names.
  - **Confidence**: medium

### ADR-012: Real-Time Communication Stack (WebSocket + SSE) — Status in file: Accepted
Verdict: STALE (status only)

- **Claim** (ADR-012:4, :18): Status Accepted, not in place.
  - **Evidence**: Socket.IO server in `services/messaging-service/src/socket/messageHandler.ts:94-176` (`socket.io ^4.6.1`). Clients are `apps/frontend/src/hooks/useMessaging.ts:66`, `contexts/MessagingContext.tsx:92` and mobile `socket.io-client`. SSE is in `services/notification-service/src/routes/notifications.ts:54`, consumed by `apps/frontend/src/contexts/NotificationContext.tsx:154`. The design is fully shipped. The plain-words note on ADR-064 token binding is accurate.
  - **Changed in**: n/a
  - **Suggested disposition**: amend Status to Implemented.
  - **Confidence**: high

### ADR-013: Monorepo with Turborepo — Status in file: Accepted
Verdict: STALE (mainly status)

- **Claim** (ADR-013:4, :14): Status Accepted, not in place.
  - **Evidence**: root `package.json:7-15,47` has npm workspaces (`apps/*`, `services/*`, `packages/*`, `tests`), `turbo ^2.10.12` and `turbo run build`, plus `turbo.json`.
  - **Changed in**: n/a
  - **Suggested disposition**: amend Status to Implemented.
  - **Confidence**: high
- **Claim** (ADR-013:48-62, :71-83): shared code under `packages/shared/src/{middleware,types,schemas,utils,constants}`, import `authenticateToken`, and a turbo `"pipeline"` key.
  - **Evidence**: `middleware/`, `utils/`, `types/`, `constants/` and `events/` sit at `packages/shared/` root. Only `schemas`, `matching`, `trust` and `projections` are under `src/`. `authenticateToken` does not exist (it is `authMiddleware`, `packages/shared/middleware/auth.ts:139`). turbo.json uses `"tasks"` (Turbo 2), not `"pipeline"`.
  - **Changed in**: not found
  - **Suggested disposition**: amend the snippets (low priority).
  - **Confidence**: high

### ADR-014: Testing Strategy (Integration + E2E + Unit) — Status in file: Accepted
Verdict: STALE

- **Claim** (ADR-014:41-51): integration tests are "Custom test scripts + curl", run with `node test-auth-service.js`, taking about 1-2 minutes.
  - **Evidence**: `tests/integration/*.test.ts` are Jest suites (`tests/jest.integration.config.js`, `tests/package.json:11-16`), run against `tests/docker-compose.test.yml`. No `test-*.js` scripts remain.
  - **Changed in**: the old `.js` scripts were deleted in 0df6c58a 2026-01-14. Jest integration tests existed from e7c196b2 2025-11-15.
  - **Suggested disposition**: amend the tool and commands.
  - **Confidence**: high
- **Claim** (ADR-014:65-89, plain words "End-to-end tests run whole tasks ... web and mobile"): E2E is part of the strategy, run with `npm run test:e2e`.
  - **Evidence**: there is no root `test:e2e` script (`package.json:18-22`). `tests/package.json:25` maps `test:e2e` to `jest e2e`, while Playwright has separate `test:e2e:ui`/`:headed`. The only CI workflow for it, `.github/workflows/e2e-tests.yml:3-12`, is `workflow_dispatch` (manual only) on a self-hosted runner. `apps/mobile/.maestro/` exists, but no workflow runs Maestro.
  - **Changed in**: not found
  - **Suggested disposition**: amend: say E2E exists but is manual and outside the gates. ADR-029/ADR-104 define the gates.
  - **Confidence**: high
- **Claim** (ADR-014:94, :114): unit tests sit in `__tests__/` next to source, with 98%+ coverage.
  - **Evidence**: services use `tests/{unit,regression,integration,tdd}/` folders (e.g. `services/auth-service/tests/`). Coverage thresholds are 80% (`jest.config.js:28-31`, `tests/jest.config.js:26-29`) and 60% in community-service (`services/community-service/jest.config.js:15-17`). Plain words already notes the ADR-029 folder change.
  - **Changed in**: ADR-029 work (not pinned)
  - **Suggested disposition**: amend: drop "98%+" or replace it with the enforced thresholds.
  - **Confidence**: medium (98% was a claim about business logic, not a configured threshold)
- **Claim** (ADR-014:56): integration tests cover "Authorization (RLS, multi-tenancy)".
  - **Evidence**: CI uses the Postgres init superuser, so RLS is bypassed and cannot be what the tests prove (`docs/superpowers/plans/2026-11-12-sprint-142-governance-quorum.md:109`; see ADR-003).
  - **Changed in**: not found
  - **Suggested disposition**: amend to "multi-tenancy via explicit predicates".
  - **Confidence**: medium
- **Claim** (ADR-014:6, :165-166): `docs/testing/LOCAL_TESTING.md` and `MOBILE_TESTING_GUIDE.md`.
  - **Evidence**: `docs/testing/` is absent.
  - **Changed in**: not found
  - **Suggested disposition**: amend (drop the dead references).
  - **Confidence**: high

### Could not judge
- ADR-003 (production): whether production `DATABASE_URL` uses the table-owner role (`docker-compose.prod.yml` passes `${DATABASE_URL}` from env). If it uses a separate non-owner, non-BYPASSRLS role, policies would apply in prod, though the transaction-local `set_config` problem would still leave the context unset. BUGS.md:1505 says services connect as owner.
- ADR-002: the cache hit-rate figures (~60% / 90%+) and latency targets are runtime metrics.
- ADR-005 and ADR-008: user-feedback claims.
- ADR-014: the suite timing figures.

### Batch summary
- OK: ADR-008
- STALE: ADR-002, ADR-003, ADR-004, ADR-005, ADR-007, ADR-009, ADR-010, ADR-011, ADR-012 (status only), ADR-013 (mainly status), ADR-014
- DOUBTFUL: ADR-006
- COULD NOT JUDGE: none (production DB role for ADR-003 noted under Could not judge)

Highest-impact findings:
- **ADR-003**: RLS does not bind the owner role, and the DB context never persists past one statement.
- **ADR-005**: should be marked superseded by ADR-066.
- **ADR-011**: the per-community decay setting is stored but never applied.
- **ADR-009**: the real lifecycle is a soft expiry at `expires_at`, then a hard delete 7 days later, not 60/90 days.
- **Status**: ADR-002/004/009/010/011/012/013 are shipped but still marked Accepted.

---

### ADR audit — batch 2 (ADR-015 to ADR-031)

Checked against `/home/claude/ravichavali/karmyq` at master `ee0840f4`. Read-only.

### ADR-015: Observability Stack (Grafana/Loki/Prometheus) — Status in file: Implemented
Verdict: STALE
Loki, Promtail, Grafana (3011) and Prometheus (9090) are all in `infrastructure/docker/docker-compose.yml:374-480` and prod compose; Promtail scrapes Docker logs; the shared logger carries `requestId` (`packages/shared/utils/logger.ts:257-268`); the Sprint 139 amendment holds (`queryLogger().debug('Executed query', …)` in all five `src/database/db.ts`, regression tests present). The metrics half is not what the record says.
- **Claim** (ADR-015:16, 79-80, 101-111): Prometheus "scrapes /metrics endpoints" of each program; services instrumented with `prom-client` histograms (`http_request_duration_ms`).
  - **Evidence**: absent: no `prom-client` in any `package.json`; no `/metrics` route or `http_request_duration` in `services/*/src` or `packages/shared`. `git log -S"prom-client"` shows it only ever appeared in docs and the old `simulation/` dir. `infrastructure/observability/prometheus/prometheus.yml` scrapes only itself, cAdvisor (container CPU/memory), node-exporter (host) and `host-gateway:9099` (simulation). Nothing in `services/simulation-service` listens on 9099 (no metrics server, no prom-client dep), so that target is dead and the `sim_*` panels in `grafana/.../simulation-overview.json` have no source.
  - **Changed in**: service instrumentation never existed (3421bf53 2025-11-06 put it only in `docs/operations/logging-and-monitoring.md`). Simulation metrics endpoint added 3e54e4df 2026-03-03 in `simulation/scripts/run.ts`, removed with that dir in 12d6a146 2026-03-12 "chore: remove legacy simulation/ directory"; `scripts/deploy.sh:132-136` still opens UFW port 9099 for it.
  - **Suggested disposition**: amend: Prometheus collects container and host metrics (cAdvisor, node-exporter), not per-service request metrics; drop the prom-client sample or mark it unbuilt; note the dead simulation target (or flag it as a bug).
  - **Confidence**: high
- **Claim** (ADR-015:17, 85, 126): Grafana "sends alerts"; "Alert on errors, high latency".
  - **Evidence**: `infrastructure/observability/grafana/provisioning/` holds only `dashboards/` and `datasources/`; no alert rules or contact points provisioned. `loki-config.yml:49-50` points the ruler at `alertmanager_url: http://localhost:9093`, and no Alertmanager service exists in any compose file.
  - **Changed in**: not found (no evidence alerting was ever provisioned in repo)
  - **Suggested disposition**: amend: say alerting is not configured in the repo (or list where it lives if done by hand on the host).
  - **Confidence**: medium (alerts could be configured by hand in Grafana's UI on the host; cannot judge from repo)
- **Claim** (ADR-015:131): "3 additional containers".
  - **Evidence**: compose now runs loki, promtail, grafana, cadvisor, node-exporter, prometheus (six).
  - **Changed in**: not traced
  - **Suggested disposition**: amend (minor)
  - **Confidence**: high

### ADR-016: Prestige-Based Recognition System — Status in file: Accepted (Phase 1 implemented — Sprint 14; Phase 2 planned)
Verdict: DOUBTFUL
Badges: `services/reputation-service/src/services/badgeService.ts` (BADGE_NAMES, `checkAndAwardBadges` called from `events/subscriber.ts:83`), routes `/badges/:userId` and `/users/:userId/badges` exist; no `prestige_*` tables exist (Phase 2 unbuilt, as stated).
- **Claim** (ADR-016:14, 123-125): Phase 1 "gives you thank-yous, appreciation posts and simple badges".
  - **Evidence**: absent: no thank-you/gratitude/appreciation feature found (searched `thank|gratitude|appreciation` in `services/*/src`, `apps/frontend/src`, `init.sql`). The milestone "appreciation" post component `apps/frontend/src/components/MilestonePost.tsx` is imported nowhere. Community milestones do surface as feed stories (`services/reputation-service/src/services/milestoneDetector.ts`, `components/Feed/StoryCard.tsx`).
  - **Changed in**: MilestonePost's last use removed in 50879c89 2026-03-21 "Sprint 34 — UX Redesign Navigation & Feed Foundation"
  - **Suggested disposition**: amend: say Phase 1 shipped badges (not shown on any screen) and community milestone stories; no thank-you system exists.
  - **Confidence**: medium
- **Claim** (ADR-016:16): Phase 2 "weighted decisions … is planned and is not live".
  - **Evidence**: weighted community votes are live for fission/fusion: `communities.split_votes.prestige_weight` / `fusion_votes.prestige_weight` (`init.sql:1337,1571`), computed as `max(1, community trust-edge sum)` in `services/community-service/src/routes/splits.ts:198-205`. The weight is trust-derived, not prestige-category-derived.
  - **Changed in**: ADR-057/058 (Sprint 69-70, migrations `20260527-fission.sql`, `20260527-fusion.sql`)
  - **Suggested disposition**: amend: note that "prestige-weighted" votes exist for split/merge, weighted by community trust, and point to ADR-057/058.
  - **Confidence**: medium

### ADR-017: Cohort-Based Community Layers — Status in file: Accepted
Verdict: STALE
`public.calculate_community_layer()` exists (`init.sql:479-516`) with the stated 6-month window and 4 / 1 per-month thresholds, and is called from `community-service/src/routes/members.ts:58` and `routes/communities.ts:195-268`.
- **Claim** (ADR-017:16, 137): layer chip shown to community admins in the members view.
  - **Evidence**: no per-member layer rendering in `apps/frontend/src` (searched `inner_circle|active_community|extended_network|\.layer`). The only UI is per-community counts ("N core / N active / N extended") on the public communities list, `apps/frontend/src/pages/communities/index.tsx:718-735`, visible to any viewer, not admin-only.
  - **Changed in**: counts added dbbb0c2d 2026-03-05 "show activity layer distribution on community cards"; leftover `LAYER_CHIP`/`LAYER_LABEL` removed 6be9373e 2026-03-13 "remove dead state from removed tabs"
  - **Suggested disposition**: amend plain words and Phase 2 notes: layer counts are shown on community cards to everyone; there is no admin per-member chip.
  - **Confidence**: high
- **Claim** (ADR-017:153-155): `GET /communities/:id/members` returns `interactionsPerMonth`, `layerSince` and a `layerCounts` object beside a `members` array.
  - **Evidence**: `members.ts:44-90` returns `data: rows` (flat array) with `layer` only; no `interactionsPerMonth`, `layerSince` or `layerCounts` anywhere in services (`git log -S"layerCounts"` touches only docs).
  - **Changed in**: never built; the shape was the original 2025-12 proposal, restated as fact in f32086f3 2026-12-04 (Sprint 149 trim)
  - **Suggested disposition**: amend the API section to the real shape.
  - **Confidence**: high
- **Claim** (ADR-017:14, 93): the calculation is "visible to the member".
  - **Evidence**: no member-facing layer display (see above).
  - **Changed in**: not found
  - **Suggested disposition**: amend
  - **Confidence**: medium

### ADR-018: Community Splitting Mechanics — Status in file: Accepted
Verdict: STALE
Checked: `communities.community_links` (`init.sql:1253-1269`), link routes in `community-service/src/routes/links.ts`, default carry factors 0.40/0.60/0.50 (`links.ts:80`), `size_alert` 120/130/140 (`communities.ts:464-466`), split tables and 60/60 quorum/approval defaults, sister-feed query (`request-service/src/routes/requests.ts:466-530`).
- **Claim** (ADR-018:161-162): "Feed integration (feed-service): `GET /requests/curated?includeSisterCommunities=true`".
  - **Evidence**: no feed-service exists; the sister-community feed is in request-service `routes/requests.ts:466-530`.
  - **Changed in**: ADR-071 (Sprint 91) folded feed-service into request-service
  - **Suggested disposition**: amend: name request-service.
  - **Confidence**: high
- **Claim** (ADR-018:181-186): "The `split_proposals` table remains planned for Phase 2" / "PLANNED (Phase 2, not yet implemented)".
  - **Evidence**: built: `communities.split_proposals` etc. in `migrations/20260527-fission.sql`; the same record says so at line 202 and marks Phase 2 implemented at line 164.
  - **Changed in**: Sprint 69 fission (ADR-057)
  - **Suggested disposition**: amend: drop "remains planned".
  - **Confidence**: high
- **Claim** (ADR-018:146): `link_type` values `sister`, `parent_child`, `split_origin`.
  - **Evidence**: the CHECK also allows `fusion_origin` (`init.sql:1266`).
  - **Changed in**: ADR-058 fusion (`20260527-fusion.sql`)
  - **Suggested disposition**: amend (minor)
  - **Confidence**: high
- **Status**: Phases 1 and 2 are both built per the record itself; Status could be Implemented (Phase 3 planned).

### ADR-019: Referral Chain Trust System — Status in file: Implemented (Phase 1 — invitation tracking and trust path integration)
Verdict: STALE
Phase 1 exists: invitation codes in `auth.user_invitations` (`init.sql:924-936`) served by `services/social-graph-service/src/routes/invitations.ts` and `services/invitationGeneration.ts`; the profile shows "Your invitation chain" (`apps/frontend/src/pages/profile.tsx:715-740`).
- **Claim** (ADR-019:14, 108, 113): your voucher's identity stays private unless they choose to share it.
  - **Evidence**: `GET /communities/:id/members` returns `invited_by` and `invited_by_name` to every member, and to any signed-in non-member (Sprint 152 correction, BUG-117: the default active list does not check membership) (`community-service/src/routes/members.ts:53-58`; `utils/memberVisibility.ts` strips only email and join message). The People tab shows "Invited by {name}" to ordinary members (`apps/frontend/src/components/community/tabs/ActiveTab.tsx:187-196`).
  - **Changed in**: present since 1ba1240a 2025-11-22 (before the ADR); never matched the record
  - **Suggested disposition**: amend: say who invited whom is visible to fellow members (or raise as a privacy bug if the rule should stand).
  - **Confidence**: high
- **Claim** (ADR-019:169-228): schema `communities.referrals`, `communities.referral_flags`, `communities.invitation_codes`; endpoints `POST /communities/:id/referrals`, `GET …/referrals/my-chain`, `POST …/flag`.
  - **Evidence**: absent: none of these tables or routes exist (searched `referrals` in `init.sql` and `services/*/src` routers). The built design is `auth.user_invitations` + social-graph-service `/invitations`.
  - **Changed in**: never built as written
  - **Suggested disposition**: amend: mark the schema/API as the unbuilt proposal and name the real table and service.
  - **Confidence**: high
- **Claim** (ADR-019:12, 53-57): to refer you need 3 months' membership, 5 exchanges, prestige above baseline; at most 2-3 active referrals.
  - **Evidence**: `invitationGeneration.ts` has no tenure, exchange-count or active-referral cap check (only `MAX_ATTEMPTS = 3` for code collisions).
  - **Changed in**: not enforced in Phase 1; ADR-102 Sprint 147 amendment lets any active member create a code
  - **Suggested disposition**: amend: say these requirements are not enforced (plain words currently mentions only ADR-102 not mentioning them).
  - **Confidence**: high

### ADR-020: Trust-First Design Philosophy — Status in file: Accepted
Verdict: DOUBTFUL
Philosophy record; most of it is not code-checkable. Two concrete mechanisms named in plain words are not what the code does.
- **Claim** (ADR-020:14, 111-112): "Members can block others locally. Communities can vote to remove members."
  - **Evidence**: absent: no block feature (searched `user_blocks|blocked_user|blockUser|block_user` in `services/*/src`, `apps/frontend/src`, `init.sql`). Removal is a single admin action: `DELETE /communities/:communityId/members/:userId`, "Only admins can remove other members" (`community-service/src/routes/members.ts:291-337`); no removal vote.
  - **Changed in**: never built
  - **Suggested disposition**: amend: present these as intended, not as current behaviour; note admin-only removal.
  - **Confidence**: high
- **Claim** (ADR-020:197-201): engagement metrics are intentionally not measured.
  - **Evidence**: the curated feed logs a per-user `impression` for every request shown (`requests.feed_events`, `init.sql:2478-2488`; `logRequestImpressions` in `request-service/src/routes/requests.ts:833`).
  - **Changed in**: c15962cd 2026-04-03 "Sprint 43 — Feed Ranking v2 … interaction logging (ADR-048)"
  - **Suggested disposition**: amend: cross-reference ADR-048 and say impression logging exists (or reconcile the principle).
  - **Confidence**: medium (judgment whether impressions count as "engagement")

### ADR-021: Configurable Trust Path Filtering & Adaptive Trust Preferences — Status in file: Accepted
Verdict: STALE
- **Claim** (ADR-021:12, 58-61, 241-242): a community admin sets a default trust-path filter of 1-6 degrees (`communities.default_trust_path_filter`), default 3.
  - **Evidence**: absent: no `default_trust_path_filter` or `trust_path_filter_preference` anywhere in code or `init.sql` (`git log -S` hits docs only). Nearest equivalents: `community_configs.trust_path_max_hops` 1-5 (ADR-030) and per-user `auth.user_feed_preferences.feed_trust_network_max_degrees` 1-6 default 3 (`init.sql:864-869`, ADR-022).
  - **Changed in**: never built; the per-user part shipped under ADR-022/031 in 160ca2e1 2026-02-12
  - **Suggested disposition**: mark Superseded by ADR-022 (per-user limit) and ADR-030 (community hop limit); Phase 2 adaptive nudging unbuilt.
  - **Confidence**: high
- **Claim** (ADR-021:12, 65): personal limit 1-6 degrees, feed hides requests beyond it.
  - **Evidence**: the limit applies only to requests from outside your communities (`packages/shared/src/matching/utils.ts:315-340`), and `auth.social_distances.degrees_of_separation` is CHECK-limited to 1-4 (`migrations/009_social_graph.sql:54`), so 5 and 6 can never match. No UI sets the preference (no `feed_trust_network_max_degrees` / `preferences/feed` use in `apps/frontend` or `apps/mobile`); only `PUT /preferences/feed` in auth-service.
  - **Changed in**: 009 cap predates; UI never built
  - **Suggested disposition**: amend: effective range is 1-4; no member UI.
  - **Confidence**: high

### ADR-022: Multi-Tier Feed Architecture (Explore-Exploit Balance) — Status in file: Accepted
Verdict: STALE
The backend is built: `visibility_scope`/`visibility_max_degrees` on `help_requests`, `auth.user_feed_preferences`, `communities.default_request_scope` (migration `014_multi_tier_visibility.sql`), tier logic in `resolveSourceTier()` (`packages/shared/src/matching/utils.ts:315`) used by `request-service/src/routes/requests.ts:396-447, 653-660`.
- **Claim** (Status ADR-022:4, 489-490): "Phase 2: Feed Service Updates (Backlog)"; record only Accepted.
  - **Evidence**: three-tier logic shipped in request-service.
  - **Changed in**: 160ca2e1 2026-02-12 "implement ADR-031 unified trust-scored feed with multi-tier visibility"
  - **Suggested disposition**: amend status to Implemented (backend), noting UI gaps below.
  - **Confidence**: high
- **Claim** (ADR-022:12, 16, 116-148): requesters pick a circle; responders choose what they see; community admins set a default reach and encourage/discourage platform use.
  - **Evidence**: no frontend or mobile code sends `visibility_scope` or reads/writes feed preferences (searched `visibility_scope|trust_network|feed_show_platform|preferences/feed` in `apps/`). No API sets `default_request_scope` (only read, `requests.ts:1831,1863`); DB default is `'community'` (014:44), not the `'trust_network'` the record specifies (ADR-022:113 in Phase 1 schema). `encourage_platform_participation` and `origin_community_id` were never added. In practice members' requests are always community-scope; only simulation fixtures create wider ones (`simulation-service/src/scripts/rotateMariaStories.ts:81`).
  - **Changed in**: never built (ADR-031:436 left it as "Frontend TODO")
  - **Suggested disposition**: amend plain words: tiers exist in the backend only; members cannot choose a circle or opt in.
  - **Confidence**: high
- **Claim** (ADR-022:140, 147, Tier 3 SQL): platform requests filtered by the user's categories.
  - **Evidence**: `feed_platform_categories` is selected (`requests.ts:316`) but never applied; `resolveSourceTier` ignores it.
  - **Changed in**: not applied since 160ca2e1
  - **Suggested disposition**: amend (or treat as bug)
  - **Confidence**: high
- **Claim** (ADR-022:12, 150-173): Lever 3, per-request-type scope rules (e.g. moving help community-only, childcare max 2 degrees).
  - **Evidence**: absent: no `REQUEST_TYPE_RULES`/`max_scope` anywhere; request creation accepts any valid scope (`requests.ts:1861-1869`).
  - **Changed in**: never built
  - **Suggested disposition**: amend: mark unbuilt.
  - **Confidence**: high
- **Claim** (ADR-022:247-262): RLS policies `requests_insert` / `requests_select` relaxed by `visibility_scope`.
  - **Evidence**: only policy on `requests.help_requests` is `community_isolation` keyed on `app.current_community_id` (`init.sql:7074-7076`); cross-community filtering is application-level.
  - **Changed in**: not found
  - **Suggested disposition**: amend: drop or mark the policy SQL as unbuilt.
  - **Confidence**: medium
- **Claim** (ADR-022:10, 122): trust-network reach of 1 to 6 steps.
  - **Evidence**: `social_distances` caps degrees at 4 (`009_social_graph.sql:54`).
  - **Changed in**: cap present since migration 009
  - **Suggested disposition**: amend
  - **Confidence**: high
- **Claim** (ADR-022:551): "Feed query logic in `services/feed-service/src/index.ts`".
  - **Evidence**: no feed-service; logic is in `services/request-service/src/routes/requests.ts`.
  - **Changed in**: ADR-071 (Sprint 91)
  - **Suggested disposition**: amend reference
  - **Confidence**: high

### ADR-023: Infrastructure Standardization and Environment Management — Status in file: Accepted
Verdict: STALE
- **Claim** (ADR-023:91-146, 191, 207-216): `/opt/karmyq/{env}` layout with secrets under `/opt/karmyq/secrets/{env}` symlinked in; `scripts/validate-env.sh`, `scripts/setup-secrets.sh`; `docs/environments/{env}/README.md` and `RUNBOOK.md`.
  - **Evidence**: absent: no `/opt/karmyq` in any script or workflow (`git log -S"/opt/karmyq"` hits docs only); no `validate-env.sh` / `setup-secrets.sh` in `scripts/`; no `docs/environments/`. Deployment uses one demo host at `$HOME/karmyq` (`scripts/deploy.sh:33`, CI `ci.yml:428`) with `.env.demo`; setup scripts hard-code `/home/ubuntu/karmyq` (`scripts/setup/setup-registry.sh:12-22`).
  - **Changed in**: never implemented
  - **Suggested disposition**: mark Deprecated (or Superseded by the actual single-demo-host model), keeping it as historical.
  - **Confidence**: high
- **Claim** (ADR-023:150-185): one `scripts/deploy.sh [staging|production]` that runs `pm2 restart … simulation-service` and checks pm2 logs.
  - **Evidence**: `scripts/deploy.sh` takes no environment argument; it runs migrations, builds all images on the server and `docker compose … up -d` (`deploy.sh:1-30, 144, 206, 234`); pm2 is used only for simulation.
  - **Changed in**: 2f088353 2026-01-20 "refactor: unified deployment system with production-ready Dockerfiles" (and later)
  - **Suggested disposition**: as above
  - **Confidence**: high
- **Claim** (ADR-023:75-80): databases `karmyq_dev` / `karmyq_staging` / `karmyq_production`, owner `karmyq_user`.
  - **Evidence**: partial: owner `karmyq_user` everywhere; prod compose defaults `POSTGRES_DB` to `karmyq_production` (`docker-compose.prod.yml:219-221`); dev is still `karmyq_db` (`docker-compose.yml:11`, all dev `DATABASE_URL`s).
  - **Changed in**: not traced
  - **Suggested disposition**: amend: decision 1 only partly applied.
  - **Confidence**: high (repo); the live demo DB name could not be judged

### ADR-024: Synthetic User Simulation for Demo Environment — Status in file: Implemented (amended Sprint 117)
Verdict: DOUBTFUL
Sprint 117 amendment checks out: `services/simulation-service/src/fixtures/curatedDemo/` (manifest 36 people, `peopleTarget: 36`, six communities; `DEMO_RESET_MARKER` in `resetCoordinator.ts:27`; catalog-driven `tablePolicy.ts`). Five profiles exist (`src/profiles/index.ts`); deploy builds and restarts it (`scripts/deploy.sh:367-392`).
- **Claim** (ADR-024:61, Monitoring section): the simulation "provides observability through logs and metrics".
  - **Evidence**: simulation-service has no metrics server or Prometheus client (deps: `axios, bcryptjs, dotenv, jsonwebtoken, pg`); Prometheus still scrapes `host-gateway:9099` and the Grafana simulation dashboard queries `sim_*` series that nothing emits. Logs only.
  - **Changed in**: 12d6a146 2026-03-12 "remove legacy simulation/ directory" removed the 9099 exporter (added 3e54e4df 2026-03-03)
  - **Suggested disposition**: amend: logs only; note dead metrics target (see ADR-015).
  - **Confidence**: high
- **Claim** (ADR-024:507): only migration/schema/UI-catalog rows and `federation.local_instance` are preserved by the reset.
  - **Evidence**: `tablePolicy.ts` also preserves `communities.config_templates` (line 82) and `auth.skill_vocabulary` (line 54). The plain words cover skill vocabulary via ADR-099 but not config templates.
  - **Changed in**: not traced
  - **Suggested disposition**: amend (minor): list config templates.
  - **Confidence**: high
- **Claim** (ADR-024:24): "The record does not mark its four planned phases as built."
  - **Evidence**: Phases 1-3 substance exists (five profiles, business-hours weighting in `src/utils.ts`/`index.ts`, workflows for community creation, collectives, governance, messaging, match completion in `src/workflows/`). Phase 4 (ML) does not.
  - **Changed in**: n/a
  - **Suggested disposition**: amend: say Phases 1-3 are effectively built; also the embedded "Status: Proposed" section (line 475-477) should be marked historical.
  - **Confidence**: medium
- Minor: amendment names production function `allocateKarma`; it is now `allocateCompletedMatchKarma` in `packages/shared/src/projections/completedMatchStanding.ts` (ADR-096). Low priority.

### ADR-027: Docker Image Size Optimization (Deferred Technical Debt) — Status in file: Accepted
Verdict: STALE
- **Claim** (ADR-027:4 and Decision): image optimization is deferred; backend Dockerfiles are single-stage `npm run dev` images.
  - **Evidence**: every service Dockerfile is multi-stage (`AS builder`, final `npm install --omit=dev`, `CMD ["node","dist/index.js"]`), e.g. `services/auth-service/Dockerfile`; geocoding also runs as non-root.
  - **Changed in**: 2f088353 2026-01-20 "refactor: unified deployment system with production-ready Dockerfiles" (8 days after this record); pattern codified by ADR-028
  - **Suggested disposition**: mark Superseded by ADR-028 / commit 2f088353.
  - **Confidence**: high
- **Claim** (ADR-027:6, 30, 215-216): premise is the self-hosted registry of ADR-026, with push/pull costs.
  - **Evidence**: no ADR-026 file exists in `docs/adr/` or history; `docs/operations/SELF_HOSTED_REGISTRY.md` does not exist; `deploy.sh` builds images on the server and never pushes/pulls a registry (a `registry:2` container still exists in compose).
  - **Changed in**: not found
  - **Suggested disposition**: amend references / leave as historical.
  - **Confidence**: high
- Minor: table lists "Feed Service" (removed by ADR-071).

### ADR-028: NPM Workspace Package for Shared Code in Docker — Status in file: Accepted
Verdict: STALE (status only)
Checked `packages/shared/tsconfig.json` (rootDir `.`, excludes the three browser files), `packages/shared/package.json` (main/types/exports to `dist`), service tsconfigs (`include: ["src/**/*"]`, rootDir `./src` or inferred), every service Dockerfile follows the decided build order, geocoding stands alone.
- **Claim** (ADR-028:3 and plain words "decided, not marked as in place"): Accepted.
  - **Evidence**: the decision is fully in effect in all nine service Dockerfiles.
  - **Changed in**: 4f716025 2026-01-23 (platform-file removal), 449de13c 2026-01-29 (record written after the fix)
  - **Suggested disposition**: amend status to Implemented.
  - **Confidence**: high

### ADR-029: Test-Driven Development (TDD) Framework — Status in file: Implemented
Verdict: OK
Checked `scripts/git-hooks/pre-push` (integration only when Postgres reachable, unit+regression via `prepush-test-runner.js` blocking, TDD reported only), root `package.json` tier scripts incl. `test:tdd` with `--continue=always`, `scripts/promote-tdd-tests.js`, `tests/{unit,regression,tdd}` in services and apps.

### ADR-030: Community Configuration System (Phase 1) — Status in file: Accepted
Verdict: STALE
Checked `communities.community_configs` and `config_templates` (three seeded templates, `init.sql:7146-7148`), all five routes in `community-service/src/routes/config.ts`, founder-only update via `creator_id` (`config.ts:123-141`), `community.config.created/updated` events, frontend `CommunityConfigEditor.tsx`, `pages/communities/config-templates.tsx`, `configs/public.tsx`.
- **Claim** (ADR-030:3; plain words "Accepted, not marked in place"): Accepted.
  - **Evidence**: Phase 1 is shipped end to end, backend and UI.
  - **Changed in**: migration 011 and related commits, Feb 2026
  - **Suggested disposition**: amend status to Implemented (Phase 1).
  - **Confidence**: high
- **Claim** (ADR-030:117-119): DB constraint `trust_weights_sum` requires depth + breadth = 1.0.
  - **Evidence**: constraint dropped in `migrations/019-trust-config-fields.sql:20` and absent from `init.sql`; only the app validator still enforces it (`services/config-validator.ts:243-248`).
  - **Changed in**: 00336942 2026-02-27 "ADR-037 + ADR-038 + ADR-039 fully implemented"
  - **Suggested disposition**: amend: enforced in code only.
  - **Confidence**: high
- **Claim** (ADR-030:375-377): "Future: ADR-031 (User Preference Layer), ADR-032 (Trust Computation), ADR-033 (Karma Computation)".
  - **Evidence**: those numbers are now Unified Trust-Scored Feed, Server-Driven UI and Offer Fulfillment.
  - **Changed in**: n/a
  - **Suggested disposition**: amend cross-references (e.g. ADR-037/035).
  - **Confidence**: high

### ADR-031: Unified Trust-Scored Feed & Community Specialization — Status in file: Accepted
Verdict: STALE
Checked feed weights and `normalizeRankingWeights` (`request-service/src/routes/requests.ts:346-386`), `scoreTrustDistance` (`packages/shared/src/matching/utils.ts:262-272`: 1→100, 2→75, 3→50, 4→25, null→10), `auth.social_distances` batch query (`requests.ts:551-561`), `resolveSourceTier`, `/preferences/feed` routes, cross-community karma cap (`MAX_COMMUNITIES_PER_KARMA_AWARD = 3`, `packages/shared/src/projections/completedMatchStanding.ts:121`).
- **Claim** (ADR-031:23, 334): plain words "marks three of four build steps done"; Phase 1 (cross-community karma) has no done marker.
  - **Evidence**: Phase 1 shipped in the same commit as the others (`getSharedRequestCommunities … LIMIT 3`) and now lives in `selectStandingCommunities` (ADR-096).
  - **Changed in**: 160ca2e1 2026-02-12 "implement ADR-031 … Implements all 4 phases"
  - **Suggested disposition**: amend: all four phases built (backend); status to Implemented with the UI gap noted.
  - **Confidence**: high
- **Claim** (ADR-031:402, 436): Communities can set a default scope; frontend visibility selector and feed-preferences panel are a "Frontend TODO".
  - **Evidence**: still not built (no `visibility_scope` / feed-preference code in `apps/frontend` or `apps/mobile`); no API writes `default_request_scope`. Phase 3's frontend TODO, by contrast, is partly done: `TrustPathBadge` renders on feed cards (`components/Feed/RequestCard.tsx:5-33`) and `KarmaBadge.tsx` exists.
  - **Changed in**: not built since 160ca2e1
  - **Suggested disposition**: amend: say members cannot choose scope or preferences; update the Phase 3 TODO.
  - **Confidence**: high
- **Claim** (ADR-031 §6 lines 288-310; §3 lines 192-197, 607-620): community `skill_demand` column and bonus; `POST /social-graph/trust-distances/batch`.
  - **Evidence**: absent: no `skill_demand` in `init.sql` or code; no trust-distances route in social-graph-service (the feed reads `auth.social_distances` directly, as Phase 3 text says).
  - **Changed in**: never built
  - **Suggested disposition**: amend: mark §6 and the batch endpoint as unbuilt/replaced.
  - **Confidence**: high

### Batch summary
- OK: ADR-029
- STALE: ADR-015, ADR-017, ADR-018, ADR-019, ADR-021, ADR-022, ADR-023, ADR-027, ADR-028 (status only), ADR-030, ADR-031
- DOUBTFUL: ADR-016, ADR-020, ADR-024
- COULD NOT JUDGE: none

Status fixes suggested: ADR-022, ADR-028, ADR-030, ADR-031 Accepted → Implemented (backend); ADR-027 → Superseded (ADR-028 / 2f088353); ADR-021 → Superseded (ADR-022 + ADR-030); ADR-023 → Deprecated. Highest-impact findings: Prometheus has no service metrics and a dead simulation target (015/024); "Invited by" is shown to all members despite the privacy claim (019); the trust-network and platform feed tiers have no member UI, so in practice only simulation creates wider-scope requests (021/022/031); the degree cap is 4, not 6 (021/022).

---

### ADR audit — batch 3 (ADR-032 to ADR-045)

Checked against master @ ee0840f4. Read-only.

### ADR-032: Server-Driven UI - Database-Driven Request Type Schemas — Status in file: Accepted
Verdict: STALE

- **Claim** (ADR-032:3, :19, :554): Status "Accepted" ("decided, not marked as in place"), while its own conclusion says Phases 1 and 2 are deployed.
  - **Evidence**: `services/request-service/src/services/SchemaService.ts`, `src/routes/schemas.ts`, `src/routes/admin-schemas.ts` (all 9 admin routes), migration `015_ui_schemas_dynamic.sql`, `scripts/seed-ui-schemas.ts`, frontend `apps/frontend/src/pages/admin/schemas/{index,new}.tsx`, `[id]/{edit,versions}.tsx`; RequestWizard.tsx:122 fetches `GET /schemas/:type` live.
  - **Changed in**: 483ae889 2026-02-15 "Phase 1 - Server-Driven UI database backend"; e15ef5fc 2026-02-18 "Phase 2 - Admin UI".
  - **Suggested disposition**: amend: Status Implemented (Phases 1–2), with Phases 3–4 listed as not built.
  - **Confidence**: high
- **Claim** (ADR-032:245-267, SchemaService header): a three-layer cache, in-memory then Redis (`schema:{type}:{variant}`) then DB.
  - **Evidence**: SchemaService.ts:35-43, 220-239 has only an in-memory `Map`. No Redis client is used anywhere in SchemaService or the schema routes. "Redis" appears only in the file's header comment (line 7).
  - **Changed in**: never built; 483ae889 2026-02-15 shipped the header comment without a Redis layer.
  - **Suggested disposition**: amend: there is one in-memory cache per instance with a 1-hour TTL, and no Redis layer.
  - **Confidence**: high
- **Claim** (ADR-032:272-276): variant bucket = `md5(type:user_id)`.
  - **Evidence**: SchemaService.ts:172 uses `sha256`.
  - **Changed in**: 0c2893dd 2026-02-24 "security: remediate CodeQL alerts (... crypto ...)".
  - **Suggested disposition**: amend (md5 → sha256; the bucketing is otherwise the same).
  - **Confidence**: high
- **Claim** (ADR-032:11, :139, :168): A/B tests, "different members see different versions of one form" (variant chosen by `?user_id=`).
  - **Evidence**: no client sends `user_id`. `requestService.getSchema(type)` (apps/frontend/src/lib/api.ts:558-559) calls `/schemas/${type}` with no query, and RequestWizard.tsx:122 is its only caller. With no userId, `selectVariant` (SchemaService.ts:167) always returns the first variant, so a variant can be created but is never served.
  - **Changed in**: not found (never wired).
  - **Suggested disposition**: amend: the variant machinery exists, but no client selects a variant, so A/B is not in effect.
  - **Confidence**: high
- **Claim** (ADR-032:311): Phase 2 dependencies `dnd-kit`, `monaco-editor`, `diff-viewer`, and a `/admin/schemas/[id]/preview` page.
  - **Evidence**: none of the three is in apps/frontend/package.json. There is no `preview.tsx`; preview is a tab inside `[id]/edit.tsx:63`. Reordering is done by hand-rolled splice (edit.tsx:274-296). The frontend `validateSchema` posts to `/schemas/:type/validate` (api.ts:488, called from edit.tsx:306), but the backend has no such route (schemas.ts has only `GET /` and `GET /:type`).
  - **Changed in**: not found.
  - **Suggested disposition**: amend the Phase 2 description. Note that the admin "validate" call hits a missing endpoint (Phase 4 was never built).
  - **Confidence**: high
- **Claim** (ADR-032:467): Related ADR "`[ADR-001](ADR-001-postgresql-schemas.md)` - PostgreSQL Schema Architecture".
  - **Evidence**: no such file. ADR-001 is `ADR-001-natural-language-location-parsing.md`.
  - **Changed in**: n/a
  - **Suggested disposition**: amend (broken link; point at ADR-003 or drop it).
  - **Confidence**: high

### ADR-033: Offer Fulfillment Workflow — Status in file: Proposed
Verdict: STALE

- **Claim** (ADR-033:3, :20, :22): Status Proposed, "Nothing is decided yet." Plain words reads as though nothing was built.
  - **Evidence**: Phase 2 and part of Phase 3 shipped three days after the proposal. Migration `016-match-fulfillment.sql` adds `requests.matches.scheduled_at` and `travel_time_minutes` (init.sql:2619-2642). matches.ts:347-377 sets `scheduled_at` from the ride `departure_time` on accept. `services/cleanup-service/src/jobs/matchReminderJob.ts` runs a 15-minute cron (cleanup index.ts:281) that publishes `match_reminder`, which notification-service handles (subscriber.ts:270). `FulfillmentPanel.tsx` builds Google Calendar and Google Maps links.
  - **Changed in**: dd79d942 2026-02-24 "feat(fulfillment): type-aware post-accept workflow with calendar, maps, and reminders".
  - **Suggested disposition**: amend: mark Phases 2–3 (ride) as partly implemented by dd79d942, or set Status Implemented (partial). Fix the "Does it still hold?" paragraph, which mentions ADR-101's reminder events but never says this record's reminder is live.
  - **Confidence**: high
- **Claim** (ADR-033:14, :58, :122): day-before reminder.
  - **Evidence**: matchReminderJob.ts:7-31 fires when `scheduled_at - travel_time_minutes` falls within the next 15 minutes, which is a departure-time reminder, not a day-before one.
  - **Changed in**: dd79d942 2026-02-24 (built differently from the proposal).
  - **Suggested disposition**: amend.
  - **Confidence**: high
- **Claim** (ADR-033:59, :66, :69): the day-of tile surfaces first, and the "Plan Route" / add-to-calendar steps.
  - **Evidence**: the calendar and maps UI lives in `FulfillmentPanel.tsx`, which is rendered only by `OfferItem.tsx` and `UpcomingPanel.tsx`. Nothing in apps/frontend/src imports either of those two components, so the panel cannot be reached.
  - **Changed in**: 50879c89 2026-03-21 "Sprint 34 — UX Redesign Navigation & Feed Foundation" removed the last imports.
  - **Suggested disposition**: amend: record that the fulfillment UI shipped, then was orphaned in Sprint 34. Only the backend reminder remains in effect.
  - **Confidence**: high
- Phase 4 (`workflow` on UISchema) is absent from packages/shared/src/schemas/ui/types.ts, which is consistent with Proposed.

### ADR-034: Multi-Layer Trust Path Computation — Status in file: Implemented
Verdict: STALE

- **Claim** (ADR-034:10, :40): exchange layer "up to 4 steps long", BFS max depth 4.
  - **Evidence**: pathComputation.ts:84-93 sets `MAX_DEPTH = 3` ("Max depth: 3 degrees of separation").
  - **Changed in**: f035ba4d 2026-05-06 "Sprint 52 — trust-path visibility" ("Cap computeShortestPath MAX_DEPTH to 3 (matching TrustPathBadge display limit)"). ADR-085 mentions an exactly-3° ordering fix but not the 4→3 cap.
  - **Suggested disposition**: amend (depth 3, citing f035ba4d).
  - **Confidence**: high
- **Claim** (ADR-034:10, :47-48): the community layer goes "through its admin or creator"; 1° if one user is the admin, otherwise 2° through the admin.
  - **Evidence**: pathComputation.ts:315-350. `computeCommunityPath` returns `[source, target]` with `degrees: 2` always. No admin is inserted, "even when one endpoint administers the community".
  - **Changed in**: b5b9a097 2026-07-15 "Sprint 119 PR A: Truthful Surfaces" (removed the admin anchor and the 1° case).
  - **Suggested disposition**: amend the plain words and Layer 2 (co-membership, always 2°, no intermediary). ADR-085's "reworded" mention does not cover this.
  - **Confidence**: high
- Other checks hold: three-layer order (`computeTrustPath` at :466-480); invitation BFS depth 3 on `auth.user_invitations`; 7-day TTL in `auth.social_distances`; invalidation on completion (subscriber.ts:57) and on endorsement (endorsementReconcile.ts:91); routes `GET /paths/:targetUserId` and `POST /paths/batch`; `TrustPathBadge.tsx` and `useTrustPath.ts` exist.

### ADR-035: Karma Allocation Strategy and Trust Score Abstraction — Status in file: Implemented
Verdict: STALE

- **Claim** (ADR-035:11, :48, :109): the pool is "15 by default" (`BASE_KARMA_POOL = 15`).
  - **Evidence**: packages/shared/src/projections/completedMatchStanding.ts:133 has `DEFAULT_KARMA_POOL = 100`. At the ADR's own commit, karmaService used `KARMA_DEFAULTS.BASE_KARMA_POOL: 100` (2ae51e51:karmaService.ts:21, :126), so the "15" was wrong from the start. The file also notes that a community's `base_karma_pool_per_request` is read but ignored (:124-131).
  - **Changed in**: 160ca2e1 2026-02-12 (BASE_KARMA_POOL: 100, before this ADR). It is still 100 after 9083a79a 2026-09-03 (Sprint 126).
  - **Suggested disposition**: amend the plain words and Decision: pool 100. Note that the per-community pool setting is ignored.
  - **Confidence**: high
- **Claim** (ADR-035:11, :51, :53): total karma is "always" exactly the pool; rounding sums "exactly to the pool".
  - **Evidence**: `allocateCompletedMatchKarma` (completedMatchStanding.ts:186-247) multiplies each community's share by a request-type `karma_multiplier` and rounds to `adjustedTotal`, not to `totalPool`. Splits are also not forced to sum to 100. The questionnaire's `asking_is_brave` choice sets 60/60 (migration 20260404-trust-questions.sql), which pays 1.2× the pool. Milestone bonuses (15/25/50/100, :106-115) are added on top. Awards are capped to 3 communities chosen by the helper's prior karma (:121, :174-183).
  - **Changed in**: b4ef4978 2026-05-21 "Sprint 62 — platform coherence" (multipliers). The split CHECK never required a sum of 100.
  - **Suggested disposition**: amend: pool × multiplier × (split sum / 100), plus milestones, capped at 3 communities.
  - **Confidence**: high
- Plain-words "ADR-037 replaced the trust-score formula" and the ADR-096 move are accurate.

### ADR-036: Private Feedback Model — Trust Without Rating Economies — Status in file: Accepted
Verdict: STALE

- **Claim** (ADR-036:4, :15): Status Accepted, "decided, not marked as in place".
  - **Evidence**: `POST /reputation/feedback` (reputation.ts:329) exists, no GET returns ratings or averages, and ratings feed `getWeightedAvgFeedback` into trust (karmaService.ts:41, :209).
  - **Changed in**: ba634616 2026-02-25 "private feedback rating after match completion (ADR-036)".
  - **Suggested disposition**: amend Status to Implemented.
  - **Confidence**: high
- **Claim** (ADR-036:83): the star picker lives in `UpcomingPanel.tsx`.
  - **Evidence**: UpcomingPanel is imported nowhere. The live path is `submitExchangeRating` (apps/frontend/src/utils/completion.ts:40), used by CommitmentsTab, CompletedExchangePanel and Feed/DecisionBand.
  - **Changed in**: 50879c89 2026-03-21 (UpcomingPanel orphaned); 5425f8cb 2026-06-10 Sprint 92 (completion.ts).
  - **Suggested disposition**: amend the Implementation pointer.
  - **Confidence**: high

### ADR-037: Multi-Signal Trust Score — Status in file: Implemented
Verdict: STALE (minor)

- **Claim** (ADR-037:152-161): `trust_depth_weight` and `trust_breadth_weight` default 0.5 / 0.5, as "JSONB fields".
  - **Evidence**: they are typed columns with defaults 0.60 / 0.40 (init.sql:1122-1123; migration 011:33-34, unchanged since). trustScoreStrategy.ts:30-31 also documents 0.6 / 0.4. In the live path the weights come from per-user evolved params (`getCachedEffectiveParams`, karmaService.ts:41-52, ADR-046), not straight from the community config.
  - **Changed in**: never 0.5; per-user evolution came with Sprint 32 (ADR-046).
  - **Suggested disposition**: amend the defaults to 0.6 / 0.4 and add a pointer to ADR-046 in "Does it still hold?".
  - **Confidence**: high
- The formula in trustScoreStrategy.ts:71-112 matches the ADR exactly (volume / quality / depth / breadth / bonus / floor). Score 0 cold start and the "Provided help" / "Received help" contract hold.

### ADR-038: Cross-Community Trust — Carry Model — Status in file: Implemented
Verdict: DOUBTFUL

- **Claim** (ADR-038:12, :44-49): with no local exchanges, "your score there gets a floor" from your best other-community score.
  - **Evidence**: the carry is applied only in `getUserTrustScore` (karmaService.ts:190-238), the read path, whose only HTTP caller is the self-only `GET /reputation/trust/:userId/:communityId` (reputation.ts:143-151, ADR-082). The stored `reputation.trust_scores.score` written by `updateTrustScore` (karmaService.ts:45-60) has no carry. Consumers such as the provider reach floor (request-service providerReachService.ts:103) and dibs (dibsDb.ts:221) read the stored score, so carried trust affects only what a member sees about themselves.
  - **Changed in**: 00336942 2026-02-27 (implemented read-only from the start).
  - **Suggested disposition**: amend: the carry is a display floor on the self view only, not used for gating or ranking. Alternatively, open a fix.
  - **Confidence**: medium-high
- The trigger is now `recent_interactions == 0` (12-month window, karmaService.ts:230), which resolves ADR-039's open question 3. Defaults 0.40 / 59 / enabled and the active-membership scope (trustCarryDb.ts:17-24) hold.

### ADR-039: Trust Score Decay Consistency — Status in file: Implemented
Verdict: STALE

- **Claim** (ADR-039:10, :14, :107-114): older ratings "count for less"; if you step away the score "fades smoothly"; quality drops to about 50% at 6 months and about 6% at 24 months.
  - **Evidence**: `calculateWeightedAvgFeedback` (feedbackDb.ts:10-45) computes a normalized weighted mean (Σw·r / Σw). Recency changes only the relative weight of old against new ratings. A dormant member whose ratings are all old keeps the full average, so their quality score does not fade. The volume and bonus terms drop at the 12-month boundary, a step rather than a smooth fade. Depth and breadth (`getTrustMetrics`, trustMetricsDb.ts:24-64) are all-time, with no window.
  - **Changed in**: as built in 00336942 2026-02-27.
  - **Suggested disposition**: amend: the quality weighting is relative, not an absolute decay; volume uses a hard 12-month window; depth and breadth do not decay. Correct the 24-month example.
  - **Confidence**: high
- **Claim** (ADR-039:16, :120-129): the carry trigger is listed as an open question.
  - **Evidence**: resolved in code (karmaService.ts:230 uses the 12-month `recentInteractions === 0`).
  - **Changed in**: 00336942 2026-02-27.
  - **Suggested disposition**: amend (mark open question 3 resolved).
  - **Confidence**: high

### ADR-040: Community Trust Score — Status in file: Implemented
Verdict: OK. The formula (40 / 30 / 30, 0.5/0.5 sub-signals, 90-day window, 0.60 / 0.40 defaults) matches communityTrustService.ts:12-148. The route `GET /reputation/community-trust/:communityId` exists. The daily cron runs through healthMetricsService.ts:121. The plain words already flag ADR-082 superseding the "public" visibility section.

### ADR-041: Two-Layer Mutual Aid + Professional Services — Status in file: Accepted
Verdict: STALE

- **Claim** (ADR-041:3, :25): Status Accepted.
  - **Evidence**: Layer 2 is fully shipped: `requests.provider_profiles`, `provider_ride_details`, `reputation.provider_reviews`, `provider_trust_scores` (init.sql:2700, 2739, 2354); routes in request-service providers.ts and reputation-service providerReviews.ts.
  - **Changed in**: 89d2cbe2 2026-02-27 "feat(providers): ADR-041/042 neighborhood service provider layer".
  - **Suggested disposition**: amend Status to Implemented.
  - **Confidence**: high
- **Claim** (ADR-041:25-27): "ADR-095 is itself only Accepted. It would make a community's listing switch, minimum personal trust score and allowed kinds of service decide…". ADR-092 says the settings "were not enforced".
  - **Evidence**: request-service/src/services/providerReachService.ts enforces all three columns and is served by `GET /providers/community/:communityId` (providers.ts:110). Every provider and provider-trust route now requires `authMiddleware`.
  - **Changed in**: f1197a17 2026-08-19 "Sprint 125: provider standing, authenticated directory…".
  - **Suggested disposition**: amend the plain words to say the reach gate is in effect. ADR-095's own Status (Accepted) also looks stale (outside this batch).
  - **Confidence**: high
- The API table marks `GET /reputation/provider-trust/:id` and `provider-reviews/:id` as Public. Both are `authMiddleware` now (providerReviews.ts:75, :103), per f1197a17. The Sprint 125 note covers only the directory, so amend the table too.

### ADR-042: Provider Trust Score — Status in file: Implemented
Verdict: STALE (plain words only)

- **Claim** (ADR-042:20): "ADR-095, marked Accepted, would end open access to the provider directory and … this score's route."
  - **Evidence**: already done. providerReviews.ts:75 has `GET /provider-trust/:providerId` with `authMiddleware`, and the directory routes are authenticated (providers.ts:19).
  - **Changed in**: f1197a17 2026-08-19 Sprint 125.
  - **Suggested disposition**: amend ("would" becomes "did", citing f1197a17).
  - **Confidence**: high
- The 60/30/10 formula, the Sprint 139 completed/(completed+cancelled) denominator, the 03:30 provider phase (cron/trustScoreRefresh.ts:77, :89) and the UNIQUE(match_id, reviewer_id) constraint (init.sql:3835) all hold. `response_rate` is never written, so it is still 0, as the ADR says.

### ADR-043: Three-Score Model — Karma, Personal Trust, and Provider Trust — Status in file: Implemented
Verdict: STALE (minor)

- **Claim** (ADR-043:50-51): personal-trust inputs are "weighted feedback ratings (helpfulness / responsiveness / clarity)", with "Default: 60% depth, 40% breadth with feedback bonus".
  - **Evidence**: the sub-ratings were dropped as dead data (ADR-035 Sprint 134 note). The formula is volume + quality + depth + breadth + bonus (trustScoreStrategy.ts:71-112), using a single 1–5 rating and per-user evolved weights (ADR-046).
  - **Changed in**: 47c9a323 2026-10-27 "drop dead feedback data… (BUG-070)".
  - **Suggested disposition**: amend the Score 2 description.
  - **Confidence**: high
- **Claim** (ADR-043:59, :62): provider completion is "completed / accepted"; provider trust is visible to "anyone… (public)".
  - **Evidence**: the Sprint 139 denominator is completed/(completed+cancelled) (providerTrustService.ts:66-76). Routes are authenticated (f1197a17).
  - **Changed in**: Sprint 139 (ADR-042 amendment); f1197a17 2026-08-19.
  - **Suggested disposition**: amend.
  - **Confidence**: high
- Independence holds: reputation-service reads `provider_trust_scores` only in providerTrustService.ts and providerReviews.ts.

### ADR-044: Community Trust Model Questionnaire — Status in file: Implemented
Verdict: STALE

- **Claim** (ADR-044:13, :31, :121, :134): "Pure frontend change — no backend modifications, no new migrations." Mappings live in `trust-model.ts`, so changing them is "a single-file change". "No later record changes it."
  - **Evidence**: questions and choices are database rows. Migration `20260404-trust-questions.sql` creates `communities.trust_questions` and `trust_question_choices` (`config_delta` JSONB). community-service `routes/trust-questions.ts` serves GET and platform-admin CRUD (community-service index.ts:79-85, ADR-105). The frontend loads them through `useTrustQuestions` (CommunityTrustQuestionnaire.tsx:2, :20) and maps them in `lib/answersToConfig.ts`. Revisit lives in `components/community/tabs/ProfileTab.tsx`, not `communities/[id].tsx`.
  - **Changed in**: 52db2fc9 2026-04-05 "feat(trust-config): externalize questionnaire to DB…". ADR-102 and ADR-105 mention the trust-questions routes only for authorization.
  - **Suggested disposition**: amend: questions are database-driven and platform-admin-editable; update the file pointers and the "Does it still hold?" paragraph.
  - **Confidence**: high
- **Claim** (ADR-044:10-11, :71-77): Q5 "How long should acts be remembered?" sets the karma and trust decay half-lives, so a community's "memory of past help may come from these answers".
  - **Evidence**: no scoring code reads `karma_decay_half_life_days` or `trust_decay_half_life_days`. The only references are community-service validators and routes and frontend editor files. Karma decay is a fixed 6 months (karmaService.ts:102, :151; disclosureAuth.ts:24). Trust uses a fixed 12-month window and 6-month half-life (ADR-039). cleanup's reputationDecayJob is a no-op (reputationDecayJob.ts:13-28). The Q5 answer is stored but has no effect.
  - **Changed in**: not found (never consumed).
  - **Suggested disposition**: amend: Q5 settings are stored but not yet in effect; or open a fix.
  - **Confidence**: high
- The answer→config values in the DB seed match the ADR tables exactly.

### ADR-045: Network Cohesion Score — Status in file: Implemented
Verdict: STALE

- **Claim** (ADR-045:9, :38, :58): members are those active in the last 90 days, and density = actual directed edges / N(N−1).
  - **Evidence**: networkCohesionService.ts:26-33 counts members with `joined_at > NOW() - 90 days`, meaning recent joiners, not recently active members. Edges come from every member's completed matches in the window (:44-53), so N and the edge set describe different people. Density is the undirected 2E/(N(N−1)) (:91-92) and can exceed 1 in an established community; only the final score is clamped.
  - **Changed in**: 2d2edb20 2026-03-10 "Sprint 22: add network cohesion endpoint" (13a2aa7f "fix … density window" kept `joined_at`).
  - **Suggested disposition**: amend: describe the actual definition, and flag the `joined_at` choice as a likely defect.
  - **Confidence**: high
- **Claim** (ADR-045:75-84): PathScore = 1 / avg shortest path over the help graph, capped at 1.
  - **Evidence**: :117-131 reads `AVG(degrees_of_separation)` from `auth.social_distances`, the trust-path cache filled by feed lookups (7-day TTL, platform-wide BFS). It computes `pathScore = max(0, 1 − avg/4)`. No BFS is run on the window's help graph.
  - **Changed in**: 2d2edb20 2026-03-10 (as built).
  - **Suggested disposition**: amend the formula and data source.
  - **Confidence**: high
- **Claim** (ADR-045:139-143): `calculateNetworkCohesion` and `calculateAllNetworkCohesionScores`; the route lives in `routes/reputation.ts`.
  - **Evidence**: the function is `computeNetworkCohesion`, and there is no `calculateAll…`. Daily storage happens inside `calculateCommunityTrustScore` (communityTrustService.ts:162-170). The route is in `routes/health.ts:150` and is computed on demand. The UI is in `StewardRequestsAdmin.tsx` under the Stewardship tab.
  - **Changed in**: 2d2edb20 2026-03-10.
  - **Suggested disposition**: amend the file pointers.
  - **Confidence**: high

### Batch summary
- OK: ADR-040
- STALE: ADR-032, ADR-033, ADR-034, ADR-035, ADR-036, ADR-037 (minor), ADR-039, ADR-041, ADR-042 (plain words only), ADR-043 (minor), ADR-044, ADR-045
- DOUBTFUL: ADR-038
- COULD NOT JUDGE: none
- Wrong Status: ADR-032 (Accepted, Phases 1–2 shipped), ADR-033 (Proposed, partly shipped then UI orphaned), ADR-036 (Accepted, shipped), ADR-041 (Accepted, shipped). Outside this batch: ADR-095 is still Accepted although Sprint 125 (f1197a17) shipped it.

---

### ADR audit — batch 4 (ADR-046 to ADR-058)

Repo checked at master `ee0840f4`. Paths below are relative to the repo root.

### ADR-046: Trust Model Evolution — Status in file: Implemented
Verdict: OK
Checked: `reputation.user_trust_configs`, `user_trust_evolution_log` and `user_trust_preferences` exist in init.sql. The five signals and their deltas match `SIGNAL_NUDGES` in `services/reputation-service/src/services/trustEvolutionService.ts:44-62`. The bounds (0.05–0.95 prior), the 7-day cooldown and the global opt-out gate are as described. `updateTrustScore` in `karmaService.ts:42` uses `getCachedEffectiveParams`, with a TTL of 14400 s (`effectiveParamsCache.ts:11`). The curated feed uses `cross_community_prior × 100` for null-degree requesters (`request-service/src/routes/requests.ts:647-651`). Evolution defaults to on (`evolution_enabled DEFAULT true`, init.sql:2412), and the plain-words text already reflects that.

### ADR-047: Community Evolution Engine — Status in file: Implemented
Verdict: OK
Checked against `communityEvolutionService.ts`: median member deltas, `PRIOR_DAMPING = 0.30`, interaction-rate damping (0 / 0.5 / 1.0), karma split ±1, and hops ±1 only after 3 same-direction cycles, clamped to 1–5. The 30-day cooldown and minimum of 3 members are also there. The job is consumed on `karmyq-community-evolution` (`events/subscriber.ts:36-39`). The community toggle and summary are in `ProfileTab.tsx`. Both flags default to true in init.sql. Side note, not a stale claim: the frontend API helper `getCommunityEvolutionHistory` exists, but no page calls it, so stewards see a summary and not the full history. Separately, nothing outside the evolution engine and config screens reads `trust_path_max_hops`.

### ADR-048: Feed Ranking v2 — 7-Signal Formula + Interaction Logging — Status in file: Implemented
Verdict: STALE (the builders section only; the plain-words section is accurate)
- **Claim** (ADR-048:54, 57): `priorInteractionScore` comes from a batch query on `social_graph.connections`, scoring 100 for exchange, 50 for community and 0 otherwise.
  - **Evidence**: `services/request-service/src/routes/requests.ts:580-600` reads `social_graph.trust_edges_live.current_weight` (MAX per requester). `scorePriorInteraction` in `services/request-service/src/services/unifiedFeed.ts:98-101` maps it to `round(weight*10)`, clamped 0–100. It no longer reads connections and no longer uses 0/50/100.
  - **Changed in**: c5954d16 2026-06-04 "Sprint 85: Unified Feed — Dashboard Home (ADR-066) (#58)"
  - **Suggested disposition**: amend. Add an ADR-066 amendment banner next to the existing ADR-082 one, and annotate the table row and the "Prior interaction scoring" line. Plain words line 26 already says this.
  - **Confidence**: high
- **Claim** (ADR-048:27, plain words): ADR-053 is listed as "Accepted".
  - **Evidence**: see ADR-053 below. Its decision is shipped, so this cross-reference repeats a wrong status.
  - **Changed in**: n/a
  - **Suggested disposition**: update the label once ADR-053's status is fixed.
  - **Confidence**: medium
- Still correct: default weights (`packages/shared/src/matching/utils.ts:130-138`), recency buckets (`scoreRecency`, utils.ts:279-290), the weight-sum throw (utils.ts:162), and the three `feed_events` inserts (requests.ts:168, matches.ts:278, 660).

### ADR-049: Error Visibility — `error_type` Discriminator and `X-Request-Id` Convention — Status in file: Implemented
Verdict: DOUBTFUL (minor; the core claims hold)
- **Claim** (ADR-049:31, 54, 57, and plain words line 15 "Every reply"): "All 11 services … benefit automatically" and every response carries `X-Request-Id`.
  - **Evidence**: `requestLoggingMiddleware` (`packages/shared/utils/logger.ts:263, 284-297`) is wired into only 8 services: auth, cleanup, community, messaging, notification, reputation, request and social-graph. `services/geocoding-service` (plain JS, `index.js`/`src/geocodingApp.js`) and `services/simulation-service` do not use it. The repo has 10 services, not 11.
  - **Changed in**: not found. Both services predate the ADR, so the claim was overstated from the start.
  - **Suggested disposition**: amend. Say it covers "the TypeScript HTTP services using the shared middleware (8 of 10)", or wire geocoding in.
  - **Confidence**: medium
- Still correct: `error-visibility.json` has the 5 panels as described, and `ErrorBoundary` with `refId` is in `apps/frontend/src/pages/_app.tsx`.

### ADR-050: Group Communities as a Distinct Community Type — Status in file: Implemented
Verdict: STALE (plain words)
- **Claim** (ADR-050:13, 34): karma and trust for group activities are "deferred to Sprint 49", and plain words says "The record does not say whether the deferred work happened."
  - **Evidence**: it never happened. `services/community-service/src/routes/activities.ts:227-228` says "karma this sprint = event emit only". The `activity_joined` event is listed in `UNCONSUMED_EVENTS` in `packages/shared/events/routes.ts:44-45`, meaning it is published and handled by no service. Nothing in reputation-service or social-graph-service processes activities, and `trust_edges.event_count` is never written (see ADR-054). Sprint 49 (d1415aaf) was a new-user-journey sprint.
  - **Changed in**: not found. It was never implemented. 36a9972f 2026-10-16 "fix(events): per-consumer event queues (BUG-060, BUG-066, ADR-101)" formally marked the event unconsumed.
  - **Suggested disposition**: amend. State that group-activity karma and trust were never built and that `activity_joined` has no consumer.
  - **Confidence**: high
- Still correct: `community_type` CHECK ('mutual_aid' | 'group') at init.sql:1079-1086, and the group-only Activities tab (`apps/frontend/src/pages/communities/[id].tsx:200`).

### ADR-051: Explore/Exploit Two-Tier Dibs Candidate Selection — Status in file: Implemented
Verdict: OK
Checked: `filterEligibleCandidates` has the two tiers (`services/request-service/src/services/dibsScoringService.ts:76-82`). The mutual-aid trust is `COALESCE(MAX(score) from reputation.trust_scores, 50)` with LEFT JOINs and COALESCE (`services/request-service/src/db/dibsDb.ts:220-234, 294-295`). Exchange maps to direct via `social_graph.connections`. `trustContextSummary` is in `apps/frontend/src/components/requests/DibsPrompt.tsx:55-68`. Cross-reference note (out of batch): plain words cites ADR-096 as "Accepted", but registry.json notes describe its projection as shipped in Sprint 126. Whoever audits ADR-096 should check its status.

### ADR-052: Security Hardening — OWASP Top 10 Baseline — Status in file: Implemented
Verdict: DOUBTFUL (one cross-reference; the hardening itself holds)
- **Claim** (ADR-052:26, plain words): ADR-076, "accepted, would add the karmyq.org addresses to the sign-in service's approved sites".
  - **Evidence**: `.env.demo.example:40` already has `ALLOWED_ORIGINS=https://karmyq.com,https://karmyq.org,https://www.karmyq.org`, and `services/auth-service/src/routes/foundingCircle.ts` (the founding-circle intake) exists.
  - **Changed in**: 9fb3308a 2026-06-12 "Sprint 96: Founding-Circle Backend Intake (v11.5.0) (#84)"
  - **Suggested disposition**: amend the cross-reference to say ADR-076 added them in Sprint 96. ADR-076's own "Accepted" status looks stale too; that belongs to another batch.
  - **Confidence**: medium. The production env value cannot be judged from the repo.
- Still correct: `ALLOWED_CLEANUP_TABLES` (`cleanup-service/src/jobs/expirationJob.ts:214-225`); `authMiddleware` on all 8 named reputation routes (`reputation.ts:72-407`); `helmet()` in 9 services including geocoding (`src/geocodingApp.js`); the `ALLOWED_ORIGINS` allowlist; JWT `expiresIn: '1h'` (`auth-service/src/routes/auth.ts:74`); refresh rotation and replay revoke (`auth-service/src/utils/refreshToken.ts:39-52`); `localStorage` refresh token; and migration `20260510-refresh-tokens.sql`.

### ADR-053: Feed Design Philosophy — Status in file: Accepted
Verdict: STALE (status)
- **Claim** (ADR-053:3, 17): Status Accepted, "decided, not marked as in place".
  - **Evidence**: the decision shipped. Admin and moderator boost for 48 h is in `services/request-service/src/routes/adminActions.ts:11-13, 41`. The "Community Pick" badge is in `apps/frontend/src/components/Feed/RequestCard.tsx:122`. The boost bonus in the ranker is `boostActive ? 30 : 0` on the 0–100 scale, equivalent to +0.3 (`requests.ts:684-688`). Within-tier ranking uses skill, trust distance, urgency and recency (ADR-048). Decision and offered-on bands come first via ADR-066's action-altitude bands (`unifiedFeed.ts:57-75, 134`). The ADR was committed in the same change that shipped the badge and moderator permissions.
  - **Changed in**: b637e7dc 2026-05-25 "feat(sprint-64): Community Pick badge, mod permissions, ADR-053 — v9.40.0". Boost itself is from bd63e084 2026-03-23 (Sprint 36).
  - **Suggested disposition**: mark Implemented, amended by ADR-066 (decision band above fillable requests replaces the original tiers 1 and 2), and fix the "Does it still hold?" opening. Also update the "ADR-053, Accepted" mention in ADR-048.
  - **Confidence**: high

### ADR-054: Trust Graph Architecture — Status in file: Implemented
Verdict: STALE
- **Claim** (ADR-054:11, 43-46, 60-63): the pair record counts help, endorsements, thanks (`karma_given`) and shared events (`event`).
  - **Evidence**: only `match_completed` (`social-graph-service/src/services/trustEdgeService.ts:25-30`) and endorsements (by reconcile, `services/endorsementReconcile.ts:74-84`, since Sprint 133) are ever written. No code calls `upsertTrustEdge` with `'karma_given'` or `'event'`, and `git log -S"interactionType: 'karma_given'"` and `-S"interactionType: 'event'"` return nothing. The columns and the weights 3 and 2 exist but are always 0.
  - **Changed in**: not found. They were never wired after 42b46832 2026-05-25 (Sprint 65). Endorsements were wired in 1291b1d4 2026-10-14 (Sprint 133 PR B).
  - **Suggested disposition**: amend the plain words and the weight table to say that thanks and event counts are schema-only and never populated. The same sentence appears in ADR-056's plain words.
  - **Confidence**: high
- **Claim** (ADR-054:87, 99, 157 via ADR-055): `social_graph.connections` "will be deprecated in Sprint 71".
  - **Evidence**: it is still read live by `services/request-service/src/db/dibsDb.ts:175, 282, 295` (dibs), `services/request-service/src/routes/requests.ts`, `social-graph-service/src/routes/network.ts` and its event subscriber.
  - **Changed in**: not found. The deprecation never happened.
  - **Suggested disposition**: amend to say `connections` remains a live parallel table (dibs exploit and explore tiers depend on it).
  - **Confidence**: high
- **Claim** (ADR-054:109): the subscriber listens on the `karmyq-events` Bull queue.
  - **Evidence**: `social-graph-service/src/events/subscriber.ts:11, 15` uses `karmyq-completion-social-graph` and `karmyq-skill-endorsement-social-graph`.
  - **Changed in**: ff3f394e 2026-10-26 "feat(events): remove ADR-101 legacy handlers; retire BUG-068 feedback route (v11.99.0) (#315)"
  - **Suggested disposition**: amend the implementation note and point to ADR-101.
  - **Confidence**: high
- **Claim** (ADR-054:69-75): `effective_weight = raw_weight × 0.5^(age/6 months)`. Plain words already says ADR-056 and ADR-063 replaced this.
  - **Evidence**: one residue is still live. `computeShortestPath` still sums `computeEffectiveWeight` (flat 6-month half-life) for `trustScore` (`social-graph-service/src/services/pathComputation.ts:248-255`). That value is cached as `path_trust_score` (`routes/paths.ts:190-205`, `pathComputation.ts:530`), but nothing outside the paths route reads it.
  - **Changed in**: n/a (leftover)
  - **Suggested disposition**: amend ADR-056 or ADR-063 to note the leftover, or remove the old formula from code.
  - **Confidence**: medium

### ADR-055: Trust-Based Governance Architecture — Status in file: Implemented
Verdict: STALE (plain words and the "Original" decision describe parts that were never built)
- **Claim** (ADR-055:14, 97-100): a founder group of 5–6 members is set up at creation and has full rights until maturity.
  - **Evidence**: absent. I searched `founder_group`, `founders` and `founder group` in `services/community-service/src` and init.sql. Configuration is "founder only (Phase 1)", meaning the single creator (`community-service/src/routes/config.ts:108-140`), and there is no group.
  - **Changed in**: not found (never implemented; Sprint 67 593dffa4 2026-05-26 did not add it)
  - **Suggested disposition**: amend the plain words and mark the founder group as not built.
  - **Confidence**: high
- **Claim** (ADR-055:14, 108-113): new communities start with constrained powers (invite-only membership, read-only config) that expand as trust matures.
  - **Evidence**: `maturity` is computed in `community-service/src/database/governanceDb.ts:53-66` and only displayed (`apps/frontend/src/components/GovernanceTab.tsx:131-138`). No route gates config, moderation or membership on it; `rg "maturity|'constrained'"` finds no other use.
  - **Changed in**: not found (display-only since 593dffa4)
  - **Suggested disposition**: amend to "maturity is advisory/display-only".
  - **Confidence**: high
- **Claim** (ADR-055:14, 103, 106, 115-119): the eligibility bar is a "trust score of 50", and roles rotate out when trust drops.
  - **Evidence**: eligibility and maturity use `SUM(raw_weight)` and `AVG(raw_weight)` of undecayed `social_graph.trust_edges` (governanceDb.ts:54-60, 72-88). They do not use the ADR-037 trust score or the decayed `trust_edges_live` weight that ADR-063 calls canonical. No rotation or revocation exists, and both amendments say so (lines 52, 82), but the opening plain-words sentence "earned and not permanent" still implies it.
  - **Changed in**: not found (since 593dffa4)
  - **Suggested disposition**: amend the plain words to name the measure (undecayed relationship-edge weight; 50 is about five completed exchanges at the default weights) and to say roles do not rotate.
  - **Confidence**: high
- Still correct: the Sprint 142 and 143 amendments (endpoints nominate, withdraw, decline and ratify at `routes/governance.ts:32-54`; `can_nominate` needs at least 4 active members, `governanceDb.ts:170`).

### ADR-056: Intrinsic Trust Decay (Interaction Half-Life) — Status in file: Implemented
Verdict: STALE (minor)
- **Claim** (ADR-056:13, 50, 75-80): base "half-life" is 30 days, so a 1-interaction bond loses half its strength in 30 days.
  - **Evidence**: the view in init.sql (`trust_edges_live`) computes `raw_weight × exp(-days / (stability × base_half_life_days))`. With 30 days that is a time constant, not a half-life: weight falls to 37% (e^-1) at 30 days, and the real half-life is 30·ln2 ≈ 20.8 days. The table is also inconsistent with itself: stability 38.3 at 20 interactions gives 1,149 days, not 957 (957 days corresponds to 1.2^19 = 31.9).
  - **Changed in**: not found (since the formula was introduced)
  - **Suggested disposition**: amend the wording to "time constant" or change the formula to `exp(-ln2·t/(S·h))`, and fix the table.
  - **Confidence**: high for the math. Whether the intent was a real half-life is a judgment call.
- **Claim** (ADR-056:90): sweep jobs live in `cleanup-service/src/jobs/trustEdgeSweepJob.ts` and `requestTtlSweepJob.ts`.
  - **Evidence**: `requestTtlSweepJob.ts` is gone. The jobs directory has `memoryRetentionJob.ts`; `trustEdgeSweepJob.ts` exists and reads `disappearance_threshold`.
  - **Changed in**: 7d39fd65 2026-06-07 "Sprint 90 — Designed to Forget (v10.14.0) … (#74)" (deleted)
  - **Suggested disposition**: amend the path.
  - **Confidence**: high
- **Claim** (ADR-056:11, plain words): bonds build when members "thank each other, or go to the same events".
  - **Evidence**: same as ADR-054. `karma_given_count` and `event_count` are never written.
  - **Changed in**: not found
  - **Suggested disposition**: amend
  - **Confidence**: high
- Note: the flat 6-month half-life leftover in `pathComputation.ts:253` (see ADR-054) and the undecayed `raw_weight` use in governance, split and fusion vote weights mean the rule "query `trust_edges_live` everywhere" (line 86) is not universal.

### ADR-057: Community Fission Mechanism — Status in file: Implemented
Verdict: STALE
- **Claim** (ADR-057:17, 85): the `UNIQUE (community_id, status)` constraint blocks a second proposal after one has run. Plain words repeats this as a current limit.
  - **Evidence**: init.sql:4538 has `CREATE UNIQUE INDEX uq_split_proposals_active_per_community ON communities.split_proposals (community_id) WHERE status NOT IN ('executed','rejected')`, which is the partial index the ADR said production would need. A community can now be split more than once.
  - **Changed in**: 4c2af914 2026-06-15 "Sprint 100: Pulse Truth + Feed Actionability (v11.9.0) (#89)" (BUG-010, migration `20260615-split-proposal-active-unique.sql`)
  - **Suggested disposition**: amend the Limitations list and plain words to say this was fixed in Sprint 100.
  - **Confidence**: high
- **Claim** (ADR-057:61-67, 81): execution moves members, links them at 0.40 and leaves history under the parent.
  - **Evidence**: execution now also copies within-group trust edges at full strength and the members' karma records into each child, and promotes one child-local admin (`community-service/src/services/fissionService.ts:271-320`).
  - **Changed in**: cee2c221 2026-06-04 "fix(community): carry trust edges + karma into split children (don't reset bonds) (#65)"
  - **Suggested disposition**: amend Stage 4 to add the carry-forward and child admin steps.
  - **Confidence**: high
- Still correct: size alert at 120/130/140 (`routes/communities.ts:464-467`); bisection with 10 passes on `trust_edges_live` (`fissionService.ts:105-149`); raw_weight-sum vote weight and 60/60 auto-approve (`routes/splits.ts:200-219`); `voting_ends_at` stored and not enforced.

### ADR-058: Fusion Mechanism — Status in file: Implemented
Verdict: DOUBTFUL
- **Claim** (ADR-058:11, 37, 44): "Trust between members carries over at 70% of its weight … preserved with high fidelity."
  - **Evidence**: `community-service/src/services/fusionService.ts:106-120` inserts merged edges with `raw_weight × 0.70` and the carried `stability`. It also does three other things. (1) It sets `last_interaction_at = NOW()`, which resets the decay clock, so a long-dormant bond comes back as fresh at 70% of its peak. That contradicts the code comment "decay math is preserved". (2) All interaction counts are 0, and `upsertTrustEdge` and the endorsement reconcile recompute `raw_weight` from counts (`social-graph-service/src/database/trustEdgeDb.ts:213-217`, `rawWeightSql`). So the carried 70% is overwritten by the next interaction on that pair in the merged community. (3) A pair with edges in both A and B keeps only the first (`ON CONFLICT DO NOTHING`).
  - **Changed in**: not found (behaviour since 06ac3785 2026-05-28 "feat(fusion): Sprint 70 — community fusion mechanism")
  - **Suggested disposition**: amend the ADR to state the actual carry semantics, or fix the code by copying counts and keeping `last_interaction_at` (as fission does since cee2c221). This is likely a latent bug.
  - **Confidence**: medium-high
- Still correct: the bilateral lifecycle pending_acceptance → discussion → voting → approved (`routes/fusions.ts:78-217`); raw_weight-sum vote weight; karma copy; `status='merged'`; two `fusion_origin` links; the `link_type` CHECK includes `fusion_origin` (init.sql:1266).

### Batch summary
- OK: ADR-046, ADR-047, ADR-051
- STALE: ADR-048 (builders table for prior interaction; ADR-053 cross-ref), ADR-050 (deferred group karma/trust never built; `activity_joined` unconsumed), ADR-053 (Accepted, but shipped; should be Implemented), ADR-054 (thanks/event counts never written; `connections` not deprecated; queue name), ADR-055 (founder group, constrained/mature gating and rotation never built; eligibility uses undecayed edge weight), ADR-056 ("half-life" is really a time constant; deleted `requestTtlSweepJob.ts`), ADR-057 (unique-proposal limit fixed in Sprint 100; execution now carries edges and karma)
- DOUBTFUL: ADR-049 ("all 11 services" — 8 of 10 use the middleware), ADR-052 (ADR-076 cross-ref already done in Sprint 96), ADR-058 (fusion carry resets decay clock and is lost on next interaction)
- COULD NOT JUDGE: none. Production `ALLOWED_ORIGINS` values (ADR-052) cannot be checked from the repo.

---

### ADR audit, batch 5 (ADR-059 to ADR-071)

Checked against /home/claude/ravichavali/karmyq at master ee0840f4. Read-only.

### ADR-059: Dependency Vulnerability Remediation + Blocking CI Security Gate — Status in file: Implemented
Verdict: OK
Checked: the CI `security` job runs `node scripts/audit-exemptions.js` (.github/workflows/ci.yml:101-102), which runs `npm audit --package-lock-only --json` with a 120 s timeout (scripts/audit-exemptions.js:326-332). `MAX_EXEMPTION_DAYS = 7` (scripts/audit-exemptions.js:55). The shared validator scripts/lib/exemption-registry.js exists. security/audit-exemptions.json is empty. The image-size monitor workflow, script and test are deleted. Regression tests sprint-75, 123, 128 and 131-d9 exist. Root overrides match the latest amendments (uuid ^11.1.1, @swc/helpers 0.5.23, engine.io 6.6.13, ws 8.23.0, minimatch >=11.0.10, glob ^14.0.6, node-forge >=1.4.4, @expo/cli zod 4.6.6). The frontend Dockerfiles use node:24-alpine (ADR-090). Minor: the Decision §2 YAML (`npm audit --package-lock-only --audit-level=high` as the CI step) shows the Sprint 75 step. The Sprint 123 amendment replaced it with the evaluator script. No action needed beyond an optional "historical" note.

### ADR-060: Code Scanning Remediation + Blocking CI Code-Scanning Gate — Status in file: Implemented
Verdict: OK
Checked: `code-scanning-gate` job (ci.yml:118-227) resolves the head ref and SHA, filters `commit_sha` client-side, reads the expected categories from the default branch's analyses, and exits 1 on API errors. It is in `build-images.needs` (ci.yml:391). There is no committed codeql.yml. Tests sprint-76 and sprint-122 exist. Optional: Alternative 1 defers GitHub's native PR severity gate because Karmyq "deploys via direct push to master". The repo now works through PRs (pr-contract.yml, numbered PRs), so that reason no longer holds and the deferral could be revisited. Low importance.

### ADR-061: Supply-Chain & Secrets Hardening — Status in file: Implemented
Verdict: OK
Checked: .npmrc has `ignore-scripts=true`. There is no root `postinstall`, and `hooks:install` exists. Every workflow install is `npm ci`. `npm audit signatures` is non-blocking and OSV-Scanner has `continue-on-error: true` (ci.yml:107-116). dependabot.yml has `open-pull-requests-limit: 0` and no auto-merge. Third-party actions are SHA-pinned (the SHAs and versions have since moved, which is cosmetic). The secret-scanning toggles are repo settings and could not be judged from the repo.

### ADR-062: Community Identity & Idempotent Creation — Status in file: Implemented
Verdict: OK
Checked: the identity lookup `LOWER(TRIM(name))` / `COALESCE(location,'')`, ordered `created_at ASC, id ASC` (community-service routes/communities.ts:529-531). The partial unique index `idx_communities_identity_active` is in the migration and in init.sql:4388. `SIM_ACTOR_POOL_FILTER` excludes `@karmyq.test` (db-user-loader.ts:47). `MAX_COMMUNITIES = 50` (create-community-workflow.ts:24). The Sprint 145 amendment's 409 codes, including `MEMBERSHIP_RESTORE_REQUIRES_STAFF`, are present.

### ADR-063: Canonical Decayed Trust Metric & Unified Graph Visualization — Status in file: Implemented
Verdict: OK
Checked: the ego node `trust_score` uses `SUM(tel.current_weight)` from `social_graph.trust_edges_live` (social-graph-service database/trustEdgeDb.ts:271, 360, 443). `GET /trust/communities` exists (routes/trustGraph.ts:378) and is consumed by BelongingGraph → CommunityHubGraph. There are no cytoscape or react-force-graph dependencies. The header and "Does it still hold?" already record that ADR-083 replaced the single renderer: EgoOrbitGraph and CommunityRingGraph are live in BelongingGraph.tsx. See the ADR-068 note below: ADR-083 itself still says Accepted.

### ADR-064: Authorize Mutations from Authenticated Identity, Not Client-Supplied IDs — Status in file: Implemented
Verdict: STALE
- **Claim** (ADR-064:110-113, Follow-ups; echoed at :17, "cancelling a match still read the ID from the request ... It does not say whether either was done"): `DELETE /matches/:id` (cancel) still reads `body.user_id` and carries the same IDOR flaw.
  - **Evidence**: services/request-service/src/routes/matches.ts:690-694 shows `router.delete('/:id', async (req: AuthenticatedRequest ...)` with `// ADR-064: authorize from the verified JWT identity, never body.user_id.` and `const user_id = req.user!.userId;`. The frontend `cancelMatch(id)` (apps/frontend/src/lib/api.ts:697) sends no user_id.
  - **Changed in**: 3af26251 2026-06-02 "fix(sprint-83): address PR #48 review — DELETE IDOR + cleanup feedback-FK rollback". This is the same sprint, so the follow-up was closed before the record shipped.
  - **Suggested disposition**: amend. Mark the cancel follow-up done (3af26251) and rewrite the plain-words "Does it still hold?" sentence. The second follow-up, a repo-wide audit for body or query ids, has no evidence either way. A spot check found request-service `propose-match` taking a target `user_id` from the body (adminActions.ts:98) and `GET /schemas/:type?user_id=` (schemas.ts:46). Both look like a target user or an A/B key, not the actor, so they are not obviously violations.
  - **Confidence**: high

### ADR-065: Karmyq.org and Karmyq.com Domain Roles — Status in file: Implemented
Verdict: STALE
- **Claim** (ADR-065:11, :34-35, and Consequences :51): the primary karmyq.org call to action is joining the founding circle by emailing contact@karmyq.org through an encoded `mailto:` flow. "You join by emailing"; "the launch depends on manual email triage".
  - **Evidence**: apps/landing/src/components/landing/JoinForm.tsx:4-12 and :35 call `submitFoundingCircle()`. That is a POST to `${base}/founding-circle/submissions` (apps/landing/src/lib/submitFoundingCircle.ts:45-48), served by auth-service `/founding-circle` (services/auth-service/src/index.ts:65-67) and backed by migration 20260612-founding-circle-submissions.sql. The file's own comment says it is "replacing the Sprint 95 mailto". `mailto:contact@karmyq.org` remains only as a plain visible fallback link (JoinForm.tsx:67, :166), with no encoded form-field mailto.
  - **Changed in**: 9fb3308a 2026-06-12 "Sprint 96: Founding-Circle Backend Intake (v11.5.0) (#84)" (ADR-076).
  - **Suggested disposition**: amend. Mark Decision bullets 1-2 (mailto join and encoding) as superseded by ADR-076 / 9fb3308a. Keep the domain-role split, which still holds. Rewrite "Does it still hold?": it says ADR-076 is "accepted but not yet marked in place" and "one step may change", but the step has already changed. ADR-076's own Status (Accepted) also looks stale. That belongs to its batch, but it is the same finding.
  - **Confidence**: high

### ADR-066: Unified Feed Model — Status in file: Implemented
Verdict: OK
Checked: the `UnifiedFeedItem` union of request, decision, activity and story (apps/frontend/src/types/unified-feed.ts:174-177). The priority bands are decision 2000, request 1000-1100, activity 500 and story 100 (request-service services/unifiedFeed.ts:58-63). `/requests/curated` handles `view=home` and `view=community` (routes/requests.ts:782, 790). CHECKs `chk_help_requests_urgency` (urgent/high/medium/low) and `chk_help_requests_status` (open/dibs_pending/matched/completed/cancelled) are in init.sql. The 5-value `request_type_enum` exists. Prior-interaction weight is read from `trust_edges_live` (requests.ts:581-593). `UnifiedFeed` renders in dashboard.tsx and the community BrowseTab. Legacy BrowseFeed, Feed.tsx and FeedItem are gone.

### ADR-067: request_type vs payload_type Vocabulary — Status in file: Implemented
Verdict: OK
Checked: `categoryToPayloadType()` with exactly the stated alias map, where unknown values return undefined (request-service services/payloadType.ts). It is used in `toRequestCardData` and the other card mappers (routes/requests.ts:872 and others). INSERT still writes `request_type` into `category` (requests.ts:1906). tests/unit/payload-type.test.ts exists.

### ADR-068: Community Page Information Architecture (warm four-tab model) — Status in file: Implemented
Verdict: STALE
- **Claim** (ADR-068:100, and plain words :18 "This record gates the summary on that list"): the pulse endpoint is members-only, "gated on the JWT `communities` claim, not `communityMemberships`".
  - **Evidence**: services/request-service/src/routes/requests.ts:1417-1429. The comment reads "Members-only: gated on live membership in communities.members (BUG-065), never the login-time JWT claim", and the code calls `isActiveMember(communityId, user.userId)`.
  - **Changed in**: 05d29d28 2026-10-16 "fix(requests): request and offer read boundary (BUG-065, BUG-064) — Sprint 133 PR V (#306)"
  - **Suggested disposition**: amend. Say the pulse now checks live membership (BUG-065, consistent with ADR-102). Fix the plain-words bullet that says this record gates the summary on the sign-in list and that ADR-102 does not touch it.
  - **Confidence**: high
- **Claim** (ADR-068:10, :50-58): the page has four tabs plus a fifth, group-only Activities.
  - **Evidence**: apps/frontend/src/lib/communityTabs.ts:10-13 and `pages/communities/[id].tsx`:189 add a sixth tab, `inventory` ("Shared things"), shown to all members. No ADR-068 amendment records it. ADR-099 covers the inventory feature but not the tab model.
  - **Changed in**: 235b5446 2026-10-03 "Sprint 132 PR B: private inventory and community catalog (v11.79.0) (#292)"
  - **Suggested disposition**: amend. Add a note that Sprint 132 added a member-only "Shared things" tab (ADR-099), and that `resolveCommunityTab` maps `inventory` to itself.
  - **Confidence**: high
- **Claim** (ADR-068:21): "ADR-083, accepted, would redraw community pictures."
  - **Evidence**: the redraw has shipped. `BelongingGraph.tsx`:6-7 imports and renders `EgoOrbitGraph` and `CommunityRingGraph` (apps/frontend/src/components/graphs/). ADR-063's header already treats ADR-083 as in effect.
  - **Changed in**: not traced, because ADR-083 is outside this batch.
  - **Suggested disposition**: amend the cross-reference to say ADR-083's renderers are live. Flag ADR-083's Status (Accepted) for its own batch, where it probably should be Implemented.
  - **Confidence**: medium

### ADR-069: Data Retention and Forgetting — Status in file: Implemented
Verdict: OK
Checked: cleanup-service `memoryRetentionJob` has defaults of 180, 30 and 180 days, the `'[forgotten]'` sentinel, a per-community MAX window, a combined request and message forget CTE, and an expired, unmatched hard delete that ages from `updated_at`. `requestTtlSweepJob` and `/jobs/sweep-request-ttl` are absent. `requests.retention_config` is in init.sql. `GET /requests/retention-policy` (requests.ts:1549) and pages/about/memory.tsx exist. A refinement that is not drift: completed requests now age from the newest completed match's `completed_at` (BUG-083), with `updated_at` as fallback. That fits the plain-words "after a request is completed and 180 days pass".

### ADR-070: Visible Decay Model — Status in file: Implemented
Verdict: OK
Checked: `classifyDecayTier` in packages/shared/src/trust/decayTier.ts uses the exact 3 / 2 / 1.3 / 1 bands. `/trust/graph/:communityId(/full)`, `/trust/me/memory` and `/trust/relationships/fading` exist in social-graph-service routes/trustGraph.ts. `ReWarmingNudge` renders in TrustGraphTab, and `MemorySection` renders on profile. Mobile has no decay-tier support, consistent with the record listing mobile parity as an open follow-up.

### ADR-071: Fold Feed Service Into Request Service — Status in file: Implemented
Verdict: OK
Checked: there is no services/feed-service, and 10 service directories remain. request-service mounts `/requests/feed` with the relaxed limiter, auth, optional tenant and DB context (index.ts:101-108), and routes/feed.ts serves the five endpoints. `basicFeedRanker` forwards `Authorization` to `/paths/batch` without x-user-id. `feed.featured_stories` still exists in init.sql and nothing in the services reads it (only the simulation reset policy), matching the open follow-up.

### Batch summary
- OK: ADR-059, ADR-060, ADR-061, ADR-062, ADR-063, ADR-066, ADR-067, ADR-069, ADR-070, ADR-071
- STALE: ADR-064 (the cancel IDOR follow-up was already fixed in 3af26251), ADR-065 (mailto join replaced by backend intake in 9fb3308a / ADR-076), ADR-068 (pulse gate moved to live membership in 05d29d28; a sixth "Shared things" tab added in 235b5446; the ADR-083 cross-reference is out of date)
- DOUBTFUL: none
- COULD NOT JUDGE: none. The only item was ADR-061's secret-scanning toggles, which are repo settings.
- Cross-batch flags: ADR-076 and ADR-083 are both marked Accepted, but their code is live (founding-circle intake endpoint; EgoOrbit and CommunityRing renderers).

---

### ADR audit — batch 6 (ADR-072 to ADR-084)

Checked against `/home/claude/ravichavali/karmyq` at master `ee0840f4`.

### ADR-072: Dibs Scope — the Neighbor/Provider First-Ask Seam — Status in file: Implemented
Verdict: OK
Checked `services/request-service/src/routes/dibs.ts` (GET derives facet from persisted `request_type`, returns `reason` + `relationshipContext`, POST validates via `getMutualAidCandidates`/`getEligibleCandidates`), `db/dibsDb.ts` (`SIMILARITY_KEY_SQL`, `deriveSimilarityKey`, `similarPriorInteractions`), `services/dibsScoringService.ts` (similar term `min(n,2)*40`, interaction term `min(n,3)*11.67` ≈ 35 max), `services/dibsReason.ts` (four-value union incl. `community_connection`), and frontend `utils/completion.ts` + `RatingPrompt.tsx` used by `CommitmentsTab`, `DecisionBand`, `CompletedExchangePanel`. All match.

### ADR-073: Provider↔Community Link-Up — Status in file: Accepted
Verdict: STALE
- **Claim** (ADR-073:3, :178): Status Accepted; "decided, not marked as in place".
  - **Evidence**: F1 `shared_communities` from live `communities.members` in `services/request-service/src/routes/providers.ts:59-91`; "In your communities" grouping in `apps/frontend/src/pages/providers/index.tsx:79-84,255`; F2 copy in `apps/frontend/src/pages/providers/new.tsx:40-44`; F3 "My Provider Presence" home with duty status in `providers/index.tsx:105-116`.
  - **Changed in**: 1c843da6 2026-06-11 Sprint 93: Provider↔Community Link-Up (Audit-First) + Carry-Forward Fixes (v11.2.0) (#80)
  - **Suggested disposition**: amend Status to Implemented (Sprint 93, 1c843da6) and fix the plain-words "still hold" paragraph.
  - **Confidence**: high
- **Claim** (ADR-073:220-226, :166-172, :180): `GET /requests/providers` "stays public and unauthenticated-compatible"; "Unauthenticated responses are unchanged (the directory stays publicly browsable)"; plain words says ADR-095 "would" require sign-in.
  - **Evidence**: `services/request-service/src/routes/providers.ts:11-19` — route now `router.get('/', authMiddleware, …)`, comment "Sprint 125 / ADR-095: this route was public … It is now visible to any authenticated user"; optional-viewer path removed (`:65-67`). The sign-in requirement is in effect, not prospective. (ADR-095 itself still says Accepted, outside this batch, but its directory part is shipped.)
  - **Changed in**: f1197a17 2026-08-19 Sprint 125: provider standing, authenticated directory, and the ADR-059 renewal cadence (#209)
  - **Suggested disposition**: amend — note the public/unauthenticated part of F1 was narrowed by ADR-095 / f1197a17 (directory is sign-in only, still global, still badged); reword the ADR-095 bullet in "Does it still hold?" from "would require" to "requires since Sprint 125". The rejected "hard filter" alternative still holds.
  - **Confidence**: high

### ADR-074: Canonical Error Response Contract — Status in file: Accepted
Verdict: STALE
- **Claim** (ADR-074:3, :15): Status Accepted; "decided, not marked as in place".
  - **Evidence**: the enforced boundary the ADR defines (shared helpers + shared middleware) is shipped: `packages/shared/utils/response.ts:181` emits `error: code` (string), `:322` `error: 'INTERNAL_ERROR'` with `details`; `packages/shared/middleware/validate.ts` and `tenant.ts` use the helpers; `rateLimit.ts:103` body `{ success:false, message, error: ERROR_CODES.RATE_LIMIT_EXCEEDED }`. Known drift remains exactly as the Migration Boundary says (`services/cleanup-service/src/index.ts:67,75,83,92` still object-shaped), so that section is still accurate.
  - **Changed in**: 4d3e7f20 2026-06-11 Sprint 94 error contract cleanup (#82)
  - **Suggested disposition**: amend Status to Implemented (for the shared-helper/middleware boundary; direct-route sweep remains out of scope as written). Plain-words paragraph otherwise correct.
  - **Confidence**: medium (one could argue the open direct-route sweep keeps it Accepted, but the ADR explicitly scopes that out)

### ADR-075: karmyq.org Multi-Route Relaunch — Status in file: Accepted
Verdict: STALE
- **Claim** (ADR-075:3, :23): Status Accepted; "we do not claim it is fully in place".
  - **Evidence**: all five routes exist (`apps/landing/src/app/{page,principles/page,how-it-works/page,research/page,join/page}.tsx`), `landingRoutes.ts:30-62` declares them, `landingContent.ts` has six principles, eleven research entries, "The Problem with Stars" (:334), "Why No Role Is Permanent" (:430); regression lock `apps/landing/tests/regression/sprint-95-routes.test.ts`.
  - **Changed in**: bceb0343 2026-06-11 Sprint 95: karmyq.org Multi-Route Relaunch (v11.4.0) (#83)
  - **Suggested disposition**: amend Status to Implemented (Sprint 95, bceb0343).
  - **Confidence**: high
- **Claim** (ADR-075:21, :23, :68-77): "Joining works by email"; mailto is the only active submission mechanism; ADR-076 "is accepted but not yet marked in place".
  - **Evidence**: `/join` now posts to the backend: `apps/landing/src/components/landing/JoinForm.tsx:35` calls `submitFoundingCircle` → `src/lib/submitFoundingCircle.ts:48` `fetch(…/founding-circle/submissions)`; mailto kept only as visible fallback (`JoinForm.tsx:67,166`). ADR-076's intake is live (see below).
  - **Changed in**: 9fb3308a 2026-06-12 Sprint 96: Founding-Circle Backend Intake (v11.5.0) (#84)
  - **Suggested disposition**: amend plain words — joining is a form that saves submissions (mailto is fallback); the Sprint 96 intake boundary is historical. Leave the builders "Sprint 96 intake boundary" as historical.
  - **Confidence**: high

### ADR-076: Founding-Circle Backend Intake — Status in file: Accepted
Verdict: STALE
- **Claim** (ADR-076:3, :13): Status Accepted; "we do not claim the list is in place".
  - **Evidence**: `POST/GET/PATCH /founding-circle/submissions` in `services/auth-service/src/routes/foundingCircle.ts:153,179,204`, mounted at `services/auth-service/src/index.ts:65-67`; honeypot `website` silent-drop at `:77,163`; reviewer env allowlists `FOUNDING_CIRCLE_REVIEWER_IDS/EMAILS` deny-by-default + active-admin check at `:48-49,129-147`; migration `infrastructure/postgres/migrations/20260612-founding-circle-submissions.sql`; nginx `infrastructure/nginx/nginx.conf:166-167`; landing prod fallback `https://karmyq.com/api` at `apps/landing/src/lib/submitFoundingCircle.ts:11,27-32`; admin page `apps/frontend/src/pages/admin/founding-circle.tsx`.
  - **Changed in**: 9fb3308a 2026-06-12 Sprint 96 (intake); 124caea3 2026-06-17 Sprint 103: governance and intake clarity (#96) and cd721d08 2026-06-17 Restrict founding circle review access (#97) (review endpoints + allowlist)
  - **Suggested disposition**: amend Status to Implemented (Sprint 96 + Sprint 103) and fix the plain-words "still hold" paragraph. Whether `ALLOWED_ORIGINS` includes the karmyq.org origins in production is deploy config (could not judge).
  - **Confidence**: high
- Note: ADR-105 (platform admin role, Implemented) exists; I did not find it replacing the founding-circle env allowlist in `foundingCircle.ts` (still env-based), so the "Future" paragraph still holds.

### ADR-077: Trust Path Topology is Platform-Wide; Strength is Community-Scoped — Status in file: Implemented
Verdict: OK
Checked `services/social-graph-service/src/services/communityContext.ts` (header → JWT → all-zeros `PLATFORM_COMMUNITY_ID`, malformed header rejected) and `routes/paths.ts:84-92,156,180,226,425` (`scope` on responses). Builders text "computeShortestPath builds its adjacency from completed `requests.matches`" (:29-30, :45-47) is no longer true — `services/pathComputation.ts:88-106` now uses `social_graph.trust_edges_live` with active-member joins — but the plain-words paragraph already records this as the ADR-085 change, and topology is still platform-wide. No action beyond optionally tagging the builders Context as historical.

### ADR-078: Community Connection Reconciliation from `request_communities` — Status in file: Accepted
Verdict: STALE
- **Claim** (ADR-078:4, :16, :18): Status Accepted; "if this is built as decided"; "decided, not marked as in place".
  - **Evidence**: `services/social-graph-service/src/events/subscriber.ts:52-103` exports `handleMatchCompleted`, upserts `social_graph.connections` unconditionally (:60-78) and calls `reconcileMatchCompletedCommunities` (:83); `services/trustEdgeService.ts:72-90` reads `requests.request_communities` and upserts an edge per community; `scripts/backfill-community-connections.sql` exists.
  - **Changed in**: 4c2af914 2026-06-15 Sprint 100: Pulse Truth + Feed Actionability (v11.9.0) (#89)
  - **Suggested disposition**: amend Status to Implemented (Sprint 100) and drop the conditional wording in plain words. Whether the backfill was run on demo/prod: could not judge from repo.
  - **Confidence**: high

### ADR-079: Karmyq Visual Design System v2 — Status in file: Implemented
Verdict: STALE (plain-words cross-reference only; the decision itself checks out)
Checked: `--measure`/`--measure-chrome`/`--radius-card` in `apps/frontend/src/styles/globals.css:112-114`, real-colour token `--color-primary: #2d6e28` (:21), Tailwind `^4.3.3`, Fraunces + Hanken Grotesk, `/requests` redirects to `/dashboard` (`pages/requests/index.tsx`), `kq-finite-state`, `lib/requestDisplay.ts`.
- **Claim** (ADR-079:18): "ADR-107, accepted, would require in-app text … 4.5 to 1 … would make contrast checks for the app blocking."
  - **Evidence**: `docs/adr/ADR-107-plain-language-decision-records.md` Status is Implemented; its §6 says "Contrast gates for the app and the docs pages block", and the app gate exists at `apps/frontend/tests/regression/sprint-149-text-contrast.test.ts`.
  - **Changed in**: ec1942b8 Sprint 149 PR B — plain-language rewrite of the other 92 ADRs (v11.123.0) (#349) (ADR-107 marked Implemented; exact gate commit not traced)
  - **Suggested disposition**: amend the ADR-107 bullet to "Implemented: requires … ; the app contrast check blocks".
  - **Confidence**: high

### ADR-080: Retain Geocoding Cache as External API Policy Boundary — Status in file: Implemented
Verdict: OK
Checked `services/geocoding-service/src/geocodingService.js` (Nominatim URL, single-chain outbound throttle, `User-Agent`), `geocodingApp.js`, frontend `apps/frontend/src/lib/geocoding.ts:50-53` (IndexedDB → backend cache → legacy localStorage → direct Nominatim only on backend failure), and `services/registry.json` (10 services). Nominatim's live usage policy: could not judge (external).

### ADR-081: Belonging Graph System — One Engine, One Language, One Explorer — Status in file: Implemented
Verdict: STALE (one decision replaced without a record naming it)
Checked and still true: D2 (no cytoscape/react-force-graph in `apps/frontend/package.json`; `d3 ^7.9.0`), D3 one wrapper `components/BelongingGraph.tsx` + `components/graphs/types.ts` + `normalizeGraphData.ts`, D4/D5 explorer `pages/network.tsx` (modes ego/community/communities, depth 1–3, `MAX_EXPANSIONS = 3`, zoom `scaleExtent([0.5, 4])` in `graphs/graphZoom.ts:28`), `GET /trust/neighborhood` in `social-graph-service/src/routes/trustGraph.ts:140+`, D6 `BelongingPulse.tsx` "You're connected to …".
- **Claim** (ADR-081:75-87, :106): D1 — `communities` mode is "folded into HEB"; "One engine … `TrustGraphHEB`"; CommunityDepthGraph's circular idiom replaced by HEB.
  - **Evidence**: `apps/frontend/src/components/BelongingGraph.tsx:141-148` renders `communities` with `CommunityHubGraph`, not HEB; `components/graphs/CommunityHubGraph.tsx:10-15` "Replaces the hierarchical-edge-bundling radial … with an egocentric hub (user decision 2026-06-25)". ADR-083 lists the hub as "Unchanged" (i.e. it pre-dated ADR-083) and ADR-086 describes the hub, but no record states that ADR-081's D1 was replaced for the communities scale. The ADR-081 header amendment and the plain-words paragraph attribute the renderer change only to ADR-083's person modes.
  - **Changed in**: 01af3f97 2026-06-26 Sprint 113 PR B: Belonging Prominence + Fractal Clarity (My Network nav/Home, three-scale graph, egocentric hub) — v11.20.0 (#122)
  - **Suggested disposition**: amend — add to the header and "Does it still hold?" that the communities view moved from HEB to the egocentric hub (`CommunityHubGraph`) in Sprint 113 PR B, so HEB survives only for fission; cite 01af3f97 (and ADR-086 for the hub's semantics).
  - **Confidence**: high
- **Claim** (ADR-081:30): plain words says ADR-083 "decided" people's networks use known-connection drawings, implying a pending decision.
  - **Evidence**: renderers are live (see ADR-083 below).
  - **Changed in**: e7880f00 2026-06-29 Sprint 115
  - **Suggested disposition**: amend wording once ADR-083's status is corrected.
  - **Confidence**: medium

### ADR-082: Reputation Disclosure Boundary — Status in file: Implemented
Verdict: OK
Checked `packages/shared/src/schemas/reputationDisclosure.ts`, `tests/fixtures/reputation-disclosure-inventory.json` + `tests/regression/reputation-disclosure-gate.test.ts`, `GET /reputation/me/community-summary` (`reputation-service/src/routes/reputation.ts:50-52`), `REPUTATION_NOT_FOUND` 404 (:38-40), leaderboard 410 (:201-207), `/trust/edge` 410 (`social-graph-service/src/routes/trustGraph.ts:364-370`), `MIN_AGGREGATE_COHORT = 5` (`reputation-service/src/utils/disclosureAuth.ts:21`), `classifyBondDepth` ≥2/≥4 (`packages/shared/src/schemas/relationshipContext.ts:19-23`). Minor: builders Sprint 113 rule 3 (:142-146, "one renderer (`TrustGraphHEB`)") is superseded by ADR-083's per-mode renderers; plain words already mentions ADR-083, so leave as historical.

### ADR-083: Contextual Belonging Graph Rendering (Earned Structure) — Status in file: Accepted
Verdict: STALE
- **Claim** (ADR-083:3-4, :22): Status Accepted, "(Implemented on deploy validation)"; "has not yet been marked as in place".
  - **Evidence**: `components/graphs/EgoOrbitGraph.tsx`, `CommunityRingGraph.tsx`, `CommunityHubGraph.tsx`, fission-only HEB in `BelongingGraph.tsx:121-160`; encoding constants match exactly in `graphs/graphVisualEncoding.ts:3-4,20-24,61` (1.35 / 2.5 widths; 0.62/0.40/0.23/0.11/0.05, unknown 0.16); `/trust/graph/:communityId/full` selects `ORDER BY normalized_name, user_id LIMIT 149` UNION caller and returns `meta: { totalActiveMembers, truncated }` (`social-graph-service/src/database/trustEdgeDb.ts:332-409`); `detectClusters` no longer referenced in `apps/frontend/src`. ADR-081 (Implemented) and ADR-086 (Implemented) already treat this as live.
  - **Changed in**: e7880f00 2026-06-29 Sprint 115: Belonging Graph Earned Structure — contextual renderers (ego orbits + community ring) + neutral full-community contract — v11.22.0 (#125)
  - **Suggested disposition**: amend Status to Implemented (Sprint 115, e7880f00). Deploy validation itself is outside the repo (could not judge), but the code has been on master since 2026-06-29 and later Implemented ADRs build on it.
  - **Confidence**: high

### ADR-084: Context-Bound Connection Visibility — Status in file: Accepted
Verdict: STALE
- **Claim** (ADR-084:4, :12, :18, :20): Status Accepted; "In the record's design, the view would show…"; "decided, not marked as in place".
  - **Evidence**: request-service routes `GET /:requestId/relationship-context`, `/matches/:matchId/relationship-context`, `/provider-offers/:offerId/relationship-context` (`services/request-service/src/routes/relationshipContext.ts:101-125`); internal-only social-graph route `routes/internalRelationshipContext.ts` with `middleware/internalAuth.ts`; strict schema `packages/shared/src/schemas/relationshipContext.ts`; renderer `apps/frontend/src/components/relationships/RelationshipLens.tsx` with band widths 1.2/1.9/2.8 (`relationshipLensModel.ts:10-12`), used via `RelationshipContextPanel` in `SubmitOfferModal`, `MyRequestsTab`, `CommitmentsTab`, `requests/[id].tsx`, `demo.tsx` and not in `pages/network.tsx`; Sprint 129 amendment's `services/auth-service/src/services/demoSessionSelfCheck.ts` exists. ADR-082 (Implemented) already describes this contract as live.
  - **Changed in**: 89ccf4d7 2026-06-30 Sprint 116 PR A: reciprocal relationship context (#128)
  - **Suggested disposition**: amend Status to Implemented (Sprint 116, 89ccf4d7) and change plain words from conditional ("would show", "under this design") to present tense. Also update ADR-077's plain-words line "ADR-084, accepted but not yet marked in place" accordingly.
  - **Confidence**: high
- Note: Decision text "a platform-wide completed-help path" (:51-52) is now computed from live trust edges (ADR-085); plain words already cites ADR-085, so no separate action.

### Batch summary
- OK: ADR-072, ADR-077, ADR-080, ADR-082
- STALE: ADR-073 (Accepted but shipped in Sprint 93; directory no longer public since Sprint 125), ADR-074 (Accepted but shared-helper boundary shipped in Sprint 94), ADR-075 (Accepted but shipped; join is now a backend form), ADR-076 (Accepted but shipped Sprint 96/103), ADR-078 (Accepted but shipped Sprint 100), ADR-079 (plain words calls ADR-107 "accepted, would"; it is Implemented and the app contrast gate blocks), ADR-081 (communities view moved from HEB to egocentric hub in Sprint 113 PR B, unrecorded), ADR-083 (Accepted but shipped Sprint 115), ADR-084 (Accepted but shipped Sprint 116)
- DOUBTFUL: none
- COULD NOT JUDGE: none (partial items noted inline: production CORS/deploy config for ADR-076, backfill execution for ADR-078, Nominatim policy for ADR-080, deploy validation for ADR-083)
- Pattern: seven records (073, 074, 075, 076, 078, 083, 084) still say Accepted although their code has been on master for months; the Sprint 149 rewrite repeated "decided, not marked as in place" for each. Out-of-batch spillover: ADR-095 is also Accepted while its authenticated-directory part shipped in f1197a17.

---

### ADR audit — batch 7 (ADR-085 to ADR-097)

Checked at HEAD ee0840f4.

### ADR-085: Invited Arrival & the Edge Lifecycle — Status in file: Implemented
Verdict: DOUBTFUL (the decision holds; two side claims are wrong)
Checked and holding: `/invite/[code]` and `/welcome` routes, `ArrivalGraph.tsx`, user-scoped `karmyq_onboarded:<userId>` with the legacy key still honored (`apps/frontend/src/lib/session.ts:74`), `FORMED_RECENTLY_WINDOW_DAYS = 30` (`services/social-graph-service/src/services/disclosureProjection.ts:49`), `formed_recently` through the shared schema and `normalizeGraphData.ts`, `computeShortestPath` BFS over `trust_edges_live` with active-membership joins (`pathComputation.ts:88-108`), "Fellow member…" / "Joined through…" fallbacks (`TrustPathBadge.tsx:89,94`).
- **Claim** (ADR-085:110-111, Negative trade-offs): "Cached `auth.social_distances` rows written before the fix can serve a stale exchange-path claim for up to their 7-day TTL."
  - **Evidence**: cached exchange rows are rechecked against live edges each time they are read. `isCachedExchangePathLive` (`services/social-graph-service/src/services/pathComputation.ts:57-80`) is called from `routes/paths.ts:47-49` (`isReturnableCachedPath`). Rows that fail the check are recomputed. `services/social-graph-service/CONTEXT.md:1153` says stale rows are "deleted and recomputed instead of surviving for the 7-day TTL".
  - **Changed in**: b0267c8f (Sprint 118, the ADR's own implementation PR #146). The trade-off was already wrong when the change shipped.
  - **Suggested disposition**: amend. Drop this trade-off, or say that cached exchange rows are revalidated on read.
  - **Confidence**: high
- **Claim** (ADR-085:60-61): the arrival gate key is "written **only** when `/welcome` completes or is skipped."
  - **Evidence**: `apps/frontend/src/components/WelcomeModal.tsx:46` also writes `karmyq_onboarded:${user.id}` when the dashboard welcome modal is closed (rendered at `pages/dashboard.tsx:162`). Its own comment at :28 says the key is "written by the /welcome arrival moment or by closing this modal". So a member who dismisses the dashboard modal never sees `/welcome`.
  - **Changed in**: present since the Sprint 118 implementation (b0267c8f). Sprint 120 PR C (dashboard.tsx:59 comment) gave the modal ownership of the dashboard visit.
  - **Suggested disposition**: amend. Name the second writer (the dashboard WelcomeModal), or remove the word "only".
  - **Confidence**: medium

### ADR-086: Scale Answers — One Question per Zoom Level — Status in file: Implemented
Verdict: OK
Checked: `active_recently` derived from `last_interaction_at`, fail-closed (`trustEdgeDb.ts:512,608`), normalized to `activeRecently` (`normalizeGraphData.ts:49`) and used in `graphVisualEncoding.ts:123`. The "You're bonded with N of M" copy is in `CommunityRingGraph.tsx:266-269`. Registry description matches.

### ADR-087: One Seed Path — init.sql Regeneration — Status in file: Implemented
Verdict: OK
Checked: `scripts/regenerate-init-sql.sh`, `infrastructure/postgres/seed-data.sql`, the fenced "GENERATED SCHEMA — DO NOT EDIT BY HAND" header and migration ledger in `init.sql`, the `regenerate-init-sql.yml` workflow on `postgres:15-alpine`, and `ci-apply-full-schema.sh --drift-check`, which is used in `ci.yml:329` and the regeneration workflow.

### ADR-088: Test-Tier Truthfulness — Status in file: Implemented
Verdict: OK
Checked: the `turbo.json` test inputs are `$TURBO_DEFAULT$` and `@karmyq/tests#test` has `cache: false` (landing also has `cache: false` now, an addition). The promoter walks `APPS_DIR` (`promote-tdd-tests.js:63`) and is still `.test.ts`-only (:33), which matches the open BUG-033. All named gates exist, including `sprint-139-tdd-boundaries.test.ts`. BUG-034 is marked fixed and messaging-service now has tiered tests. `SDK_PINNED` has since grown from 4 packages to an SDK-57 matrix (5fa203ce, 095fc856). The mechanism is unchanged, so this is not flagged.

### ADR-089: ts-jest Cannot Read `exports` Maps — `typesVersions` Is the Contract — Status in file: Implemented
Verdict: OK
Checked: `packages/shared/package.json` `typesVersions` (19 subpaths, pointing at source `.ts`), `exportsTypesVersionsParity.test.ts`, no root `ts-jest` override, every workspace declares `^29.4.12`, and `sprint-122-jest-toolchain-gate.test.ts` is present.

### ADR-090: The Container Runtime Floor Is Node 24, and It Is Enforced — Status in file: Implemented
Verdict: OK
Checked: all 12 tracked Dockerfiles have 23 `FROM node:24-alpine` lines. Root `engines.node` is `>=24.0.0`, CI `NODE_VERSION` is `'24.x'`, messaging-service declares `redis ^6.2.1`, `.npmrc` has `ignore-scripts=true` and no `engine-strict`, and the runtime-floor gate is present.

### ADR-091: Verification Before Assertion — Status in file: Implemented
Verdict: OK
Checked: Discipline 5 "Verify before you assert" (`claude.md:76`, mirrored at `AGENTS.md:59`), the Session Workflow handoff reconciliation (`claude.md:312-319`), and both worked-example gates in `tests/regression/`. The ADR writes `CLAUDE.md`; the tracked file is lower-case `claude.md`, which is cosmetic only.

### ADR-092: AGPL-3.0-or-later, and the Manifesto Audit That Produced It — Status in file: Implemented
Verdict: STALE (one cross-reference in the plain-words section only)
Checked and holding: the canonical `LICENSE` (sha256 starts `0d96a4ff`), `.gitattributes` `LICENSE text eol=lf`, `.mailmap`, the README copyright line (`README.md:181`), all 20 tracked `package.json` declaring `AGPL-3.0-or-later`, and `sprint-123-license-consistency-gate.test.ts`. F2/F3 and the audit tables are dated historical findings.
- **Claim** (ADR-092:23): "ADR-095 (Accepted) would make the directory need sign-in, and give each community its own list of member providers, filtered by those three settings."
  - **Evidence**: ADR-095 has shipped (see ADR-095 below). `authMiddleware` is on all provider read routes (`services/request-service/src/routes/providers.ts:19,206,356`) and on the reputation routes (`providerReviews.ts:75,103`). `GET /providers/community/:communityId` is enforced (`providers.ts:110`, `providerReachService.ts`). So F3 ("configured but unenforced") is closed, and the public unauthenticated directory noted in 2.3 no longer exists.
  - **Changed in**: f1197a17 2026-08-19 "Sprint 125: provider standing, authenticated directory, and the ADR-059 renewal cadence (#209)"
  - **Suggested disposition**: amend. Change the "Does it still hold?" bullet to say ADR-095 is in place, so the directory now needs sign-in and the three community settings are enforced. Keep the audit body as historical.
  - **Confidence**: high

### ADR-093: The `federation` Schema Is Reserved, Not Live — Status in file: Implemented
Verdict: OK
Checked: the same grep still finds only `tablePolicy.ts:159-170` and `sprint-117-reset-safety.test.ts`. `init.sql` creates `federation` with 12 tables. `claude.md:156` now says "13 live schemas + federation", which matches the plain-words note about ADR-099 and the new `inventory` schema. The builder text "12 live + 1 reserved" is dated, and the plain-words section already covers it.

### ADR-094: Generalized Exemption Registries — Status in file: Implemented
Verdict: OK
Checked: `scripts/lib/exemption-registry.js`, `audit-exemptions.js` (`MAX_EXEMPTION_DAYS = 7`, restored in Sprint 133 as the plain words say), `expo-divergences.js`, both `security/*.json` registries (jest and @types/jest entries, sdk "57", which matches `apps/mobile` `expo ~57.0.34`), the workflow, and all three regression tests.

### ADR-095: Authenticated Provider Directory and Reach-Gated Standing — Status in file: Accepted
Verdict: STALE (status and plain words; the decision itself is fully in place)
- **Claim** (ADR-095:3 and :12): Status is Accepted; the plain words say "It is only Accepted, so this describes what it would do", and every effect is written as "would".
  - **Evidence**: the whole decision is shipped and wired up.
    - All provider read routes carry `authMiddleware` (`services/request-service/src/routes/providers.ts:19,206,356`), and so do `provider-trust/:providerId` and `provider-reviews/:providerId` (`services/reputation-service/src/routes/providerReviews.ts:75,103`).
    - `decodeOptionalViewer` is deleted.
    - `GET /providers/community/:communityId` is registered above `/:providerId` and returns 403 for non-members (`providers.ts:110-147`).
    - `providerReachService.ts` checks active membership live and applies `provider_services_enabled = TRUE`, `COALESCE(ts.score, 0) >= provider_min_personal_trust_score`, and `cardinality(...) = 0 OR service_type = ANY(...)`, ordered by `pts.trust_score DESC`.
    - The frontend consumes it (`apps/frontend/src/lib/api.ts:1031`, `components/community/tabs/ProvidersTab.tsx:69`).
    - nginx lines 172-173 are as cited.
  - **Changed in**: f1197a17 2026-08-19 "Sprint 125: provider standing, authenticated directory, and the ADR-059 renewal cadence (#209)"
  - **Suggested disposition**: amend. Set Status to Implemented (Sprint 125, f1197a17), and rewrite the plain words in the present tense ("requires sign-in", "each community has its own list").
  - **Confidence**: high
- **Claim** (ADR-095:23): "ADR-096, Accepted … It would store a starting score of 0."
  - **Evidence**: `reputation.trust_scores.score integer DEFAULT 0 NOT NULL` (`infrastructure/postgres/init.sql:2388`). ADR-096 is shipped (see below).
  - **Changed in**: 9083a79a 2026-09-03 "Sprint 126: honest standing backfill, canonical projection, … (#210)"
  - **Suggested disposition**: amend the bullet to say ADR-096 is in place and the table stores 0.
  - **Confidence**: high

### ADR-096: Canonical Completed-Match Standing Projection — Status in file: Accepted
Verdict: STALE (status only; the content matches the code)
- **Claim** (ADR-096:3, :18): Status is Accepted, "decided, not marked as in place".
  - **Evidence**: everything in the Decision section is in the code.
    - `packages/shared/src/projections/completedMatchStanding.ts` exports `COMPLETED_MATCH_REASONS`, `COMPLETED_MATCH_MILESTONES`, `MAX_COMMUNITIES_PER_KARMA_AWARD = 3`, `DEFAULT_KARMA_POOL = 100`, `selectStandingCommunities`, `allocateCompletedMatchKarma` and `planCompletedMatchStanding` (:90-266).
    - The live projector (`services/reputation-service/src/services/standingProjector.ts:24,87,287`) uses it with `pg_advisory_xact_lock(hashtextextended(matchId, 0))`, and the fixture delegates to it (`packages/shared/src/projections/completedExchange.ts`).
    - `karmaAllocation.ts` is deleted, and the `config->'enabled_request_types'` query is gone.
    - The partial unique indexes `uq_karma_match_projection` and `uq_activity_match_projection` are in `init.sql:4988,4994`, and migration `20260819-standing-projection-foundation.sql` exists.
    - `trust_scores.score DEFAULT 0 NOT NULL`.
    - The `backfill:standing` script is in reputation-service's `package.json`.
    - The Sprint 128 clarification is already folded in, which shows it was in operation.
  - **Changed in**: 9083a79a 2026-09-03 "Sprint 126: honest standing backfill, canonical projection, and the karma writer that had been dead since Sprint 62 (#210)"
  - **Suggested disposition**: amend. Set Status to Implemented (Sprint 126, 9083a79a), and change the plain-words "Does it still hold?" to say it is in place.
  - **Confidence**: high
- Could not judge: whether `backfill:standing --apply` was ever run on the demo database. That is an operator action outside the repo.

### ADR-097: Ecosystem Knowledge Registry — Status in file: Implemented
Verdict: OK
Checked: `docs/gotchas/` holds 17 json/md pairs. `scripts/gotcha-registry.js` requires only `fs`, `path` and `./lib/exemption-registry`, has the four check types, and has `REVIEW_CAP_DAYS = 400`. `gotcha-check.js`, the `sprint-127-gotcha-registry-gate.test.ts` gate, the pre-commit credential screen (`scripts/git-hooks/pre-commit:57-64`), both `.claude/skills` files and `docs/concepts/how-karmyq-learns.md` are present.

### Batch summary
- OK: ADR-086, ADR-087, ADR-088, ADR-089, ADR-090, ADR-091, ADR-093, ADR-094, ADR-097
- STALE: ADR-095 (Accepted but shipped in Sprint 125, f1197a17), ADR-096 (Accepted but shipped in Sprint 126, 9083a79a), ADR-092 (plain words still call ADR-095 "Accepted / would")
- DOUBTFUL: ADR-085 (the 7-day stale-cache trade-off was false from the start; the "only /welcome writes the gate key" claim ignores WelcomeModal)
- COULD NOT JUDGE: none (one sub-item: whether ADR-096's backfill was applied on the demo database)

---

### ADR audit — batch 8 (ADR-098 to ADR-108)

Checked against /home/claude/ravichavali/karmyq at master `ee0840f4`.

### ADR-098: Trusted Proxy Hop and Rate Limit Key Derivation — Status in file: Proposed
Verdict: STALE

The technical claims hold. `packages/shared/middleware/rateLimit.ts:125-130` falls back to `ipKeyGenerator(req.ip ?? 'unknown')`. `app.set('trust proxy', 1)` is in exactly the eight nginx-proxied services: auth, community, messaging, notification, reputation, request and social-graph `src/index.ts`, plus `geocoding-service/src/geocodingApp.js:17`. cleanup-service sets none (`cleanup-service/src/index.ts:30` is the comment). nginx has eight service upstreams. Both gates exist: `tests/regression/sprint-131-rate-limit-trust-proxy.test.ts` and `packages/shared/src/middleware/__tests__/sprint-131-rate-limit-key.test.ts`. The social-graph limiter layout matches, apart from small line drift (`authMiddleware` is now at :130, not :135). The problem is the status.
- **Claim** (ADR-098:3, :21): "Status: Proposed"; plain words says "not yet decided, not marked as in place".
  - **Evidence**: The decision is shipped exactly as written. It landed in the same commit that added the ADR. `docs/BUGS.md:1214` reads "BUG-049 · fixed (Sprint 131, #257 `96ffa619`, deployed v11.64.0)". The docs/adr/README.md:157 index and ADR-080:17 also call it Proposed. The plain words also break ADR-107 rule 2: they say the fix is deployed while the Status is not Implemented.
  - **Changed in**: 96ffa619 2026-09-22 "Sprint 131 BUG-049: key anonymous rate limits by client IP; trust one proxy hop (ADR-098) (#257)"
  - **Suggested disposition**: amend. Set Status to Implemented (Sprint 131, #257 `96ffa619`, v11.64.0), and update the README index and ADR-080's mention. Rewrite "Does it still hold?". Keep the note that enabling limits on the demo is a separate operation.
  - **Confidence**: high
- **Could not judge**: whether the demo still runs `RATE_LIMIT_DISABLED=true`, and whether the host's `/etc/nginx/proxy_params` still sets X-Forwarded-For. Both are host state outside the repo. `.env.demo.example:55` shows `false`, but the live `.env.demo` is not in the repo.

### ADR-099: Inventories and Directed Requests — Status in file: Implemented
Verdict: OK

Checked these against the code and schema:
- `auth.skill_vocabulary` and `user_tags.skill_slug` with its check constraint (init.sql:996-997)
- the `inventory` schema, `inventory.borrow_notification_outbox` and `services/request-service/src/db/inventoryDb.ts`
- the `notDirectedSql`, `directedAudienceSql` and `matchParticipantSql` users
- the `karmyq-directed-notifications` and `karmyq-completion-*` queues (`completionEvents.ts:19-20`, `packages/shared/events/routes.ts:35-36`)

`auth.user_skills` is gone from init.sql, and `/requests/matched/for-user` is gone. Both changes come from ADR-100, and the plain words disclose them. One small inconsistency: the delivery notes at :152-155 and :242-243 still say "This ADR remains Accepted until PR C deploys". That is historical and does not conflict with the Implemented header.

### ADR-100: Skill Visibility and Endorsements — Status in file: Implemented
Verdict: OK

Checked these, and all exist as described:
- `skillVisibleToSql`, `skillVocabulary.ts`, `endorsementReconcile.ts` and `reconcileEndorsementEdges` (social-graph scripts)
- the `karmyq-skill-endorsement-social-graph` queue (`routes.ts:37`)
- `share_skills_with_communities DEFAULT true` (init.sql:947)
- the directory search `LIMIT 50` (`auth-service/src/routes/skills.ts:83`)
- `viewer_partners` with `LIMIT 20` (`request-service/src/routes/requests.ts:1611-1693`)
- `trust_edges.endorsement_count`

### ADR-101: Per-Consumer Event Queues — Status in file: Implemented
Verdict: OK

`packages/shared/events/routes.ts` has `EVENT_CONSUMERS = ['notification']`, exactly 16 routed events with no `karma_awarded`, three `DEDICATED_EVENTS` and the `UNCONSUMED_EVENTS` set. No `'karmyq-events'` literal remains in services. cleanup-service uses `createPublisher`. The reputation queue `karmyq-community-evolution` exists. The gate test `sprint-133-pr-q-event-routes.test.ts` exists.

### ADR-102: Authorization Re-derives the Role from Live Membership — Status in file: Implemented (Sprint 147 amendment: Accepted)
Verdict: STALE

The main decision holds. All four `liveRole` modules exist at the named paths, and `tests/regression/sprint-134-pr-k-claim-gate.test.ts` exists.
- **Claim** (ADR-102:132, and plain words :21): the Sprint 147 amendment is "Status: Accepted"; plain words says it is "accepted but not marked in place".
  - **Evidence**: `services/social-graph-service/src/services/invitationGeneration.ts` exists. It takes `FOR SHARE` on the member row (:68) and reads `getLiveRole(communityId, userId, client)` (:71), as the amendment describes. `docs/BUGS.md:2961` reads "BUG-109 · fixed and deployed (Sprint 147, v11.120.0)", and the bug entry records the deploy on 2026-12-02.
  - **Changed in**: d00212f8 2026-12-02 "Sprint 147 — admission authority and consent (BUG-109, BUG-107) + bundled security fix (#344)"
  - **Suggested disposition**: amend. Mark the amendment Implemented (Sprint 147, #344 `d00212f8`, v11.120.0, deployed 2026-12-02), and rewrite the plain-words paragraph to say it is in place.
  - **Confidence**: high

### ADR-103: Listings Trust the Authenticated Caller, "All" Is an Explicit Status, and a Security Fix Must Not Switch On Dormant Simulation — Status in file: Proposed
Verdict: STALE

All three decisions are in the code:
- `community-service/src/routes/communities.ts:367-390` uses only `req.user.userId`, answers 401 if it is missing, and ignores `user_id`.
- `request-service/src/routes/offers.ts:48` has `WHERE ($1::text IS NULL OR o.status = $1)`.
- `simulation-service/src/profiles/index.ts:104-105,125` gives `nominateMember` and `ratifyNomination` weight 0, and `selectWorkflow` admits only truthy weights (:196-197).
- **Claim** (ADR-103:4, :24): "Status: Proposed (Sprint 140 PR A; becomes Implemented when deployed)"; plain words says "not yet decided, not marked as in place".
  - **Evidence**: `docs/BUGS.md:2742` reads "BUG-100 · fixed and deployed (Sprint 140 PR A #334, v11.113.0, 2026-11-11)". The record's own trigger for becoming Implemented has happened. The README index (:46) still says Proposed.
  - **Changed in**: 24bed69b "fix: Sprint 140 PR A — node-forge 1.4.3, my-communities JWT identity, offers All filter, single-unwrap reads, eleven WIP repairs (BUG-098/099/100, v11.113.0) (#334)"
  - **Suggested disposition**: amend. Set Status to Implemented (Sprint 140 PR A, #334 `24bed69b`, v11.113.0, deployed 2026-11-11), update the README index, and rewrite "Does it still hold?". Its point that the quorum was later set by ADR-055's Sprint 142 amendment is correct, and the simulation weights are still 0.
  - **Confidence**: high

### ADR-104: Agent Process Economy — Status in file: Implemented
Verdict: OK

Checked these, and all exist as described:
- `scripts/pre-commit-check.sh`: merge-base with `origin/master` (:10) and `git write-tree` snapshots (:112, :129)
- `scripts/service-context-hook.js` and both regression tests
- `.claude/agents/Explore.md` (`model: haiku`, the listed tools, `omitClaudeMd: true`)
- `migration-validator.md` (`model: sonnet`), with `process-reviewer.md` setting no model
- each relocated section in its new home (`.claude/handoff/README.md:68`, `apps/claude.md:66`, `packages/claude.md:98`, `docs/SERVICE_GOVERNANCE.md:147`)

The root file is `claude.md` and is now 19,242 bytes / 328 lines, against 18,109 / 317 at the time. That is normal growth, not drift.

### ADR-105: Platform Admin Is a Granted Role, Separate from Community Admin — Status in file: Implemented
Verdict: OK

Checked these, and all exist as described:
- `auth.platform_admins` (migration 20261112 and init.sql:772)
- `isLivePlatformAdmin` / `requirePlatformAdmin` in request-, community- and reputation-service
- `GET /users/me/platform-role` (`auth-service/src/routes/users.ts:106`)
- the frontend `usePlatformAdmin` hook
- the `tablePolicy.ts:59` reset classification
- the `requireAnyCommunityAdmin` / `communityAdminAuth` rename

**Could not judge**: whether the demo platform-admin grant has been made. It is a database operation on the host, and `docs/BUGS.md` (around :2033) still says it waits for the maintainer's authorization.

### ADR-106: Database-Owned Community Member Count — Status in file: Implemented (Sprint 147 amendment: Accepted)
Verdict: STALE

The main decision holds. The guard and recount functions are in init.sql (:270, :290). `memberCapacity.ts` / `assertWithinCapacity` is used in communities.ts and members.ts. The static gate `sprint-144-no-member-count-deltas.test.ts` exists.
- **Claim** (ADR-106:179, and plain words :27): the Sprint 147 amendment, retiring staff direct-add with a 410, is "Status: Accepted"; plain words says "Accepted and not marked in place … the admin add would answer with an error".
  - **Evidence**: `services/community-service/src/routes/members.ts:200-212` answers 410 `MEMBER_DIRECT_ADD_RETIRED` for every authenticated caller and runs no SQL. `docs/BUGS.md:2910` reads "BUG-107 · fixed and deployed (Sprint 147, v11.120.0)".
  - **Changed in**: d00212f8 2026-12-02 "Sprint 147 — admission authority and consent (BUG-109, BUG-107) + bundled security fix (#344)"
  - **Suggested disposition**: amend. Mark the amendment Implemented (Sprint 147, #344 `d00212f8`, v11.120.0). Rewrite the plain words in the present tense: admin direct-add is retired, and people enter only through their own action.
  - **Confidence**: high

### ADR-107: Plain-Language Decision Records — Status in file: Implemented
Verdict: OK

Checked the blocking format gate, `apps/landing/tests/regression/sprint-149-adr-format-gate.test.ts`. It covers every `ADR-NNN-*.md`, caps the plain section at 300 words and has retired the CONVERTED list. Also checked the generator split in `scripts/generate-docs.ts:335-344`, the `<details>` display test (`tests/regression/sprint-149-adr-plain-display.test.ts`) and the warn-only `docs:readability` script. There are 106 ADR files: 104 earlier records plus ADR-107 and ADR-108. One related point: rule 2 says plain words never call a change in place unless the Status is Implemented. ADR-098's plain words break it (see above), and the gate does not catch that.

### ADR-108: Repository Knowledge Graph — Status in file: Accepted
Verdict: DOUBTFUL

The code exists as described:
- `docs/ontology.yaml`, `scripts/kg-build.js` and `tests/knowledge-graph/` (with `events.js`)
- the `"kg"` npm script
- the check is called from `scripts/pre-commit-check.sh:99-108` and `.github/workflows/ci.yml:36`

The `karma_awarded` route is gone from `routes.ts`, and its template and types remain, as decision 7 says.
- **Claim** (ADR-108:19 and :63): "The implementation is on the Sprint 150 branch and awaits independent review and deployment".
  - **Evidence**: The implementation is no longer only on a branch. It is merged to master as HEAD `ee0840f4` (2026-12-10, PR #350, v11.124.0). Whether it was deployed cannot be told from the repo: the master copy of `.claude/handoff/CURRENT_HANDOFF.md` was written before the merge and says "Merge and deploy are not authorized". The tool is development-only (a CI check and a local CLI) with no runtime component, so "deployment" here may mean little more than the master CI run.
  - **Changed in**: ee0840f4 2026-12-10 "feat: Sprint 150 knowledge graph A — evidence-backed repo graph, advisory drift checks, ADR-108 (v11.124.0) (#350)"
  - **Suggested disposition**: amend. Change "on the Sprint 150 branch" to "merged to master in #350 (`ee0840f4`, v11.124.0)". Move it to Implemented once the master CI/CD run is confirmed; for a dev-only tool, a passing master CI is arguably enough.
  - **Confidence**: medium. The merge is certain. Whether the master CI/deploy passed could not be checked from the repo.

### Batch summary
- OK: ADR-099, ADR-100, ADR-101, ADR-104, ADR-105, ADR-107
- STALE (status only; the code matches the decision): ADR-098 (Proposed, but shipped in v11.64.0), ADR-102 (Sprint 147 amendment Accepted, but deployed in v11.120.0), ADR-103 (Proposed, but deployed in v11.113.0), ADR-106 (Sprint 147 amendment Accepted, but deployed in v11.120.0)
- DOUBTFUL: ADR-108 (says it is on a branch awaiting review; it is merged to master at `ee0840f4`; deploy not verifiable)
- COULD NOT JUDGE (sub-claims only): ADR-098 (the demo's `RATE_LIMIT_DISABLED` and the host's `proxy_params`), ADR-105 (whether the demo platform-admin grant was made)
