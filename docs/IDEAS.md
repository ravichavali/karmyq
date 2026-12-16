# Karmyq Ideas & Open Questions

A running log of transient ideas captured mid-session. Use `/capture <idea>` to add entries.

---

## [2026-02-28] framing

"remembers" language should be reframed across trust/karma docs — shift from surveillance framing ("the system remembers your contributions") to meaning framing ("acts are ephemeral, their impact persists in the community"). Affects: trust-score.json, what-is-karma.json, platform-overview.json.

---

## [2026-02-28] framing

platform-overview.json has absolutist "not through money" framing that predates the service provider layer. Needs a dedicated session to soften it — acknowledge the two-layer model without undermining the mutual aid core message.

---

## [2026-02-28] skill-idea

A `/capture` skill (this one!) — drops ideas into a persistent scratchpad across conversations so nothing gets lost mid-task.

---

## [2026-03-01] open-question

Community trust score visibility — public to non-members or admin-only? (ADR-040 open question, not yet resolved.)

---

## [2026-03-04] architecture

Provider templates: `simulation/workflows/data.ts` has rich request templates (`title`, `description`, `urgency`, `type_payload`) via `pickRequest()`, but `registerAsProvider` uses small hardcoded arrays in `workflows/index.ts` (`PROVIDER_DISPLAY_NAMES`, `PROVIDER_BIOS`). Move provider seed data into `data.ts` as `PROVIDER_TEMPLATES` with richer fields: `service_type`, `display_name`, `bio`, `pricing_notes`, `location_notes`. Expose via a `pickProvider()` helper matching the `pickRequest()` pattern.

---

## [2026-03-04] open-question

Karma vs trust consistency: karma (reputation-service) and trust scores (social-graph-service) are two separate systems — separate APIs, separate score fields, no defined relationship. Need a design session: what's the conceptual difference? Does karma feed into trust? Should there be one unified "standing" concept? Affects ADR-011 (reputation decay), ADR-040 (community trust), platform-overview framing, and any future provider trust scoring.

---

## [2026-03-06] ux

Admin/moderator view of pending requests: admins should be able to browse all open/pending requests in their community so they can proactively identify needs and make connections between requesters and potential helpers. Useful for high-touch communities where admins play an active matchmaking role.

---

## [2026-03-06] architecture

Trust model evolution: Instead of abstract config numbers, express community trust model as answers to questions (e.g. "How do you feel about new members?" → infers karma_decay, trust_path_hops, visibility_mode). Admins can accept/reject system-proposed config evolutions over time as the community's actual behavior diverges from initial answers. Low-trust communities trend toward punitive karma (lower splits, deeper not wider trust paths); high-trust communities open up. Two features: (1) onboarding questionnaire that infers initial config params, (2) ongoing evolution proposals the admin can accept/reject based on observed community patterns.

---

## [2026-03-10] simulation

Sprint 20 simulation bugs observed in UI: (1) duplicate offers — same user appearing twice as responder on a single request; (2) no completions — requests stay open, neither side accepts; (3) community/user ratio imbalanced — too many communities relative to users, communities feel empty; (4) offer types — simulation likely not creating typed offers (ride, service, borrow, etc.) to match typed requests. All visible in the request detail view on karmyq.com. Fix before next demo.

---

## [2026-03-10] architecture

Default values for communities and users: need to define sensible initial config when a new community is created (trust model defaults, karma split defaults, member cap defaults) and seed data for trust/karma bootstrapping so new communities don't start empty. Related: what does a user's starting karma/trust look like when they first join?

---

## [2026-03-10] architecture

Individual trust mechanics: user-level trust scores need to be built out as a first-class system, separate from community trust score (ADR-040). Relates to the karma vs trust unification open question — are these one system or two? Needs a design session and possibly a new ADR. Touches ADR-011 (reputation decay), ADR-040 (community trust), and ADR-043 (three-score model).

---

## [2026-03-11] architecture

Sprint 23 must address GitHub security vulnerabilities at https://github.com/ravichavali/karmyq/security — 27 total (22 high, 3 moderate, 2 low). Dependabot alerts on the default branch. Resolve before next demo or investor review.

---

## [2026-03-12] ux

Admin/moderator > Requests tab needs to go beyond passive listing — admins should be able to *amplify* requests and *connect* people. Flesh out what this means: e.g. "boost" a request to surface it higher in member feeds, direct-message a specific member who has the skills to help, tag a request as urgent for the community, or propose a match themselves. The tab is now working (requests visible) but the interaction model is still read-only. Needs a design session to define the action set and what "admin-as-connector" looks like in practice.

---

## [2026-03-12] ux

Admin page simplification: the community admin page has 3 tabs for member management and 2 config areas that need consolidation. Too many surfaces for what should be a lightweight admin experience. Needs a design session to merge/streamline — likely: one unified "Members" tab (pending + active + roles), one "Settings" panel (collapsing trust config + community config into a single form).

---

## [2026-03-13] architecture

Liquid democracy seems to be an interesting idea for Karmyq — members could delegate their voting/governance weight to trusted others, who then vote on their behalf (transitively). Could apply to community decision-making, trust model evolution proposals, or admin actions requiring community consent. Explore fit with the existing trust path and karma systems.

---

## [2026-03-18] architecture

**Future sprint: Improve social graph naturalness**

The network graph looks unnatural — one early user (Maria) is hyperconnected while newer users form an isolated disconnected cluster. Root cause: social connections are only created on fully completed matches (both parties mark done, ~50% chance each). Early users had a head start accumulating completed matches; new users who haven't completed matches yet have zero connections.

Proposed improvements:
1. Create a connection on match *acceptance* (not just completion) — reduces the two-gate problem
2. Create weak connections for community co-membership — users in the same community should have some graph relationship even without direct interaction
3. Simulation profile rebalancing — too many BROWSER profiles (passive) who never create requests, making them invisible in the graph
4. No accept-offer workflow in simulation — offers from one session are never accepted because the requester may not be active in the same session window

Also related: simulation was stuck creating communities because of `access_type: 'open'` vs `'public'` mismatch (fixed 2026-03-18). Once new communities are created, users will spread across more communities and the graph will naturally diversify.

---

## [2026-03-25] architecture

We probably need to work on creating communities that are for group activities as well — not just mutual aid between individuals, but communities organized around shared events or recurring group actions.

---

## [2026-03-26] architecture

Provider listing page may not be the right model — Karmyq is request-driven, not supplier-driven. Not sold on a browsable provider directory.

---

## [2026-03-26] architecture

Direct provider request = "dibs" model: request is sent privately to one specific person first. If they reject (or don't respond), it becomes public and broadcasts to available providers. Preserves trust-based priority while keeping the network as fallback.

---

## [2026-03-26] architecture

Group task communities — sports teams, fitness groups, hobby clubs — should be a distinct community type organized around shared recurring activities, not just mutual aid between individuals. Plan before onboarding/first-run UX sprints.

---

## [2026-03-26] other

Look at other areas of day-to-day services that are high friction and see if the platform can help smooth them out — e.g. what makes people avoid asking for help or hiring locally? Where do trust gaps or coordination overhead cause people to default to impersonal alternatives?

---

## [2026-03-26] architecture

Provider availability toggle should work like a cab driver going on/off duty:
- Toggle ON → provider starts seeing relevant community requests in their feed
- Provider responds to a specific request with their price (per-request, not just rate card)
- Both sides can check trust scores before committing
- On/off distinction matters because provider interactions are more time-sensitive than general help requests
- Model: need is posted → available providers come to it (reverse marketplace), not "browse providers and hire one"

Open questions: do rate cards become per-request defaults? Feed vs. push notification for new requests? Acceptance flow shape?

---

## [2026-03-30] other

Pre-existing TypeScript warnings cleanup — during Sprint 42 we saw recurring ✶ warnings in files we touched but didn't introduce: unused `data` params in notificationTemplates.ts, unused `feedComposer` import in feed.ts, unused `userBehavior` in feedComposer.ts, unused `res`/`error` params in cleanup-service middleware helpers, unused `match` implicit any in generate-docs.ts. These are harmless but noisy. Proposal: dedicate one small task per sprint to clean 3-5 of these (fix `_`-prefix unused params, type the implicit any). Low-effort, keeps the codebase tidy, improves signal-to-noise in the IDE diagnostic panel.

---

## [2026-03-31] open-question

Should service requests (paid provider requests) be community-scoped or platform-scoped? Currently they follow mutual aid requests into a community, which roots trust scoring and dibs candidate selection in community membership. The alternative: service requests are platform-wide, but trust scores and prior interactions still influence provider ranking/dibs. The dibs model already hints at platform-scoped (requester picks a specific trusted person regardless of community overlap), but the current `getEligibleCandidates` query still requires community context. Needs a design session before the provider experience sprint. Affects: dibs candidate selection, provider directory model, trust score scoping, and the open question of whether a provider's reputation travels across communities.

---

## [2026-04-01] architecture

Process improvement: we keep finding bugs through manual testing that could be caught earlier with better error infrastructure. Sprint idea: (1) structured error logging with context (service, endpoint, user, payload) sent to a log aggregator or error tracker (Sentry/Datadog/Axiom free tier), (2) frontend error boundaries that show friendly messages AND log to the tracker, (3) a convention for distinguishing user-facing 400 errors (show the message verbatim) from unexpected 500s (show "something went wrong, ref: [request-id]"). Currently errors like missing title, wrong urgency value, and wrong schema name all silently surface as generic messages. Concrete steps: wire up Axiom or Sentry across all services + frontend, add a global error boundary in Next.js `_app.tsx`, and standardize the error response shape to include a `type: 'user_error' | 'system_error'` discriminator.

---

## [2026-04-02] ux

Feed improvement: a confirmed match should be considered as a commitment for both the requestor and the helper. Currently a match may appear in the feed as an open request even after it's been accepted. Both parties should see it reflected in CommitmentsTab once a match is confirmed, and it should no longer surface in the browse feed as available.

---

## [2026-04-02] ux

**Ongoing**: The UI needs to be continuously simplified — not a single sprint, but a lens applied to every sprint. Each sprint should ask: what can we remove, consolidate, or make less noisy? Priority areas to watch: tab count, card density in CommitmentsTab, provider mode switcher discoverability, and the dashboard header area.

---

## [2026-05-06] ux

Community and provider are 2 facets of the same user — not separate modes. A provider should be able to browse the community user dashboard and act as a community member without switching contexts.

---

## [2026-05-06] ux

Provider and community facets should have different color patterns — visual language that signals which context you're operating in without requiring a mode toggle.

---

## [2026-05-17] framing

Make sure that simplicity is the default. When in doubt, do less — simpler code, simpler abstractions, simpler flows. Complexity should require justification; simplicity should not.

---

## [2026-05-19] architecture

**Community fission — two models (both still ideas)**

*Split (mitosis):* Triggered at ~Dunbar ±10. Full trust inheritance. Groups formed by interaction density clustering, random tiebreaker for ambiguous cases. Requires collective decision by moderators/admins. Daughter communities should start with a high cross-community prior with each other — they share history.

*Small group fission (pioneering):* A subset breaks off. Partial trust inheritance only. Two distinct motivations need different mechanics: deliberate offshoot vs. schism. Nothing designed yet.

---

## [2026-05-19] architecture

**Governance model**

- Founder group: 5–6 people, initialized at community creation, handles moderation/admin/governance.
- No permanent roles: roles reflect current trust, not historical status. Power flows toward demonstrated trustworthiness over time.
- Governance as a function of trust: governance rights expand as community trust matures. Prevents bad actors from creating a community and immediately setting harmful norms.
- Templates: communities can start from scratch or from templates. Questionnaire matching finds similar communities and suggests their governance models — cultural transmission by design.

---

## [2026-05-19] framing

**Macro argument — hold for later (do not add to site yet)**

Every major technological shift follows a consolidation → diffusion arc. Current warning flags — oligarchy, low engagement, populism, inequality — are all symptoms of captured trust and hollowed community. Karmyq as infrastructure for the diffusion phase.

Hold until: governance layer is built, federation exists, third-level fractal has real mechanics behind it.

---

## [2026-05-19] architecture

**Anti-oligarchy as architectural principle**

Non-permanent roles are the community-level answer to entrenchment. Eligibility gated by trust score, ratified by community. Roles are a reflection of current trust, not a reward for past trust.

---

## [2026-05-19] other

**Blog on karmyq.org — testimonials and stories**

Add a blog to the landing site where community members can post testimonials and stories. Needs: governance on who can publish (e.g. community trust threshold, admin nomination), an editorial process (draft → review → publish), and a content model. Good surface for social proof and mission framing.

---

## [2026-05-20] ux

**Browse feed filter in On-duty mode (Sprint 61 candidate)**

Sprint 60 forks Browse by provider availability but the on-duty experience is too blunt — it only shows provider-matched requests. Better model:

- **Off-duty**: community feed, no controls (current behavior)
- **On-duty**: 3-chip segmented control above the feed — **Community / Provider / Both**
  - *Community* → normal unfiltered community feed
  - *Provider* → filtered by provider service types (current on-duty behavior)
  - *Both* → unfiltered, but provider-type requests get a visual callout

State: persist choice in `localStorage` keyed to provider mode. Default for on-duty → *Provider*.

**Color coding for request origin:**
Cards in the feed should have a subtle visual signal to distinguish request type, especially in *Both* mode:
- Provider requests (matching provider service types) → amber/orange left-border accent
- Community requests → existing primary/green accent

Color is derived client-side from `request_type` — no backend change. Could also use a small "Provider match" badge on the card rather than (or in addition to) the border.

Files to change: `apps/frontend/src/components/BrowseFeed.tsx`, `apps/frontend/src/pages/dashboard.tsx` (pass `browseMode` state down).

---

## [2026-05-20] other

Bug: clicking "Withdraw Offer" on the Active tab returns "Only the requester can reject this match." The withdraw action is calling the wrong endpoint or passing the wrong role — the responder (helper) should be able to withdraw their own proposed offer, but the rejection guard is treating it as a requester-only action.

> **Resolved — record-keeping only (verified 2026-06-15, Sprint 100 planning).** The reject/withdraw
> guard at `services/request-service/src/routes/matches.ts:448-453` now permits **either match
> participant** (requester *or* responder); the old requester-only string "Only the requester can
> reject this match" no longer exists anywhere in the codebase (current message: "Only match
> participants can reject or withdraw."). A responder can withdraw their own proposed offer. Fixed in
> the Sprint 85/92 match-lifecycle work; this entry was just never annotated. No further action.

---

## [2026-05-20] framing

Feeds and dashboards need to be designed fit-for-purpose. These are not Facebook-style infinite feeds — they don't have to keep scrolling forever, and curation probably matters more than volume. Need to start from what the platform is actually trying to do (connect people who need help with people who can give it, within a community of trust) and design the feed/dashboard experience backwards from that goal — not borrow patterns from social media.

> **Addressed by Sprint 84** (2026-06-03): turned into a design direction — see
> [`docs/design/sprint-84-unified-feed/README.md`](design/sprint-84-unified-feed/README.md). Sprint
> 85 implements the unified feed (Dashboard Home first). The Withdraw-Offer role bug in the
> [2026-05-20] "other" note above is carried to Sprint 85 (§7.4).

---

## [2026-05-24] architecture

Data cleanup should be a priority in coming weeks — stale simulation data, orphaned records, and test state are accumulating on the demo server and making the platform harder to evaluate clearly.

---

## [2026-06-04] framing

We need to deliver the "platform forgets" claim in a serious way soon. The "designed to forget" / trust-atrophy promise (manifesto §7, ADR-066) is currently only *structurally enforced in feed ranking* via the decayed trust-edge weight (`trust_edges_live.current_weight`) — that's ranking math, not a visible, trustworthy promise. To honor the claim we need real forgetting members can see and feel: actual data retention/forgetting policy (what's deleted/decayed and when), visible decay in the UI (a relationship/trust edge perceptibly fading over time), and possibly user-facing controls or transparency about what the platform remembers vs. lets go. Not just an invisible exponential in the sort key.

---

## [2026-06-07] ux

The landing page on karmyq.org can have an analytics section that shows the trends that helps tell the story. This is for development in the far future.

---

## [2026-06-08] ux

Community / service-provider link-up seems confusing. We need to clean it up.

---

## [2026-06-09] architecture

**Dibs candidate as server-side relationship routing (not a UI hint).** `GET /requests/:id/dibs-candidate` should treat first-ask as relationship routing that *strengthens existing bonds*: route similar future asks toward someone the requester has successfully interacted with before. Sprint 92 (PR #77) shipped the correctness floor — derive provider-vs-neighbour `kind` from the **persisted** `request_type` (ignore `?type=`), matching `POST /dibs` rules so client can't influence the pool. The next step is to return the server's *judgment*, not just a pool result:

```
candidate: {
  userId,
  kind: 'neighbor' | 'provider',
  reason: 'prior_similar_success' | 'trusted_neighbor' | 'provider_match',
  relationshipContext: { priorCompletedMatches, lastInteractionAt, similarCategory }
}
```

Server rules: what kind of request is this? who has helped this requester before? was the prior interaction completed/successful? is the task similar enough (category)? still eligible/active/trusted/in-community? frame as "ask this neighbour first" vs "book this provider again". UI then renders the server's reason ("You've worked with Maya on something similar — ask them first?") instead of recreating the logic. Scope: response-contract change + DibsPrompt copy rework + tests + ADR-072 update. Candidate for the next sprint.

---

## [2026-06-10] architecture

**Shared `sendError` envelope violates the CLAUDE.md `error: "CODE"` string contract.**
`packages/shared/utils/response.ts` `sendError` emits `error: { code, message }` (an OBJECT),
while CLAUDE.md's API contract specifies `error: "ERROR_CODE"` (a string). Rendering that object
directly into JSX throws React #31 ("Objects are not valid as a React child") → the whole-app
ErrorBoundary (the Sprint 93 login-401 crash). Sprint 93 defended the **read** side only —
`api.ts` interceptor now coerces `data.error` to a string, and a shared `getErrorMessage` helper
(`apps/frontend/src/lib/errors.ts`) guards the five JSX-bound page sites — but did NOT change
`sendError`'s shape, because every backend consumer depends on it (flipping it is a cross-service
migration). Follow-up: pick the canonical error contract (string `error` code + separate
`message` field, or keep the object and update CLAUDE.md), then migrate every service + client
consistently. Touches all services' error responses and the frontend error-handling paths.

> **Addressed by Sprint 94 / ADR-074 (2026-06-11):** canonical contract is
> `{ success:false, message:string, error:string }`; shared helpers and shared middleware now emit
> the string-code shape. Direct route literals remain documented drift rather than a full sweep.

## [2026-06-15] architecture

Sprint 100 candidate: increase simulation pace / data growth so test users fill out with good,
lively data. Maria has rich depth (15 communities, providers, trust) but her dashboard Home reads
empty — root cause: ~335 `proposed` responder matches (103/week) that don't surface as actionable
items on Home (they sit in `proposed` state). The sim is very active platform-wide (1019 open
requests, 3543 matches in 2 days), but that activity isn't translating into responder-facing Home
activity for established users. Two threads:
(1) raise sim pace + spread fresh requests across more test users so multiple demo accounts look
lively;
(2) investigate whether `proposed` matches should surface on responder Home/Helping (possible
feed/surfacing gap, bigger than the Sprint 99 frozen scope). See
`docs/bugs/sprint-99-release-experience-audit.md`.

---

## [2026-06-24] ux

Belonging graphs are too buried — they should be more front-and-center, not tucked into a profile section / dashboard widget / community sub-tab. The graph is "the primary way Karmyq tells a member's story" (ADR-081), so its placement should match that altitude. Possible directions: a top-level nav entry for `/network`, surfacing the belonging graph higher on the dashboard/home, or an onboarding moment that shows a new member their (growing) network. Follow-up to S111, which built the engine + explorer but kept the entry points modest.

---

## [2026-06-25] design

Community tab: "My Network" and "Community" views do almost the same thing — overlapping purpose/content. Rethink what each is for before/while building S112 PR B (My Network prominence). Candidate split: My Network = the member's personal belonging graph + relationships (ego-centric); Community = the community-wide aggregate/health/steward view (group-centric). Clarify the distinction so the two don't duplicate, and make navigation reflect it.

> **Planned — Sprint 113 PR B (2026-06-25).** Resolved via the **fractal metaphor**: the two views are
> two zoom levels of one structure, not duplicates — *My Network* = ego scale (you + your people/
> communities, travels with the member); *"How we're connected"* = the level up, communities-as-nodes at
> the community/group scale. PR B makes the distinction legible in nav, labels, and entry points. See
> `docs/superpowers/specs/2026-06-25-sprint-113-belonging-truth-prominence-design.md`.

---

## [2026-07-08] infra

Regenerate `infrastructure/postgres/init.sql` from a fully-migrated schema so there is ONE seed path everywhere. Today init.sql is a drifted fresh-install snapshot: it lags the 64-migration chain (missing federation/governance/ui_schemas, `chk_help_requests_status`, `trust_decay_config`, `trust_edges.stability`, ...), which is why CI needed `scripts/ci-apply-full-schema.sh` (PR #143) — an explicitly-acknowledged CI-only convergence workaround, not the root-cause fix. The fix-forward move: `pg_dump --schema-only` against a DB that has had `scripts/apply-migrations.sh` run to completion, then reconcile RLS/ownership statements and init.sql's hand-written comments/seed data. Higher-risk task (touches every fresh-install path: local docker-compose, CI, any new env) — deserves its own sprint/PR with the CI full-schema job as its safety net. Until then, every new migration that CI must catch may need a sentinel added to ci-apply-full-schema.sh. Related smaller follow-up: demo never receives edits made to already-tracked migration files (apply-migrations.sh skips them) — the uq_*_global guard indexes from PR #143 exist only in CI/fresh installs; verify demo's `auth.generate_invitation_code` is the REGEXP_REPLACE version (it should be, via 009's original run) and ship a small NEW convergence migration if any of this is ever needed live.

> **Addressed by ADR-087 / PR #153 (Sprint 120 PR B, 2026-07-21).** `init.sql` is now the generated
> product of the migration chain (`scripts/regenerate-init-sql.sh`), seeded with `public.schema_migrations`
> so fresh installs don't replay; a real `--drift-check` mode in `scripts/ci-apply-full-schema.sh` +
> a promoted regression gate guard against future drift. See ADR-087.

---

## [2026-07-22] ux

**Deferred structural findings from the Sprint 120 PR C five-second audit**
(`docs/superpowers/research/2026-07-16-sprint-120-five-second-audit.md`; the audit's quick wins
R-1…R-8 shipped in PR C at v11.32.0).

- **R-9 — raise content above the fold.** On `/dashboard` at 1440 the first actual ask starts at
  ~60% of the viewport height; at 375px it is entirely below the fold. Everything above it is
  chrome, greeting, lede, and the "My Network / Explore →" promo card. Reference products (Nextdoor,
  Buy Nothing) put evidence first and explanation second. Fix shape: collapse the greeting/lede block
  and demote the promo below the first two asks. Deferred because it re-opens the S119 hierarchy work
  and deserves its own design pass.
- **R-10 — a real first-run path for a sparse member.** A degree-1 member sees the same "led by the
  relationships that make help possible" lede, the same feed shape, and the same promo as a rich
  member. PR C's R-7 adds a prompt on `/network`; the deeper answer is a guided "get your first
  connection" flow. Note the demo's own trust graph is sparse — 19 users sit at degree 1 and the
  designated "rich" persona `maria.reyes` has only 4 connections.
- **R-12 — graph label legibility at 375px.** Node labels on `/network` are pale grey on cream and
  "Maria Reyes"/"James Okafor" visually collide at mobile width. Deferred because label styling sits
  inside the pinned S115/S118/S119 visual-encoding contracts and needs regression pinning first.

Also unaudited this pass and worth a future five-second run: request detail, the create-request
wizard, community detail + steward tabs, profile, notifications, the messaging thread, and the
md→lg topbar rhythm.

---

## [2026-08-03] deps

**The "platform floor" arc — Sprint 123 candidate.** Sprint 122 PR 3 closed three Dependabot
majors with written rationale and **no ignore rule**, because each is a floor-raise that the
others depend on rather than a bump that can land alone. They must go in dependency order:

1. ~~**Runtime floor off `node:18-alpine`.**~~ **DONE — Sprint 122 PR 5 (v11.40.0, ADR-090).**
   Pulled forward out of S123 because node-redis 6 (#169) declares `engines.node: ">= 20.0.0"` and
   could not land on Node 18 honestly. All 23 base-image lines across 12 Dockerfiles are now
   `node:24-alpine`, root `engines.node` is `>=24.0.0`, and
   `tests/regression/sprint-122-runtime-floor-gate.test.ts` blocks on image/`engines`/CI alignment.
   ⚠️ **Node 20 was ALSO EOL** (2026-04-30) — `apps/frontend` and `tests/Dockerfile.test` were on it.
   And the floor was already being violated: **61 production packages declared a Node floor above 18**
   before redis was even considered. **Steps 2–4 below are now unblocked.**
2. **`@types/node` 20 → 26** (#171). Purely a types bump, but it asserts Node 26 APIs exist; it is
   a lie about the container until step 1 lands.
3. **TypeScript 5.9 → 7** (#168). TS 7 is the Go port (`tsgo`). Blast radius is every workspace's
   `tsc --noEmit`, plus `ts-jest`, which currently sits pinned at 29.4.6 (see below).
4. **ESLint 9 → 10** (#170). Sprint 121 PR 3 just migrated to flat config, so the structural work
   is already done; 10 mainly drops old Node and removes deprecated APIs. Cheapest of the four,
   but sequenced last because its parser follows TypeScript.

**~~Carry-forward blocker~~ — RESOLVED in Sprint 122 PR 4 (v11.39.0, ADR-089).** `ts-jest` is no
longer pinned; the root override is deleted and every workspace declares `^29.4.12`.

⚠️ **The root cause recorded here by PR 3 was WRONG, and so was its premise.** It blamed the root
`jest.config.js` supplying an **inline `tsconfig` object**, and proposed pointing ts-jest at each
workspace's real `tsconfig.json`. PR 4 tested both claims:

- With the real tsconfig path in place, ts-jest 29.4.12 **still** failed with the identical
  `TS2307`; with `typesVersions` added and the inline object deliberately restored, it passed.
- An inline object does **not** stop ts-jest 29.4.11+ reading `tsconfig.json`. Measured on 29.4.12:
  it still resolves `apps/landing/tsconfig.json` and inherits `strict`, `target` and
  `isolatedModules`, exactly as the path form does — it merges the inline keys on top.

**Actual cause:** ts-jest forces `moduleResolution: node10` whenever it forces `module: commonjs`
— in *every* 29.x, 29.4.6 included — and `node10` does not read `exports` maps. No tsconfig can
avoid it (`node16` and `bundler` are both substituted to `node10` alongside `module: commonjs`).
The fix is **`typesVersions` in `packages/shared/package.json`**, generated from the `exports` map
and held identical to it by a blocking test. See
[ADR-089](adr/ADR-089-ts-jest-subpath-type-resolution.md).

PR 4 initially made the inline-object-to-path change anyway, on the theory that it restored dropped
`strict`/`target`/`lib`. When that theory was measured and failed, the change was **reverted** — a
config churn with no demonstrated behavioural difference is not worth shipping. The transforms are
unchanged from master.

**The tell that was missed:** request-service's suites passed on 29.4.6 *under node10*, which
node10 structurally cannot do for an `exports`-only subpath. That "impossible pass" was a
resolution-cache accident and should have been treated as the anomaly to explain, not as the
baseline of correctness.

---

## [2026-08-19] architecture

We should build features to import networks from Nextdoor, Facebook, Twitter and other social
networks from their data extracts. This should be able to help with network lock-in.

---

## [2026-09-08] other

PR #221 follow-up: make the integration PostgreSQL readiness probe use an explicit TCP host
(`pg_isready -h ...`). The independent review relayed by the maintainer attributes the transient
Integration Tests failure to a Unix-socket startup race; the rerun passed. Verified source:
`tests/docker-compose.test.yml:26` currently runs `pg_isready -U karmyq_test` without a host;
`.github/workflows/ci.yml:299` starts that test environment. Preserve the failure/rerun evidence
and verify the startup behavior when implementing. Track separately from PR B's release bump.

---

## [2026-09-08] other

PR #221 follow-up: close the `eslint-config-expo` SDK policy coverage gap. It is declared in
`apps/mobile/package.json:60`, but the `expoFamily` predicate at
`tests/regression/sprint-122-expo-sdk-alignment.test.ts:117` excludes its name and `SDK_PINNED`
at line 103 does not include it. Consequently the derived SDK-managed ignore inventory at
line 120 omits it, and `.github/dependabot.yml` has no explicit entry. Extend inventory coverage
with a failing fixture and validate the intended SDK/security-update policy in a separate task.

---

## [2026-09-13] architecture

Resolve the guided demo's story from the database at request time instead of storing four ids in
`DEMO_*` environment variables.

Sprint 129 made the current design survivable — rotation is wired, the failure reason is logged, and
a daily monitor warns ~14 days before the rows are deleted. But the design itself is still "four
hardcoded ids pointing at rows that a cron job deletes", and every safeguard added is compensating
for that. Resolving Maria's most recent coherent story by query (own request + its match; own service
request + its offer; persona active and non-admin) would make the configuration unable to go stale:
no rotation to forget, no monitor to heed, no `.env.demo` rewrite on a live host.

It is deliberately NOT in Sprint 129: it changes what the demo *is* (a fixed curated story versus a
derived one), it needs an ADR, and it must not ride along with an outage fix. Weigh it against the
"finite live stories" principle in `docs/guides/demo-data.md`, which is a deliberate choice rather
than an accident. Background: BUG-039, BUG-040.

---

## [2026-09-13] other

**Done in Sprint 134 PR E (2026-10-21):** the file step fires on `always() && (failure() || issue != '0'
|| status != '0' || result == '')`, the close step needs `outcome == 'success'`, `status == '0'` and
`issue == '0'`, and the fail step is unchanged; fallback body and `GH_REPO` added. Gate:
`tests/regression/sprint-134-expo-drift-workflow.test.ts`; the condition model is now shared in
`tests/regression/helpers/workflowConditions.ts`. Line numbers below are historical. **Still open:**
(a) one repo-wide gate over every step that runs `gh issue create|comment|close`, with shared failure
shapes, instead of one test per workflow; (b) a close step that fails on a green run (a `gh` or
GraphQL error) still leaves a red run with nothing filed, in both workflows.

`.github/workflows/expo-sdk-drift.yml` still has the silent-failure gap that Sprint 129 fixed in the
new demo-health workflow.

Its reporting steps are gated on `steps.check.outputs.*` at `:154`, `:232` and `:262`. GitHub applies
an implicit `success()` to every `if:`, so a failure in checkout, setup-node or `npm ci` skips all
three: the run goes red and no issue is filed. That is precisely the ignored-signal problem BUG-035
was filed for, reappearing one layer up. It also tests `issue == '1'`, which reads an empty output —
what a check that exits 0 without writing `GITHUB_OUTPUT` leaves behind — as "nothing to report".

Fix shape is known and already implemented next door: `always() && (failure() || outcome != 'success'
|| issue != '0' || result == '')`, plus a generic fallback body when the payload is empty. See
`.github/workflows/demo-health.yml` and `tests/regression/sprint-129-demo-health-workflow.test.ts`,
whose state table would port across directly.

---


## [2026-09-14] architecture

**Batch the `/communities` community-trust fan-out into one request.** After BUG-031 the per-card
calls no longer error, but the page still makes one `GET /reputation/community-trust/:id` per card
(N+1, `pages/communities/index.tsx:124`). A batch read, for example
`GET /reputation/community-trust?ids=…`, would collapse that to one call.

It was deferred from Sprint 129 because it changes reputation-service's public surface. It also has
a privacy constraint that a naive batch would break: the response must not reveal which ids were
unknown, non-member or undersized. Every denied id must come back exactly as a permitted id with no
score does (`null`), and the batch must not echo, drop or reorder ids in a way that separates those
cases. Carry the cross-cause equality test from
`services/reputation-service/tests/regression/sprint-129-community-aggregate.test.ts` over to it. BUG-043
(the double fetch) is the cheaper win and should land first.

**Largely obsolete (Sprint 130 PR A):** `/communities` now requests the aggregate only for the
caller's joined communities (BUG-044), so the N+1 is bounded by membership count, not the list size.
Revisit only if members commonly belong to many communities.

---

## [2026-09-16] architecture

**Dependabot #244 (`@eslint/js` 9 → 10) and #245 (ioredis 5 → 6) are deferred to Sprint 132.**
Maintainer decision, 2026-09-16. Both are majors that appeared after Sprint 131's scope was
approved, so they are outside its D-series (#224–#230, of which #227/#229 were superseded by
#247/#246). Sprint 131 ships its approved seven; these two are the head of Sprint 132's dependency
queue.

Why each needs its own PR rather than a grouped bump:

- **#245 ioredis 5 → 6** is the riskier one. Check which workspaces actually import `ioredis`
  before bumping — messaging-service uses `redis`, not `ioredis`, so the importer set is not the
  obvious one. Bull/queue consumers are the likely holders, which puts the event pipeline
  (`karmyq-events`) in the blast radius.
- **#244 `@eslint/js` 9 → 10** is dev-only but a flat-config major; expect lint-config breakage
  rather than runtime breakage, and verify the repo's eslint config shape against the new major.

**#243 (bcryptjs 2.4.3 → 3.0.3 + `@types/bcryptjs`) is also deferred to Sprint 132.** Maintainer
decision, 2026-09-17, to preserve Sprint 131's approved scope. (An earlier line here called it "not a
major"; it is one.) bcryptjs hashes passwords in auth, so give it its own PR with a test proving
hashes created under 2.x still verify under 3.x.

Refresh every proposal number against `gh pr list` before acting: Dependabot closes and reopens
these as new versions publish, which is exactly how #227/#229 became #247/#246.

---

## [2026-09-17] Three follow-ups from Sprint 131 PR B2's `/simplify` altitude pass

BUG-046 (declare what you import) shipped in PR B2 with a repo-wide gate. The altitude review found
three deeper changes that were **deliberately left out of B2** because each breaks one of that PR's
invariants — "no new lock package nodes, no version change" or "no application code changes".
Ordered cheapest first. All were verified against the repo on 2026-09-17, but re-verify before acting.

**1. `scripts/` is the one corner the gate cannot see.** `scripts/package.json` exists and is tracked
(`@karmyq/scripts`, declaring `pg`, `bcryptjs`, `@faker-js/faker`), but `scripts/` is **not** in root
`workspaces` (`["apps/*","services/*","packages/*","tests"]`), so `npm ci` never installs it and
`allWorkspaces()` never scans it. Its tracked `.js`/`.ts` files import `pg`, `bcryptjs`,
`@faker-js/faker`, `semver` and `axios` purely through root hoisting — exactly BUG-046, untreated.
There is also an orphan `scripts/package-lock.json` that nothing installs from.
Fix: add `"scripts"` to root `workspaces`, delete `scripts/package-lock.json`, add `'scripts'` beside
`'tests'` in `allWorkspaces()`, then fix whatever the existing gate reports. **Its own PR:** adding a
workspace changes what `npm ci` installs, so it moves the installed tree and needs the dependency lane.

**2. `packages/shared/api/{client,mobile-storage,web-storage}.ts` are dead and deleting them removes
the gate's whole `ALLOWLIST`.** They are absent from shared's barrel, its `exports` map and its
`typesVersions` (ADR-089 / Sprint 122 PR 4 removed those exports but left the files), and no tracked
file imports them. Deleting the three drops the two allowlist entries, their staleness test, three
`exclude` lines in `packages/shared/tsconfig.json` **and** the `rm -f` stanza at
`apps/frontend/Dockerfile:25-27` that exists only to delete them at build time. Left out of B2 because
it edits application source and a Dockerfile.

**3. Root's `dependencies` block is now mostly deletable — and holds one package with no importer.**
After B2, 12 of root's 14 runtime deps have **no** root-level importer at all (`express`, `jsonwebtoken`,
`cors`, `dotenv`, `axios`, `bull`, `express-rate-limit`, `ioredis`, `redis`, `winston`, `zod`,
`@alloc/quick-lru`); only `pg` and `bcryptjs` have any, and only from the non-workspace `scripts/`
package in item 1. That includes **`@alloc/quick-lru ^5.3.0` in root production dependencies with no
importer** — the shape CLAUDE.md's *Workspace dependencies* rule forbids ("never add a root-level
production dependency to satisfy an advisory — it lands in every service image"). Doing item 1 first
rehomes `pg`/`bcryptjs`; then root's runtime deps can go, which makes stranding *impossible* rather
than merely detectable: `strandedFromRoot()` collapses to "root declares no runtime dependencies" and
`DIVERGENCE_ALLOWLIST` is eliminated rather than maintained. **Separate PR, maintainer hand-over
required** — it changes the installed tree for every service image.

---

## [2026-09-22] Rate limiters run before `authMiddleware` in eight of nine services, so per-user keying is almost never reached

BUG-049 fixed the key itself — anonymous callers are now keyed by client IP instead of sharing one
bucket. But the `user:<userId>` branch in `packages/shared/middleware/rateLimit.ts` is still **dead at
almost every mount site**: eight of the nine limiter-mounting services position the limiter ahead of
`authMiddleware`, and `app.use(globalRateLimiter)` is app-level, so `req.user` is never set when the key
is computed. **social-graph-service is the exception** — `app.use(authMiddleware)` at `src/index.ts:135`
precedes six route limiters, which do key by user — so the question is not "make the branch live" but
"why does one service differ from the other eight".

The practical effect is that limits are per-IP in eight of the nine limiter-mounting services, whatever the
presets' comments say about "per user" (`RateLimitPresets.standard`, `readHeavy`, `readLight` all claim
per-user limits). In those eight, users behind one NAT share a bucket and one authenticated user on two
networks gets two. In social-graph-service's six post-auth mounts the presets' wording is already accurate,
which is what makes the inconsistency worth resolving deliberately rather than by accident.

Making per-user keying live means moving the limiters after `authMiddleware` in seven services. That is
**not** a mechanical follow-up: a limiter positioned after auth no longer protects those routes against
an anonymous flood, which is the thing the limiter is most needed for. Either the presets' documented
intent should change to per-IP, or routes need two limiters at different positions. Needs its own
design pass.

---

## [2026-09-23] notification-service loads expo-server-sdk lazily and untyped, so neither the deploy nor the compiler checks it

Two follow-ups from Sprint 131 D4's `/simplify` altitude pass. Both change behavior or typing, so they were
kept out of that dependency-bump PR.

**Load the SDK at boot.** `src/lib/expoPush.ts` loads the SDK inside `getExpoModule()` on the first push, a
leftover from the belief that an ES module needs a dynamic `import()` (tsc emits `require()` there anyway). As a
result a broken SDK passes every deploy health check and first shows up as a `❌ Failed to process …` log on the
next offer or on-duty event. A static `import { Expo } from 'expo-server-sdk'` with a module-level client would
load it at startup, where `deploy.sh`'s container health check and CI's rollback would catch a failure inside
the real image. Cost: SDK load failures become boot failures rather than per-push rejections — a deliberate
behavior change. `tests/regression/sprint-131-expo-push-real-sdk.test.ts` should pass unchanged (a static
import also compiles to `require()`); the one test importing `src/index` already mocks `lib/expoPush`.

**Type the SDK.** `_ExpoClass` / `_expoInstance` are `any`, so tsc checks nothing about the SDK's surface. Typing
them from the package (`import type { Expo }`) has byte-identical emit and would turn the D4 test's I1/I2
mutations into compile errors on every build, including Dependabot's own PR images. The static import above
brings the types for free.

---

## [2026-09-23] architecture

**Dependabot #263 (motion 12 → 13) and #265 (dotenv 17.4.2 → 18.0.1) are deferred to Sprint 132.**
Maintainer decision, 2026-09-23, following the #243–#245 precedent: both are majors that appeared after
Sprint 131's scope was approved.

What each needs when its turn comes:

- **#265 (dotenv 17 → 18)** bumps root plus nine workspaces, and CI is green on the proposal. D1 (#253)
  needed `{ quiet: true }` at every call site because 17 flipped a logging default. Re-verify how 18's
  `config()` behaves against the installed package, not the changelog, and keep the
  `sprint-131-dotenv-quiet` gate green.
- **#263 (motion 12 → 13)** touches `apps/landing` only. The proposal is red on the declarations gate's
  "each workspace's lockfile node mirrors its manifest" check. The cause is **not diagnosed**, so read
  the lock diff before assuming anything.

Not decided yet:

- **#266**, the dev-deps group: 8 minor/patch bumps, including jest 30.5.2 and turbo 2.11. It is red on
  `sprint-124-registry-independence`; cause not diagnosed.
- **#259–#261**, GitHub Actions minor bumps.

Refresh every proposal number against `gh pr list` before acting.

---

## [2026-09-23] Follow-ups from Sprint 131 D5's `/simplify` pass (built-in fetch in geocoding)

Not done in D5, which is a dependency PR; each needs its own scheduling decision.

- **geocoding swallows Nominatim failures as "no matches".** `callNominatimAPI`
  (`services/geocoding-service/src/geocodingService.js`) returns `[]` on a thrown error, a timeout or a
  non-2xx, so `/search` answers **200** with `source: "nominatim"` and empty results. Only a log line
  distinguishes an outage from a genuine miss. The deeper change is an `{ ok: false, code:
  'GEOCODER_UNAVAILABLE' }` result mapped to a 502/503 ADR-074 envelope. That is an API contract change:
  `apps/frontend/src/lib/geocoding.ts` consumes it, plus registry and CONTEXT. Failed lookups are already
  not cached (the `apiResults.length > 0` guard).
- **request-service's two outbound timeouts do not cover the body.** `src/routes/dibs.ts:81-89` and
  `src/routes/requests.ts:381-387` build an `AbortController` and a 3 s `setTimeout`, then `clearTimeout`
  once headers arrive, so the following `.json()` has no bound: a stalled body can hang a feed or dibs
  request. D5 proved `AbortSignal.timeout(ms)` covers a stalled body on Node 24; using it deletes the manual
  timer too.
- ~~**`scripts/check-image-size-upstream.js:161` calls `fetch` with no timeout.**~~ **Moot (Sprint 133
  PR S):** the script and its workflow were deleted with the image-size monitor (BUG-058).
- **geocoding leaves a non-2xx body unread.** Measured on Node 24.11.1: harmless for small bodies (the
  socket is reused). A 200 KB unread error body pins one socket per call until GC. Nominatim's error pages
  are small. If ever needed, use `await response.text().catch(() => {})`; **not** `body.cancel()`, which
  destroyed the socket and opened more connections than doing nothing.

## [2026-09-26] architecture

D6 (zod 4, shipped v11.69.0 in #272) close-out follow-ups, from the D6 plan's Step 7 and the
handoff's next-action list. None is scheduled.

1. Decide whether ids should ever tighten from `z.guid()` to RFC-strict `z.uuid()`.
2. Rename the deprecated `.strict()` / `.passthrough()` to `z.strictObject()` / `.loose()`.
3. `.url()` accepts `javascript:` URLs in both zod majors: decide whether any schema needs a
   protocol allowlist.
4. Replace the deprecated `error.format()` with `z.treeifyError()`.
5. Widen the `.uuid(` ban to also catch `.uuidv4(` / `.uuidv7(` style variants.
6. Drop `validateMultiple`'s dead zod-3 `errors` fallback.
7. Note the zod-3-compatibility shim in `packages/shared/CONTEXT.md`.

---

## [2026-09-28] architecture

D7 (next 16, shipped v11.71.0 in #275) close-out follow-ups. None is scheduled.

1. **Return to Turbopack.** Load fonts through `next/font/google` or a `<link>`, not a CSS `@import url(...)`, which Turbopack silently drops. Then drop `--webpack` from both build scripts, and replace the `landing-production-css` `@import` assertions with a check that the font loader is present.
2. **Landing's `transpilePackages: ['styled-jsx']`** was a webpack dual-React workaround. Its comment's `/500` claim is stale: landing is App Router only, and the export has no `500.html`. Re-check both when (1) lands.
3. **`scripts/deploy.sh` only warns when the landing build fails.** Fail the deploy instead, or surface a stale build in health. Pairs with BUG-054: the docs stamp never refreshes.
4. **`apps/frontend/Dockerfile.prod` looks stale.** It runs `npm ci --only=production` before a build, and no compose file references it. Delete or fix it.
5. **Landing's `target: es5` is archaic.**
6. **Messaging dead code:** `ChatWindow` is mounted nowhere, and `MessagingContext.selectConversation` emits a `mark_as_read` that the service never handles. `markMessagesAsRead` is imported but unregistered (`messageHandler.ts:2`), so read receipts do not exist today.
7. **The smoke account has no conversations.** maria.reyes's `GET /api/conversations` is empty, so a read-only smoke cannot cover messaging. Seed or name a demo account that has an existing conversation.

---

## [2026-09-28] tooling

D8 (cleanup-service on eslint 10) follow-ups. None is scheduled.

1. **CI lint is non-blocking repo-wide.** `ci.yml:78` and `test.yml:62,103` each end the lint step in `|| echo`, so no job can fail on a lint error. Only cleanup-service has a lint gate (`services/cleanup-service/tests/regression/sprint-131-eslint-10.test.ts`). Before making lint blocking, measure the current lint state of frontend, landing and mobile.
2. **The remaining eslint 9 declarers:** root, `apps/frontend`, `apps/landing` (`eslint-config-next` 16.3.5 peers `eslint >=9.0.0`) and `apps/mobile` (`eslint-config-expo` 57.0.2 peers `>=8.10`). Their plugin trees are unproven on 10, and Dependabot will likely propose eslint 10 for them next.

---

## [2026-09-29] D9 (ioredis 6) follow-ups

- **(a) Root declares `ioredis` in production `dependencies` and imports nothing** (`package.json:60`). That lands it in every service image, which CLAUDE.md forbids for new root deps. Dropping it, or moving root to 6, retires the D9 `DIVERGENCE_ALLOWLIST` entry in `tests/regression/sprint-131-workspace-declarations.test.ts`.
- **(b) `bull@4` pins `ioredis ^5.3.2`,** so the queue can never leave ioredis 5 while it is on Bull. Moving it means bull → BullMQ, a separate decision.
- **(c) Redis-outage cost is still ~10.5 s per cache command at outage start and up to ~42 s mid-outage.** ioredis flushes its queue only every 21st retry, and the attempt count grows through the outage, so once the v5 backoff caps at 2 s a window lasts ~42 s. The backoff is now pinned deliberately. This is the ~298 s-per-match CI hang noted at `ci.yml:330`. A fail-fast policy (`maxRetriesPerRequest: 1` / `enableOfflineQueue: false`) would be a behavior change that deserves its own plan.
- **(d) The root `overrides` now carry both `"undici@7.0.0 - 7.28.0": "^7.29.0"` and a bare `"undici": "7.30.0"`** (D9's mid-flight security pin). The range selector is now redundant. Bare exact pins (this one and engine.io's `".": "6.6.11"`) also force any future cross-major dependent onto that version. Narrow them to range selectors (e.g. `"undici@<7.30.0"`) in the next dependency PR, with a strict `npm ci`. **Partly done (Sprint 134 PR X):** the redundant selector is deleted; the bare pins (`undici` now 7.30.1, `engine.io`) remain.

## [2026-09-30] Dependency policy follow-ups

- **(a) `apps/mobile` moderate audit chain:** `decode-uri-component` ≤0.4.2 (GHSA-vcc3-ghjq-m6fr) ← `query-string` ← `expo-router`. There is no Dependabot alert, and npm's only suggested fix *downgrades* expo-router to 5.x, which the Expo SDK pins forbid. Revisit on the next Expo SDK move. It is not an ADR-059 blocker (moderate).
- **(b) Closed, not queued (maintainer 2026-09-30):** bcryptjs 3 (#243), dotenv 18 (#281), motion/framer-motion 13 (#282/#283), the dev-deps and production-deps groups (#274/#280), and the Actions bumps (#259–#261). Reopen only on a security advisory or a feature need.

## [2026-09-30] architecture

Individuals and communities should have **inventories**: things they can share. Essentially asset management. We also need to work on the **skills** part.

---

## [2026-09-30] open-question

Now that Claude accepts `AGENTS.md`, should the framework standardize on `AGENTS.md` as the single source of truth for multiple AI agents (Claude, Codex, Kimi, Antigravity, …) and deprecate `CLAUDE.md`? Today `CLAUDE.md` is the source of truth and `AGENTS.md` bridges into it.

---

## [2026-10-01] architecture

**Done in Sprint 133 PR A (2026-10-12):** retired the legacy matched-feed route and unused
frontend wrapper after scanning frontend, mobile and simulation consumers. The curated
feed continues to consume the same skill store through `getUserProfile`.

## [2026-10-08] Follow-ups from the BUG-061 `/simplify` pass

- **Route gate for caller identity read from the body.** No regression test stops BUG-061 from
  coming back. Copy the directory walk in `tests/regression/sprint-122-express5-route-params.test.ts`
  into a gate that fails when `services/**/src/routes` reads a caller-only name from `req.body`
  (`created_by`, `invited_by`, `offerer_id`, `requester_id`, `approver_id`, `admin_user_id`).
  Four endpoints legitimately name a *target* user and need an annotated allowlist entry each:
  `members.ts` POST members, `adminActions.ts` propose-match, `governance.ts` `nominated_user_id`
  and `dibs.ts`. Include a negative fixture that plants `const { created_by } = req.body`.
  Avoid a body-stripping middleware: it would silently break the four target-user endpoints.
- **One live-membership helper per service.** *(Partly done, Sprint 134 PR K / ADR-102: each of request, community,
  reputation and social-graph now has one `liveRole` module, used by every gate PR K fixed; the copies in files PR K
  touched collapsed onto it. The already-live inline copies listed below remain; see the 2026-10-22 PR K follow-ups.)*
  community-service has at least five hand-written
  copies of `SELECT role FROM communities.members WHERE … status='active'`. They include
  `activities.ts:16 getMembership`, `links.ts:16 isAdmin`, and `members.ts` POST/PUT/DELETE, and
  the copies already differ (`rowCount===0 || role!=='admin'` vs `rows[0]?.role !== 'admin'`).
  request-service has `inventoryDb.ts isActiveAdmin`.
- **`requireCallerId(req, res)`.** The `(req as any).user?.userId` guard plus the 401 is now
  copied about 10 times across community-service and request-service. It is defence in depth only,
  because every router sits behind `authMiddleware`.

## [2026-10-08] Directed-notify lookup should also check `expires_at` (Sprint 132 closeout carry-forward)

`services/notification-service/src/events/subscriber.ts:158-165` delivers a `directed_request_created`
notification only when `r.status='open' AND NOT r.expired`. The `expired` flag is set later by the
cleanup job, so a delayed or retried job that runs after `expires_at` but before the next cleanup
pass still notifies the owner about an ask that has already expired. Add `AND (r.expires_at IS NULL
OR r.expires_at > NOW())`. Use the same predicate as the rest of the directed-ask surfaces; check
the column name against `requests.help_requests` first. Then repin the privacy gate's SQL-hash
exception for that query. Small; fits any request/notification PR.

## [2026-10-13] Skill endorsements follow-ups (Sprint 133 PR B)

- **`match_completed` trust-edge increments are not idempotent.** `upsertTrustEdge` adds 1 to
  `match_completed_count` (and grows `stability`) per delivery, so a redelivered completion over-counts.
  PR B serialized it under the pair lock but kept the increment. The arc: derive
  `match_completed_count` by reconcile from `requests.matches` + `request_communities`, the way
  `endorsement_count` now is (`social-graph-service/src/services/endorsementReconcile.ts`).
- **Endorsement notification.** Tell someone when a match partner vouches for their skill (a
  `skill_endorsement_changed` consumer in notification-service needs its own dedicated queue: BUG-060).
- **Endorsement-weighted matching.** Feed ranking reads `auth.user_tags` only; a vouched skill could
  rank higher. Sprint 134 candidate; touches `packages/shared` matching.
- **Fission copies `endorsement_count`.** `community-service/src/services/fissionService.ts` copies it into
  child edges; the pair's next reconcile resets it to the match-derived value. Either stop copying the
  column or let reconcile treat split lineage as the parent community.
- **Vouch from the request page.** `/matches/:id` only redirects to `/requests/:id`, which exposes no
  completed partner, so PR B put vouching in the Helping-tab TrustCard and the People tab. A
  "vouch for <name>" prompt on a completed ask would need the partner id in `GET /requests/:id`.
  **[2026-10-28] Planned as Sprint 134 PR B** (`docs/superpowers/plans/2026-10-28-sprint-134-pr-b-vouch-from-request.md`):
  `viewer_partners` on the detail read, exposed per exchange to its two participants only; rating and vouching on the
  completed request page; `match_completed` copy fixed. The endorsement notification stays a later item.
  **[2026-10-28] Done in Sprint 134 PR B** (v11.104.0): `viewer_partners` on `GET /requests/:id`,
  the completed-exchange panel (rating + `MemberSkills endorsableOnly`) and the new notification copy; exposure rule
  recorded as an ADR-100 amendment. Still open: the "you were vouched for" notification (dedicated queue, BUG-060).
- **Remove the legacy `karmyq-events` handlers (ADR-101 follow-up).** After the PR Q deploy, nothing publishes to
  `karmyq-events`. Once a read-only check (ask first: shared demo server) shows `bull:karmyq-events:wait` and `:delayed`
  are empty, remove the legacy registrations in notification, reputation and social-graph (including the Sprint 132
  `match_completed` ones), drop the gate's `LEGACY_SUBSCRIBERS` allowance, and retire the live half of
  `tests/integration/sprint-133-bug-060-shared-queue.integration.test.ts`.
  **Also retire BUG-068 in the same PR** (maintainer, 2026-10-16): the dead request-service `POST /matches/:matchId/feedback`
  route, the `interaction_feedback_submitted` event (publisher, route-table entry, reputation handler), the simulation
  call (`api-client.ts:461`) and the health endpoint's reads of the `trust_scores` averages. Due **2026-10-29**. Decide in
  that plan whether `requests.interaction_feedback` and the average columns are dropped (migration) or left.
  **[2026-10-22] Done in Sprint 134 PR L** (code only; the drain check passed 2026-10-20). The health endpoint's reads
  and the data drop moved to PR L2 (maintainer, 2026-10-20). Reputation also left `EVENT_CONSUMERS` (ADR-101 amendment).
- **`karma_awarded` has a handler and a route but no publisher.** notification-service handles it (with milestone
  notifications) and ADR-101 routes it, but no service publishes it. Either publish it from the standing projector or
  delete the handler and route.

## [2026-10-19] Request-service read-boundary follow-ups (Sprint 133 PR V, #306)

Logged in the #306 description and the Sprint 133 handoff; captured here so they survive the handoff archive.

**Sprint 134 PR V, 2026-10-27:** owner-write opacity, canonical detail SQL, one community-first
live membership helper and list candidate pagination are implemented; real-SQL proof remains
pending CI. The review response selects API-only retirement of `help_offers.is_public`: privacy
updates accept/return consent only, while the inert column remains for a later schema PR. The
pair-index migration and assertion are removed. There is no schema change or demo-host step.

- **Owner-write 403/404 oracle.** Request owner-write routes still answer differently for "absent" and "not yours";
  make them uniform the way PR V did for offers (BUG-064).
- **Detail route on `requestReadableSql`.** `GET /requests/:id` still combines the boundary in JS
  (`services/request-service/src/routes/requests.ts:1674`); the real-database parity matrix guards the duplication.
  Move it onto the one SQL fragment in `db/eligibility.ts`.
- **One `isActiveMember`.** Two helpers exist with opposite argument order; keep one.
- **List-query performance.** CTE implemented in PR V. **Deferred index follow-up:** use EXPLAIN on
  representative real data before adding `matches(request_id, responder_id)`. The existing
  `idx_matches_request_id` already narrows each request to its matches; no speedup claim without
  measurements. Add the pair only if measured plans justify a later schema migration/regeneration.
- **`help_offers.is_public`.** Retired from the privacy API in PR V; reads retain BUG-064's existing
  owner/live-community audience. **Deferred schema follow-up:** drop the inert column in a later
  PR that already changes the schema and has regeneration authorization.

## [2026-10-21] open-question

Data exports are nice, but could they give people a way to harvest other members' data? How do we prevent that
kind of abuse? It is not simple: members share their email to register, which makes it reachable to others. We need
to work through data-safety considerations for exports (and community data access generally).

---

## [2026-10-22] Sprint 134 PR K follow-ups (BUG-069, ADR-102)

- **Move the remaining live-role copies onto each service's `liveRole` module.** Already live and correct, so left
  alone by PR K: community-service `members.ts` (POST/PUT/DELETE), `settings.ts` (3), `stats.ts`, `export.ts` (3),
  `norms.ts`, `communities.ts` PUT and DELETE `/:id`, `links.ts isAdmin`, `activities.ts getMembership`; request-service
  `providerReachService.isActiveMember` (reversed argument order) and `requests.ts` admin-notes/triage queries.
- **Platform-wide admin surfaces admit any community creator** — now **BUG-073** (open, proposed HIGH): `requireAdmin`
  (`/admin/schemas`), the trust-question writes and the provider-trust backfill admit an admin of any community, and
  creating a community makes you one. Needs a platform-admin decision.
- **Moderators cannot reach the moderator-capable admin actions.** The `/requests` admin-actions mount keeps
  `requireAdmin` (admin somewhere), so a moderator who is admin nowhere is refused before the handler's admin-or-moderator
  check. Either drop the chain's `requireAdmin` (the handlers already gate per request, but they check that the request
  exists before the gate, so non-admins would then see 404 vs 403) or narrow the handlers to admins.
- **Fusion actions load the proposal before authorizing.** accept/reject/start-vote/execute answer 404 for an unknown
  proposal id and 403 for a real one. Ids are `gen_random_uuid()`, so probing is impractical; accept/reject need the
  proposal to know which community to check. Make the two answers uniform if fusions ever become enumerable.
- **Delete the shared tenant middleware's claim role.** `packages/shared/middleware/tenant.ts` copies the claim's role
  onto `req.communityRole`, and `adminOnlyMiddleware` decides from it. No service uses either (the PR K gate enforces
  that); delete both in a shared-package PR.
- **Stacked `/requests` rate limiters count one request several times.** Each `/requests` mount in request-service runs
  `rateLimiters.standard` (express-rate-limit 8.7.0 increments, then only warns `ERR_ERL_DOUBLE_COUNT`), so an admin
  action counts once per mount it passes (3, as before PR K). Apply the limiter once per request.
- **Collective admins can link their collective to any community.** `POST /requests/collectives/:id/communities` admits a
  collective admin OR a live admin of the target community, so a collective admin needs nothing from the community they
  link into (pre-existing; PR K only made the community-admin half live). Decide whether a link needs the community's
  consent (an admin, or a pending link the community accepts).
- **request-service `tests/integration/dynamic-schemas.test.ts` is a dead manual suite.** It is not a `*.integration.test.ts`, so
  CI never runs it; it signs `userId: 'admin-user-id'` (not a UUID, so its admin writes already failed on the `uuid`
  `ui_schemas.created_by`) with a `role: 'admin'` claim that no issuer signs and `requireAdmin` no longer reads (ADR-102).
  Rewrite it as a root `tests/integration/*.integration.test.ts` with a live admin row, or delete it.

## [2026-10-22] The simulation never rates a completed exchange (Sprint 134 PR L)

PR L removed the simulation's `submitFeedback` action because it posted to the retired, always-failing request-service
`POST /matches/:matchId/feedback` and discarded the error. So the simulation has never produced rating data, and still
does not. If demo profiles should rate their exchanges, add a workflow that calls the live reputation-service
`POST /reputation/feedback` (ADR-036: participant of a completed match, one rating per match, attributed to one of the
request's communities, BUG-013). It would change demo standing over time, so it needs a decision before it ships.

## [2026-10-22] Event-gate and dotenv-gate depth follow-ups (Sprint 134 PR L `/simplify`, altitude review)

- **Put the consumer guarantee in the type system.** The event-routes gate finds handler registrations by matching a local
  closure named `register(`. Rename the closure and that rule goes blind. A typed factory in `packages/shared`
  (`createConsumer<C extends EventConsumer>(c)` returning `{ register(name: RoutedEvent<C>, h), start(redisUrl) }`, with
  `EVENT_ROUTES` declared `as const satisfies …`) would make the compiler reject a non-consumer service and a typo'd event
  name. Keep the regex rule until then.
- **The dotenv-quiet gate pins call sites by `file:line`.** Any edit above a `config()` call in one of its 14 pinned sites
  breaks it (PR L re-pinned request-service 36 → 35 after deleting an import). Keying by file plus each call's position
  among that file's calls, or by its normalized text, would keep the "every site resolves" proof without the line
  coupling. Not changed in PR L: weakening an identity key in a gate deserves its own decision.
- **Assert the worker-queue set, not retired names one by one.** The PR Q integration test checks that nothing attaches to
  `karmyq-events` and `karmyq-events-reputation`. Stronger: the set of `karmyq-events*` queues with live workers equals the
  names built from `EVENT_CONSUMERS` (one `CLIENT LIST`).
- **Delete the inert legacy queue keys on the demo.** After PR L deploys and its read-only check shows `wait`, `active`,
  `delayed` and `paused` at 0, `bull:karmyq-events:*` (including the parked failed jobs ADR-101 chose not to redrive) and
  `bull:karmyq-events-reputation:*` only use Redis memory. Removing them is a demo data operation: it needs its own
  authorization and a dry-run listing of the keys first. Owner: whoever runs PR L's post-deploy check.

## [2026-10-26] Dependency-gate follow-ups (Sprint 134 Security PR X)

Left alone by the security PR, which stayed within what the advisories earned. (Its review closed the stale
`body-parser@<1.20.6` target, the dead `undici` selector from the 2026-09-29 D9 follow-up (d), and the `qs` floor
under `body-parser` 2.4.0.)

- **Bare override floors loosen stricter dependents.** `"qs": ">=6.16.0"` had overridden `body-parser` 2.4.0's own
  `qs ^6.16.1` down (`npm explain qs`: overridden, was `^6.16.1`); PR X raised the floor to `>=6.16.1`, which only
  moves the problem to the next dependent that raises its floor, and with no upper bound a re-resolve could take a
  future `qs` 7 for dependents that declare `^6`. A selector, `"qs@<6.16.1": "6.16.1"` (the repo's
  `body-parser@<1.20.9` / `sharp@<0.35.5` form), lifts only copies below the floor and never loosens anyone. The
  other bare floors (`node-forge`, `minimatch`, `fast-uri`, `ip-address`, `browserslist`) behave the same way. Trace
  npm's selector matching before converting them.
- **A high package that also carries a moderate advisory cannot be exempted.** `evaluateAudit` clears a high entry
  only when every advisory reachable from it is exempted, and the registry accepts only `high`. `undici` (one high,
  two moderates) could not have been exempted had no fix existed. This fails closed, but leaves the exemption path
  unusable for such a package. The deeper fix also removes the gate's last dependence on npm's package ranking (the
  advisory-object rank check exists only because the evaluator skips entries below high): decide per advisory, not
  per package. Block every unexempted high or critical advisory object where it sits, keep critical unexemptible, and
  fail closed on a high or critical entry with no high or critical advisory reachable from it.
- **The local npm is not CI's.** `package.json` declares `"packageManager": "npm@10.8.2"` and the Windows PATH `npm`
  is 10.8.2, while CI takes the npm bundled with Node `24.x` (11.19.0 on Node 24.21.0, master run 39853173679). Their
  audit reports differ (gotcha `adr-059-cannot-tell-no-answer-from-no-advisories`). Aligning them would make the
  pre-push gate read what CI reads. Cheaper first step: have the gate print `npm --version` when it fails.

---

## [2026-10-26] architecture

**Platform admin as a separate role from community admin** (maintainer decision 2026-10-26: "We need to have admin of a
community and admin of the platform"). Tabled as a new feature for a future sprint; it is the fix for **BUG-073**.

Today "admin of any community" stands in for a platform admin, and any user who creates a community becomes one. The
surfaces that need the platform role: request-service `/admin/schemas` (`requireAdmin`), community-service's six
trust-question writes, and reputation-service `POST /reputation/provider-trust/recalculate`. `auth.users` has no role
column. The feature's spec has to choose how a platform admin is designated (an `auth.users` role, a config allowlist, or a
designated platform community) and whether `/admin/schemas` and trust questions should become per-community instead. The
check must read live state, not a JWT claim (ADR-102).

**Resolved (Sprint 141, ADR-105, on branch):** the designation is a separate `auth.platform_admins` table, granted by
operator SQL and read live. The catalogs stay global. The two follow-ups below are recorded as their own entries
(2026-11-12).

---

## [2026-10-28] Dependency-gate follow-ups (Sprint 134 security follow-up `/simplify`, altitude review)

Extends the 2026-10-26 *Dependency-gate follow-ups* entry. Both need an ADR-059 amendment, so neither went into the PR.

- **Moderate regressions rest on hand-kept test rows.** `scripts/audit-exemptions.js` skips anything below high, so
  `tests/regression/sprint-131-d9-security-overrides.test.ts` pins each floor this PR raised (node-forge, ip-address,
  fast-uri). The older floors (`minimatch`, `qs`, `browserslist`) and every `pkg@<x` selector have no row, so the table
  grows one PR at a time. The general fix is the per-advisory evaluation already proposed on 2026-10-26, with a live
  accepted-moderates baseline (BUG-041's `decode-uri-component` would be its first entry). It must keep the two-week
  SLA for newly published moderates rather than block every PR the day one publishes.
- **`fast-uri` is overridden across `ajv`'s declared major.** `ajv` 8.20.0 declares `fast-uri ^3.0.1`, and the bare
  `>=4.2.3` floor (`>=4.2.1` before it) hands it 4.x. The advisories also patched the 3.x line (3.1.9), so the selector
  conversion can restore `ajv`'s range only with a per-major pair (`fast-uri@>=3 <3.1.9` → 3.1.9 and
  `fast-uri@>=4 <4.2.3` → 4.2.3), not a single `fast-uri@<4.2.3` selector. Trace npm's selector matching first, as
  the 2026-10-26 entry says.

---

## [2026-10-28] Notification CTA labels live in two places (Sprint 134 PR B `/simplify`, altitude review)

- **The server's `ctaLabel` never reaches the client.** `generateNotification` sets `cta_label`
  (`services/notification-service/src/templates/notificationTemplates.ts:332`), but the insert writes only
  `(user_id, type, title, body, data, action_url)` (`services/notification-service/src/services/notificationService.ts:45-47`),
  `notifications.notifications` has no `cta_label` column, and the frontend `Notification` type has none. So
  `NotificationItem.getCtaLabel`'s hard-coded switch is the only label anyone sees, and every copy change is made twice
  (PR B changed `match_completed` in both). The two lists already disagree: `join_request` is "Review Request" on the
  server and "Review" on the client. Deeper fix: persist `cta_label` (migration + insert), return it, and have the client
  read `notification.cta_label ?? getCtaLabel(type)`. Needs a migration and touches every type, so it is its own PR.

---

## [2026-10-29] Mobile needs a sprint of its own (maintainer, during the BUG-074 PR)

The maintainer: mobile "has to be a sprint all by itself as it wasn't maintained properly for a while." Known
debt that sprint inherits, each verified 2026-10-29:

- **URL decoding is broken by the decode-uri-component override.** The BUG-074 PR pins `decode-uri-component` 0.5.1
  (GHSA-qr28-fpjm-wq7f, high), which is ESM-only. `query-string@7.1.3`, which expo-router 57.0.29 uses,
  `require()`s it and calls the result, so `parse()` throws `decodeComponent is not a function` (reproduced in
  Node). The sprint must take expo-router off `query-string@7`, or replace the path, before the app ships again
  (BUG-041).
- **Stale match statuses.** `apps/mobile/app/requests/[id].tsx` checks `accepted`/`in_progress`, which no route writes.
- **Unused cancel call.** `cancelMatch` (`apps/mobile/services/api.ts:128`) has no caller.
- **Expo SDK drift #316** (`expo-notifications`) is open, and `apps/mobile` type-check is red on master (not gated).
- **Tests reach almost nothing.** The suite has 2 tests, and neither reaches `query-string`.
- **Nothing builds or ships the app.** There is no `eas.json` and no build or release workflow in this repo.
---

## [2026-10-29] Back out of an in-progress exchange from the UI (BUG-074 follow-up)

`DELETE /matches/:id` now refuses everything but `matched`, but no client calls it (`cancelMatch` in
`apps/frontend/src/lib/api.ts:655` and `apps/mobile/services/api.ts:128` is unused); the guide tells helpers to use the
conversation. A control would also need `match_cancelled` routed to notification-service (it is in
`UNCONSUMED_EVENTS`, `packages/shared/events/routes.ts:47`, and its template at
`services/notification-service/src/templates/notificationTemplates.ts:90` is unreachable).

---

## [2026-11-03] Correction to "Mobile needs a sprint of its own" (2026-10-29): type-check is green and gated

The 2026-10-29 entry says `apps/mobile` type-check "is red on master (not gated)". On 2026-11-03 it is green
(`npx tsc --noEmit` in `apps/mobile` exits 0), and CI runs it in **Lint & Type Check** (`.github/workflows/ci.yml:75`),
a required check on `master`. Sprint 136 also cleared that entry's Expo drift line (#316: `expo-notifications`
57.0.24) and removed `babel-plugin-module-resolver` (Metro resolves the `@/` aliases from tsconfig paths). The rest of
that debt list stands: BUG-041 / `query-string@7`, stale mobile match statuses, the unused `cancelMatch`, no build
pipeline.

---

## [2026-11-08] framing

Evolve the platform into something that can also be used as a communication channel. This runs against the initial
plan, so it needs an adversarial discussion about why. The idea is to mimic how relationships form: give people the
tools they need as they grow their networks of trust.

---

## [2026-11-12] feature — Community-owned custom request types (Sprint 141 follow-up, ADR-105)

Sprint 141 kept the request-type catalog (`requests.ui_schemas`) global and made it platform-admin only. A community
that needs a type the catalog lacks (dog walking, language exchange) now has to ask a platform admin. A later feature
could let a community own types visible only to itself.

That needs:
- a community column (or a link table) on `ui_schemas`;
- a visibility rule for `GET /schemas` and the request form;
- an answer to whether a community type can be promoted to the global catalog;
- a gate that uses the community's live admin role (ADR-102), never the platform role.

---

## [2026-11-12] architecture — Fold the founding-circle reviewer allowlist into `auth.platform_admins`

The founding-circle review page (`pages/admin/founding-circle.tsx`) is still gated in auth-service by an env allowlist
of reviewer ids and emails plus a DB check (`services/auth-service/src/routes/foundingCircle.ts`). Its frontend still
uses the claim-based `utils/admin-auth.ts`. Sprint 141 left both out of scope.

Moving reviewers onto the platform-admin grant would:
- drop the env allowlist, which drifts between environments and needs a redeploy to change;
- make reviewer access auditable (`granted_by`, `granted_at`);
- let the frontend use `usePlatformAdminGate`.

Open question: is reviewing founding-circle submissions a platform-admin power, or a narrower role of its own?

---

## [2026-12-03] architecture — Knowledge graph + semantic layer for the dev process, public docs and demos (3 sequential sprints)

Model the repo's existing structured facts — `services/registry.json`, ADR headers (`Related:`), `docs/gotchas/*.json`
(`scope`, `see_also`), `auth.skill_vocabulary` (ADR-099), `docs/concepts/`, landing docs data, and the curated demo
manifest — as one typed graph, so drift between code, internal docs, karmyq.org and the demo is checked instead of hand-kept.

- **Taxonomy:** controlled vocabularies. One event-naming rule (today mixed: `community.config.created` vs
  `community_created`), a fixed ADR `Status:` list, fixed bug severity and area labels.
- **Ontology:** a small `docs/ontology.yaml` (plain YAML, no OWL/RDF) defining node and edge types:
  `Service publishes|subscribes Event`, `Service owns Schema`, `ADR governs Service|Concept`, `ADR supersedes ADR`,
  `Bug fixed-by PR`, `Gotcha scoped-to Path`, `Concept realized-by Endpoint`, `PublicPage describes Concept|ADR`,
  `DemoStory demonstrates Concept|ADR`.
- **Knowledge graph:** `graph.json` generated by a script; invariants checked in `pre-commit-check` / CI.
- **Semantic layer:** a query interface (`npm run kg -- impact <path>`) for humans and agents, later possibly served
  to agents as an MCP server.

Problems already visible when the registry is read as a graph (found 2026-12-03, unfixed):
- `karma_awarded` is subscribed by notification-service (`services/notification-service/src/events/subscriber.ts`)
  but no service publishes it, and the registry lists no publisher. Either the subscription is dead or a publish is missing.
- The registry says 20 of 39 published events have no subscriber, including `match_accepted`, but notification-service
  has templates for `match_accepted` (`notificationTemplates.ts`). The registry has drifted from the code.
- `simulation-service` lists `"all"` as a service dependency, which is not a real service.

**Run as three sprints in order; each starts only after the previous one has merged and deployed.**

### Sprint A — Taxonomy, ontology, graph build and drift checks (warn-only)
- `docs/ontology.yaml`, plus the vocabulary decisions above (event naming rule, ADR status list, bug labels).
- `scripts/kg-build.js` reads the registry, ADR headers, gotcha JSON, BUGS.md, migrations (schema ownership), a code
  scan for publish/subscribe calls, the landing docs data (`apps/landing/src/data/docs/` sources) and the curated demo
  manifest (`services/simulation-service/src/fixtures/curatedDemo/manifest.ts`, already keyed with `SemanticKey`).
  Reuse the parsers in `generate-service-context.js` and `gotcha-registry.js`.
- Warn-only checks: registry events match the code's publish/subscribe calls; `Related:` ADR links resolve; service
  dependencies name real services.
- Fix the three problems listed above.

### Sprint B — Semantic layer plus public-doc links
- `kg impact <path|node>` returns the governing ADRs, gotchas, events, consumers, schemas, open bugs, public pages and
  demo stories for a file or node.
- Wire it into `service-context-hook.js`, `process-reviewer` and the session bootstrap, so agents query instead of
  reading the full handoff, BUGS.md and ADRs (ADR-104 agent process economy).
- Add `describes:` headers to `docs/concepts/*` and the hand-written landing pages (`how-it-works`, `principles`,
  `research`), with a last-checked date and a review deadline like the gotcha registry's.
- Warn-only "public page may be stale" check in `feedback:check` when a node it describes changes.
- Derive ADR grouping from each ADR's own tags, replacing the hand-kept `ADR_GROUPS` list in `scripts/generate-docs.ts`.
- Report which ADR numbers are taken; allocation stays with the maintainer.

*(Changed 2026-12-11 by Sprint 151 (ADR-109): `kg impact` names only evidence-backed nodes, so it does not return
"governing ADRs", "open bugs" as such, or demo stories: no `governs` or `demonstrates` producer exists. The per-edit
hook is unchanged (D5); bootstrap and `process-reviewer` run the query. `describes:` is a JSON sidecar beside each
concept page, not a header, and the landing pages are deferred (D9). ADR grouping uses `**Nav group**:` and
`**Nav order**:` lines, not tags, because ADR-024 already has a `**Tags**:` line.)*

### Sprint C — Demos, generated docs and shared metric definitions
- Link demo stories and expectations to the concepts and ADRs they show. A PR touching that code prompts a demo
  verifier run before deploy.
- Coverage report: features with no demo story; demo stories whose concept page is gone or superseded.
- Generate the `CONTEXT.md` event and API sections and the landing docs sections from the graph. Release notes /
  "what's new" list the graph nodes that changed between versions.
- Shared metric definitions (karma, trust scores, member count) used by services, simulation and observability,
  extending the single-owner rule from ADR-106.
- Promote the Sprint A/B checks from warn-only to blocking once they produce no false alarms.

Limit: the graph flags a page or demo story that may be stale; a person still judges whether the wording is correct.

> 2026-12-11 (Sprint 152): demo and ADR links to code moved into Sprint 152 PR B (ADR-110). Generated `CONTEXT.md` and
> landing sections, release-note diffs, shared metric definitions, the demo-verifier prompt and promoting checks to
> blocking stay here; see the 2026-12-11 Sprint 152 entry.
>
> 2026-12-11 (Sprint 152 PR B): delivered for review: ADR link files for 97 ADRs, demo links for all 14 curated
> expectations, `kg demos` (stories with no link, concept pages no story shows), symbol checks, status leads and
> advisory link-file warnings in `feedback:check`. Still here: the demo-verifier prompt on a PR that touches
> demonstrated code, and "features with no demo story" beyond concept pages.

---

## [2026-12-03] ux — Network graphs as "analog metrics": redesign for polish and meaning

Maintainer is unsatisfied with the current graph surfaces (`apps/frontend/src/components/graphs/`:
`EgoOrbitGraph`, `CommunityRingGraph`, `CommunityHubGraph`, `TrustGraphHEB`, `ArrivalGraph`, plus `RelationshipLens`;
d3 v7 + SVG). They don't look polished. The graphs are Karmyq's stand-in for metrics: an analog parallel to numbers.
The shape is read the way you read a gauge, not a digital readout.

Constraints any redesign keeps (ADR-081, ADR-083, `docs/concepts/reading-the-trust-graph.md`): draw only what the
data says; no inferred clusters, bundles, centrality or "health" scores; person nodes are all the same size;
reputation numbers stay private; layouts are deterministic and stable under focus or expansion.

Ideas to explore:
1. **One question per graph, like a metric.** Name the question each surface answers: "Am I woven in?" (ego),
   "Would this community hold if one person left?" (ring), "Is it growing or thinning?" (arrival),
   "How do my communities touch?" (hub). Design every encoding for that question and drop the rest.
   Write each as a spec card: question, data, encoding, what a healthy versus a worrying picture looks like.
2. **Time as the analog trend line.** Small multiples (a month-by-month strip of ring snapshots, like a sparkline)
   or a time-lapse scrubber showing ties forming and fading. Decay is the core story, and it's invisible in a
   single still image.
3. **Recognizable silhouettes.** A community's ring becomes a fingerprint you can compare side by side across
   communities, the way you'd compare two charts, without ranking anyone.
4. **Ring polish without inference.** Curved chords instead of straight lines. A fixed, explainable member order
   (e.g. join date) that reduces crossings. Open question: does ordering by connectivity count as "inference"
   under ADR-083?
5. **Decay as texture, not just opacity.** Weathered or dashed strokes for "fading" and "nearly forgotten", which
   also reads better in dark mode and for color-blind users.
6. **Brand-consistent aesthetic.** Hand-drawn / organic line quality that fits "the village model" instead of a
   generic tech look. Consistent type, spacing, legends and empty states across all five renderers.
7. **Words alongside the picture.** A one-line caption written from the topology ("4 people have no ties yet",
   "2 bonds are fading"), so the graph is readable without decoding it. Open question: where is the line between
   a caption and a forbidden score?
8. **Mobile parity.** Decide which instruments exist on `apps/mobile` and how they degrade on small screens.

Process before code:
- Audit: screenshot every graph surface with the curated demo data (light/dark, desktop/phone), list the
  specific polish failures, and agree on a visual target (mood board or a few mock-ups).
- A fixture gallery page rendering each graph in known states (empty, small, dense, decaying, partial view),
  with Playwright screenshot regression so polish doesn't erode.
- Ties to the knowledge-graph proposal (same date, above): each graph instrument becomes a declared spec (question →
  data → encoding), the product-side counterpart of the shared metric definitions planned for Sprint C.

---

## [2026-12-03] ux — Belonging-graph audit findings + "graphs that grow trust" direction

Follow-up to the "analog metrics" entry above. Local run with the curated demo (36 people, 6 communities), signed in
as Maria Reyes, desktop 1440px + phone 390px. The screenshot gallery lived in session scratch and is not committed.

**Maintainer direction:** no numbers and no competition. Trustability and connectivity may differentiate people, but
nothing is gamified. The graphs should build trust, visualize it, and scaffold its growth.

Bugs / doc contradictions:
- Node labels are `#cbd5e1` on cream (`EgoOrbitGraph.tsx:233`), about 1.4:1 contrast against the 4.5:1 minimum.
  Names are nearly invisible on every surface.
- The "you" focus ring is `#f8fafc` (`graphVisualEncoding.ts:16`), invisible on cream, although
  `reading-the-trust-graph.md` says "emerald and white-ringed".
- Ego depth 2–3: second- and third-hop people pile onto the 12 o'clock axis instead of sitting near the person who
  links them, so links are ambiguous. The subtitle still says "first-degree" at depth 3; the empty outer orbit is drawn.
- Profile card: the wrapped legend overprints "Explore your full network →".
- Community tagline repeats the community name in quotes (Portland Mutual Aid), just above the graph.

Polish:
- Legends are coloured words with no line samples, set far from the graph; the hub legend lists 6 encodings none of
  which are on screen. "Strong" and "warm" are indistinguishable in practice.
- Off-brand controls: browser-blue depth slider; `bg-indigo-600` toggle (`TrustGraphTab.tsx:44`).
- Ring: the ring itself isn't drawn; chord curvature is inconsistent; lines cross labels; the "How memory fades" panel
  pushes the graph below the fold (three competing explanation blocks).
- Graphs float small in oversized boxes, worst on phone (community ring text ~7px with a large empty band below).

Meaning (the larger gap: the graphs are honest but passive; none helps trust grow):
- SE PDX: Maria is a member with no ties. Sophia, whom she knows from Portland, is there, and Elena links Fatima and
  Sophia. The graph says nothing; a scaffolding version would point to the warm route in.
- Portland Mutual Aid: the steward has no bonds; the "This Community" view is dominated by Maria's own amber lines.
- Across Communities: Maria bridges her two communities, but they render as two unconnected circles.
- "You're bonded with 5 of 9 members here" reads as a progress bar toward 9/9, close to the gamification line.
- Profile karma copy "stay engaged" (`profile.tsx:638`) is engagement framing.

Scaffolding ideas: warm routes ("Elena could introduce you to Fatima"); familiar faces ("Sophia is here too");
gentle tend-this prompts for fading bonds (no streaks or overdue alarms); "you connect these two places" on the hub;
community-level resilience wording instead of personal ratios.
Guardrails: no ratios, totals or percentages as goals; no ranking or comparing people; suggestions optional and quiet
(no badges, no graph-driven notifications); only already-disclosed relationships (ADR-083).

Split: a quick-fix PR (contrast, ring visibility, legends with samples, profile overlap, brand controls, stale
subtitle, fit-to-content on phone), then a redesign sprint (ego placement near the linking person, drawn ring and
consistent chords, bridge view, scaffolding layer, replacing "5 of 9"). The redesign needs maintainer decisions on
the open questions in the entry above.

---

## [2026-12-03] ux — Belonging-graph redesign: maintainer decisions

Decisions on the audit entry above:
1. **One redesign sprint, no separate quick-fix PR.** The quick fixes (label contrast, a visible "you" ring, legends
   with line samples, the profile legend overlap, brand-coloured controls, stale depth subtitle, fit-to-content on
   phone) are folded into the redesign sprint alongside the scaffolding layer.
2. **Purpose leads; ADRs follow.** The graphs' job is to build trust, make it visible, and scaffold its growth, with no
   gamification. Where that conflicts with an existing ADR (e.g. ADR-081, ADR-083 on inferred structure or ordering),
   the sprint revisits that ADR: a new ADR supersedes or amends it. The redesign is not blocked by the old decision.
   (ADR numbers remain maintainer-allocated.)
3. **Accessibility is a requirement, not polish.** Contrast, readable labels on phone, keyboard focus, and plain-words
   captions are acceptance criteria for the sprint.

Planning starts in a fresh chat with `/sprint-planning`, pointing at the three 2026-12-03 ux entries.

---

## [2026-12-03] docs — Rewrite ADRs in plain, human language (accessibility for all)

Maintainer: the ADRs read as too verbose and technical. Accessibility for everyone is the idea behind everything
Karmyq does and produces, and that includes its decision records. Non-technical people (community stewards,
contributors, readers of karmyq.org) should be able to understand why Karmyq works the way it does.

What's there now: 106 ADRs, about 113,600 words (average ~1,070; the longest are ADR-059 at ~6,900, ADR-031 at
~3,800, ADR-032 at ~2,700). `scripts/generate-docs.ts` publishes them to karmyq.org as "Concepts", so the
technical tone is public-facing. `docs/adr/template.md` is the standard Context / Decision / Consequences form with
no plain-language section.

Ideas:
- **New template, plain words first:** each ADR opens with a short plain-language part (what we decided, why it
  matters to people, what it means for you) in everyday words, before any technical detail. Technical evidence
  (deploy logs, SQL, CI runs) moves to a clearly marked "For builders" section or an appendix, or out to the PR.
- **Rewrite existing ADRs** with that plain-language opening; superseded or historical ADRs may only need a
  one-paragraph summary. Decide case by case if an ADR is so technical that a plain version adds little (e.g. the
  dependency security gate).
- **The website shows the plain part by default,** with technical detail one click away.
- **Accessibility rule for all produced content:** a readability target (short sentences, defined terms, no
  unexplained acronyms) applied to ADRs, concept pages, landing copy and in-app text. Could be a checklist item in
  the pre-merge list, or a warn-only check.
- Ties to the knowledge-graph proposal (same date): Sprint B already touches every ADR header (tags for grouping, the
  `describes:` links). A plain-language summary field could be added in the same pass, or this could be its own
  sprint before or after. Sequencing is the maintainer's call.

---

## [2026-12-03] open-question — Sequence for the 2026-12-03 initiatives (maintainer-approved order)

Five sprints, run one after another; each starts in a fresh chat with `/sprint-planning` after the previous one has
merged and deployed:

1. **Plain-language ADRs.** New `docs/adr/template.md` (plain words first, "For builders" after), the accessibility
   writing rule for all published content, website shows the plain part by default. Rewrite first the ADRs the graph
   redesign will revisit (ADR-054, ADR-063, ADR-081, ADR-083) and the most-read public ones.
   *(Changed 2026-12-08 by the Sprint 149 closeout: done. Sprint 149 shipped it as v11.122.0 (#347) and v11.123.0
   (#349), and it converted all 105 records, not only this first group. Sprint 2 is next; plan it in a fresh chat
   with `/sprint-planning`.)*
2. **Knowledge graph Sprint A.** Vocabularies, ontology, graph build, warn-only drift checks, and the three registry
   fixes.
3. **Knowledge graph Sprint B.** The `kg impact` query, `describes:` links on public pages, ADR tags. The same pass over
   every ADR header adds plain-language summaries to the ADRs sprint 1 didn't rewrite.
   *(Changed 2026-12-03 by Sprint 149: Sprint 149 rewrites all 104 ADRs with a plain-words opening, so Sprint B no longer adds plain-language summaries.)*
   *(Changed 2026-12-11 by Sprint 151: built on `feature/sprint-151-knowledge-graph-b` and awaiting independent review,
   PR and deployment. ADR tags became two navigation lines per ADR (ADR-109); `describes:` covers concept pages
   only, and the hand-written landing pages wait for the karmyq.org redesign (D9). See the 2026-12-11 entry below.)*
4. **Knowledge graph Sprint C.** Demo-story links, generated docs, shared metric definitions.
5. **Belonging-graph redesign (last).** Quick fixes and the trust-scaffolding layer together. Going last means it
   inherits: plain-language ADRs to amend or supersede; `kg impact` to see which concept pages, demo stories and
   website pages each graph change touches; and Sprint C's metric definitions as the base for each graph's spec card
   (question, data, encoding).

Accepted cost: the current graph defects (unreadable labels, invisible "you" ring, profile legend overlap) stay live
until sprint 5. Accessibility rules from sprint 1 apply to the redesign from day one.
*(Changed 2026-12-03 by Sprint 149: the muted-text contrast fix is not held until sprint 5; it ships in Sprint 149.)*

---

## [2026-12-03] ux — Critical review and redesign of karmyq.org (and the app's visual system)

Maintainer: there are minor cosmetic issues across the site as well; a thorough, critical review and redesign of
karmyq.org makes sense. Accessibility for all is the governing principle.

Evidence found so far (2026-12-03):
- **The main muted text colour fails accessibility.** `--color-text-muted` `#b48455` on the `#faf8f3` surface is
  3.10:1, and `--color-text-subtle` `#c19a6f` is 2.44:1 (`apps/frontend/src/styles/globals.css:37-38`). WCAG AA needs
  4.5:1 for body text. Muted text is used for subtitles, descriptions and helper copy across the app, so this is
  site-wide, not a graph problem. (Body text `#5c3e30` is fine at 9.05:1.)
- Off-brand one-offs seen in the graph audit (browser-blue slider, indigo toggle) suggest more of the same elsewhere.
- The landing app (`apps/landing/`) has its own `globals.css` (43 `--color` definitions) separate from the frontend's.
  Two token sets can drift.

Scope to decide in planning:
- **Review:** every karmyq.org page plus the main app surfaces, desktop and phone, against a checklist: contrast,
  type scale, spacing rhythm, component consistency, empty and error states, copy readability, keyboard and
  screen-reader use. Output is a findings gallery like the graph audit.
- **Redesign:** one shared design-token set for the landing site and the app (likely in `packages/shared` or a new
  package), accessible colour pairs by construction, then a page-by-page refresh of karmyq.org.

---

## [2026-12-03] architecture — Community skins: let communities make their space look like theirs

Maintainer: make the app skinnable with relative ease, so communities can make their community look the way they want.

What exists:
- Semantic tokens already exist: Tailwind v4 `@theme` in `apps/frontend/src/styles/globals.css` (`--color-primary`,
  `--color-accent`, `--color-surface`, `--color-text`, …). Swapping these CSS variables is the natural skin mechanism.
- **The blocker:** about 782 hard-coded palette classes (`text-gray-500`, `bg-indigo-600`, …) across 103 frontend
  files bypass the tokens, and 23 distinct hex colours sit in TS/TSX (e.g. the graph palette in
  `graphVisualEncoding.ts`). A skin can't reach any of those. Converting them to semantic tokens is the prerequisite.
- A community configuration system already exists (migration `011_community_configuration_system.sql`, community
  config templates in the frontend), which is a likely home for a community's skin choice.

Design ideas and guardrails:
- **Skins set tokens, not CSS.** A community picks or adjusts a small set of tokens (primary, accent, surface, a
  heading font from a vetted list, maybe a banner image). The app derives the rest.
- **Accessibility can't be skinned away.** Every skin is validated: text/background pairs must pass AA, and failing
  choices are refused or auto-adjusted. Graph encodings (fading, "you") keep meaning under any skin.
- **Scope of a skin:** the community's own pages (home, people, graph tab), not the person's whole app. A member of
  three communities sees each in its own colours, with Karmyq's frame (nav, account, safety UI) unchanged so
  people always know where they are, and a lookalike skin can't impersonate system UI.
- **Who decides:** a steward action, logged like other config changes; possibly a governance proposal for big changes.
- **Starter skins:** a few ready-made, accessible presets so most communities never touch a colour picker.
- Mobile (`apps/mobile`) needs the same token source to follow.

---

## [2026-12-03] open-question — Where the karmyq.org redesign and community skins fit in the sequence

Proposed (not yet confirmed) update to the five-sprint order above:

1. Plain-language ADRs
2. Knowledge graph Sprint A
3. Knowledge graph Sprint B
4. Knowledge graph Sprint C
5. **Site review + shared design tokens.** Review karmyq.org and the app; fix the muted-text contrast; one token set for
   landing and app; convert hard-coded palette classes to tokens.
6. **karmyq.org redesign** on the new tokens.
7. **Community skins.** Possible only after sprint 5's token conversion; the steward UI and validation.
8. **Belonging-graph redesign (still last).** It uses the tokens, so graphs follow community skins, and it inherits the
   accessibility rules.

Open questions:
- Is the muted-text contrast fix (a few lines in `globals.css`, site-wide accessibility) too important to wait for
  sprint 5?
  *(Changed 2026-12-08 by the Sprint 149 closeout: answered, it did not wait. Sprint 149 PR A changed the app's muted
  and subtle text colours in v11.122.0 (`apps/frontend/src/styles/globals.css:37-38`). Sprint 1 is done; the rest of
  this proposed order is still unconfirmed.)*
- Do sprints 5 and 6 merge into one?

---

## [2026-12-04] docs — Heading anchors do not scroll on the docs site

`#anchor` links do not scroll because the renderer emits no heading ids. Fixing it needs `rehype-slug` (a dependency) plus opening the `<details>` when the hash targets inside it. (Sprint 149 CR-8, Ruling T13-a; no `.md#` links are published today.)

---

## [2026-12-04] docs — Fence-aware ADR split

Make `splitAdr` and the ADR format gate fence-aware together, if a record ever quotes the template inside a code fence. (Sprint 149 CR-3.)

---

## [2026-12-04] deploy — Pass the rollback point through $GITHUB_OUTPUT

Hand the rollback point to the deploy step as `$GITHUB_OUTPUT` / `DEPLOY_ROLLBACK_POINT` instead of a `$HOME` state file, which would also drop the 60-minute heuristic. Needs its own review. (Sprint 149 /simplify altitude 1.)

---

## [2026-12-04] ux — Semantic landing tokens

A semantic muted token and shared badge classes across the landing pages. (Sprint 149 /simplify altitude 2.)

---

## [2026-12-04] docs — Rewrite bare-slug guide links

Rewrite the 11 bare-slug guide links as `.md` links, then delete the bare-slug rule from `rewriteDocLinks`. (Sprint 149 /simplify altitude 4.)

---

## [2026-12-04] docs — Stop duplicating ADR content in the generated JSON

Stop storing `content` beside `meta`/`plain`/`builders` in the ADR JSON. (Sprint 149 /simplify altitude 6.)

---

## [2026-12-04] process — Gate over package.json lifecycle hooks

A gate over the `package.json` lifecycle hooks that `ignore-scripts=true` silently skips, e.g. the root `posttest`. (Sprint 149 /simplify altitude 7.)

---

## [2026-12-04] docs — One description pipeline

Use one description pipeline for ADRs, guides, services and concepts instead of per-kind extraction. (Sprint 149 /simplify altitude 8.)

---

## [2026-12-04] ci — Name-based CI test selection

The CI `build-landing` display step selects tests by regex (`regression/(landing-production-css|sprint-149-adr-plain-display)`), so a renamed file silently stops running. `test -f` both paths, or assert the suite count. (Sprint 149 final review M-3.)

---

## [2026-12-04] ci — Drop the tag strip that CodeQL flags in the ADR display test

`tests/regression/sprint-149-adr-plain-display.test.ts:51` strips tags from the built `<summary>` with `replace(/<[^>]*>/g, '')`. Master's CodeQL raised #681 (`js/incomplete-multi-character-sanitization`, high) on the merge of #347, which blocked the deploy until the maintainer dismissed it ("used in tests": the text is only compared with a constant). Compare the summary's inner HTML with the exact expected text instead, so no dismissal is needed if the line is re-raised. Also judge #680 (`js/shell-command-injection-from-environment`, medium, open) at `tests/regression/sprint-149-deploy-rollback-point.test.ts:63`. Not in PR B's scope (its plan limits it to ADR files and records).

---

## [2026-12-04] docs — ADR source errors found by the Sprint 149 PR B rewrite (for Knowledge graph Sprint A)

The rewrite never changes a fact in a record (PR B plan, critical note 21), so these stay as written. Fix each by
amendment, or settle them in Knowledge graph Sprint A's taxonomy pass. Line numbers cited in `docs/adr/README.md` are
as the file stood before Task 9: its `e6b748cd` merged two lines above the index, so each index line is now one
lower-numbered (`ADR-098` was `:157`, now `:156`). Batch B1a (checked against the files, 2026-12-04):

- **ADR-045** names "migration 025" with `NUMERIC(5,4)`/`NUMERIC(6,4)` columns
  (`docs/adr/ADR-045-network-cohesion-score.md`, builders part). `025-community-links.sql` is unrelated; the columns live in
  `infrastructure/postgres/migrations/20260311-network-cohesion-metrics.sql:9-12` as `NUMERIC(4,3)`/`NUMERIC(4,2)`.
  The SQL block was kept, not replaced by a pointer, because the pointer would contradict it.
- **ADR-037** says "This model has two fundamental problems" and lists three.
- **ADR-016** shows `CREATE TABLE` SQL for `reputation.prestige_categories`, `prestige_nominations` and
  `prestige_awards`; no migration creates them (Phase 2 is planned). Its `**Related**` line names
  `docs/philosophy/prestige-systems.md`, which does not exist. The non-author review qualified this: the absent
  tables fit a planned phase, so they are not necessarily an error. The missing document is a real error.
- **ADR-016 index wording:** `docs/adr/README.md:83` says "Partially Implemented (Phase 1)"; the record's Status is
  "Accepted (Phase 1 implemented — Sprint 14; Phase 2 planned)". The plain words follow the record. The non-author
  review found the two broadly agree; only the wording differs. Settle it in the taxonomy pass.
- **ADR-038**'s example query joins `community.members`; the schema is `communities.members`.

Batch B1b (checked against the files, 2026-12-04):

- **ADR-084**'s Sprint 129 amendment speaks of "the opaque `503 DEMO_UNAVAILABLE` this ADR specifies". At
  `f32086f3` the record names the 503 only inside that amendment (lines 132, 141, 148); its decision text never
  specifies it. Either add the 503 contract to the decision by amendment or point the amendment at the record that
  does specify it.

Batch B2 (checked against the files, 2026-12-04):

- **ADR-103's Status is stale.** It reads "Proposed (Sprint 140 PR A; becomes Implemented when deployed)", and
  `docs/adr/README.md:47` agrees, but `docs/BUGS.md:2733,2753` say the Sprint 140 PR A fixes shipped in #334
  (`24bed69b`, v11.113.0). The plain words describe the record as proposed. If the deploy is confirmed, mark it
  Implemented by amendment.
- **ADR-003 and ADR-010 name the JWT claim `communityMemberships`** (`ADR-003:55,177`; `ADR-010:35,43,75`). The
  claim is `communities` (`CLAUDE.md` *Authentication*; ADR-102 quotes `communities: [{ id, name, role }]` at
  `ADR-102:29`). The builders text keeps the record's samples. The non-author review confirmed it against the token
  payload (`services/auth-service/src/routes/auth.ts:67-71`) and puts it first, once a source correction is
  authorized.
- **ADR-099 says twice that it "remains Accepted until PR C deploys"** (`ADR-099:153,242`), but its Status is
  Implemented (PR C v11.81.0). The sentences are stale PR A text.
- **Index wording** in `docs/adr/README.md` (the plain words follow each record): `:52` titles ADR-003 "Multi-Tenant
  RLS Database Design" against the file's "Multi-Tenant Row-Level Security (RLS) Database Design"; `:48` lists ADR-102
  as Implemented with its Sprint 147 amendment without saying the amendment is Accepted (`ADR-102:132`); `:56` lists
  ADR-007 as Accepted against its Status, Implemented (v9.0.0). The non-author review asks for ADR-007's index
  status to be corrected and ADR-102's amendment status clarified; the short ADR-003 title is minor.
- **ADR-032's Status disagrees with its own text and the index** (found answering the B2 non-author review). The
  Status line says Accepted (`ADR-032:3`), but its Conclusion says "Phase 1 and Phase 2 deployed" (`ADR-032:647`) and
  `docs/adr/README.md:92` lists it as Implemented. ADR-007's plain words call it accepted, following the Status line.
  Settle it when ADR-032 is converted, by amendment if the deploy is confirmed. *(Changed 2026-12-05 by Sprint 149
  batch B3a: ADR-032 is now converted and kept as written (ruling R-18). Its plain words follow the Status line and
  attribute the deploy report to the record's own conclusion, now `ADR-032:554`. An amendment, if the deploy is
  confirmed, is still owed.)*

Batch B3a (checked against the files, 2026-12-05):

- **ADR-021's Date line predates the records it cites.** It reads 2025-01-01 (`ADR-021:3`), yet the record cites
  ADR-019 and ADR-020 (both dated 2025-12-29). The date is likely a typo for 2025-12-29 or later. The rewrite ordered
  records by citation and content, never by this date alone (ruling R-20).
- **ADR-106 numbers its decisions 1-5, but "decision 10" is cited six times outside it** (`docs/BUGS.md:2921`,
  community-service `CONTEXT.md:8,855`, `members.ts:202`,
  `services/community-service/tests/regression/sprint-147-direct-add-retired.test.ts:4`, `services/registry.json:192`),
  and in the record's own Consequences bullet and Sprint 147 amendment heading. The numbering ("decision 10", "(D7)")
  is the Sprint 144 spec's. The rewrite kept every occurrence verbatim and never invented an item 10 (ruling R-16).
  Renumber by amendment, or add a note mapping the spec numbers.
- **ADR-106's Sprint 147 amendment is marked Accepted** (`ADR-106:179`) though Sprint 147 shipped (v11.120.0), the
  same pattern as ADR-102's Sprint 147 amendment (Batch B2). `docs/adr/README.md:67` reads it as done ("decision 10
  staff direct-add retired"). The plain words describe the amendment as accepted.
- **Index status mismatches:** `docs/adr/README.md:86` lists ADR-019 as Proposed; its Status is "Implemented (Phase 1
  — invitation tracking and trust path integration)". `:102` lists ADR-042 as Accepted; its Status is Implemented.
  The plain words follow each record.
- **ADR-031 gives two default weight sets.** The community-config block and platform defaults say skill 0.40, trust
  0.30, relevance 0.20, urgency 0.10 (`ADR-031:118-119,132,503-504`); its Phase 2 status and the Cohousing template
  say 0.40/0.25/0.20/0.15 (`:348,359`). The builders part keeps both; ADR-048 later replaced the defaults.
- **ADR-022's Phase 1 SQL does not match the migration that built it.** The record's SQL adds `VARCHAR(50)` columns
  with CHECK constraints, `origin_community_id`, `invited_at` and a `default_request_scope VARCHAR(50)`
  (`ADR-022:451-483`); `infrastructure/postgres/migrations/014_multi_tier_visibility.sql` uses an enum, a separate
  `auth.user_feed_preferences` table, no `origin_community_id`/`invited_at`, and `default_request_scope` defaulting to
  `'community'`, not `'trust_network'` (`014_multi_tier_visibility.sql:7,13,27,44`). The SQL was kept, not replaced by
  a pointer, because the pointer would contradict it.
- **Related-line mislabels (not later changes):** `ADR-096:6` calls ADR-031 "Shared Community Karma" and ADR-032
  "Karma Allocation"; `ADR-030:445-447` lists ADR-031, ADR-032 and ADR-033 as future "User Preference Layer",
  "Trust Computation Using Configs" and "Karma Computation Using Configs". The real titles are Unified Trust-Scored
  Feed, Server-Driven UI (request type schemas) and Offer Fulfillment Workflow; the numbers were reused. The same
  mislabel reaches code: `packages/shared/CONTEXT.md:164` and
  `packages/shared/src/projections/completedMatchStanding.ts:124,192` cite ADR-032 for karma allocation (the pool
  split with largest-remainder rounding is ADR-035's, `ADR-035:53`).
- **ADR-066 links a file that does not exist:** `ADR-066:121` → `ADR-031-feed-scoring.md` (the record is
  `ADR-031-unified-trust-scored-feed.md`). ADR-066 is in batch B3b; the doc-links fixture lists it, and the handoff
  plans the target fix in its trim. *(Changed 2026-12-05 by Sprint 149 batch B3b: fixed in ADR-066's trim,
  `5ef17109`; the link now targets `ADR-031-unified-trust-scored-feed.md` (`ADR-066:143`), and the fixture entry is
  gone, 39 to 38.)*
- **Possible tension, observation only:** ADR-019's privacy list keeps "your voucher's identity" private unless they
  reveal it (`ADR-019:112-113`), while ADR-085 makes the inviter the context of the invite page, gives the invited
  member an invitation bond to the inviter, and labels paths "Joined through…" (`ADR-085:52,57,94`). Neither cites the
  other; the plain words state each record's own claim. Settle which holds in the taxonomy pass.

Batch B3b (checked against the files, 2026-12-05):

- **ADR-033's Status is Proposed, but part of it was built.** Migration
  `infrastructure/postgres/migrations/016-match-fulfillment.sql:2` says "ADR-033 Phase 1" and adds `scheduled_at` and
  `travel_time_minutes`; ADR-101 records `match_reminder` events from cleanup-service (`ADR-101:45`). The plain words
  follow the Status line and say only what ADR-101 records. Mark the built phases by amendment if confirmed.
- **ADR-095's Status is Accepted, but Sprint 125 shipped it.** The Sprint 125 archive is titled "SHIPPED v11.45.0"
  (`.claude/handoff/archive/2026-08-19-sprint-125-provider-standing-SHIPPED-v11.45.0.md:1`), and ADR-041's Sprint 125
  header note states the narrowing as done. The plain words describe ADR-095 as accepted, in conditional wording.
- **ADR-095 says "three routes" where its own table lists five.** Decision 1 reads "The three routes gain
  `authMiddleware`" (`ADR-095:62`); the table lists five public routes, the last two (reputation) found in code
  review (`ADR-095:38-48`). The plain words say the directory would need sign-in and, per the record's review note,
  two reputation routes too; they give no route count.
- **ADR-072's Sprint 93 addendum calls an `exchange` edge "(community)"** (`ADR-072:141`), against ADR-051's
  distinction between exchange and community connections (`ADR-051:49`). The builders part keeps it as written.
- **ADR-073's Status is Accepted, but its text says "this sprint ships the community-framed provider home"**
  (`ADR-073:94-95`). The plain words attribute the sentence ("It says the sprint ships the provider home") and use
  conditional wording.
- **ADR-054 plans to deprecate `social_graph.connections` "in Sprint 71"** (`ADR-054:87`); no record closes that out.
- **ADR-041's plain words omit ADR-095's current-member condition** (a provider must be a current member to appear in
  a community's list). Not a contradiction; add it when ADR-041 is next touched.

Batch B4a (checked against the files, 2026-12-07):

- **ADR-055 contradicts itself on settings in a young community.** `ADR-055:100` gives founders "full governance
  rights until the community's trust graph matures"; `:110` makes config read-only in that same constrained stage.
  ADR-030's plain words state both sides, attributed. Settle which one holds by amendment.
- **ADR-037 and ADR-043 disagree on the trust-weight defaults.** `ADR-037:154,160` say "Default: 0.5" for each
  weight (its example configs at `:156` use 0.6); the later `ADR-043:51` says "Default: 60% depth, 40% breadth".
  ADR-030's plain words name ADR-037 only for dropping the add-up-to-1 rule.
- **ADR-030's Status is Accepted, but its text describes a built UI.** Its own Frontend Implementation section and
  `ADR-031:52` ("Full CRUD + templates + public browsing") describe shipped pages, and its Neutral consequence "No UI
  Yet" contradicts that section (kept verbatim). `docs/adr/README.md:90` agrees with the Status line.
- **ADR-009's Status is Accepted** (and `docs/adr/README.md:68`), while
  `docs/archive/testing/PHASE_2_RESULTS.md:15,164` calls it implemented. The plain words follow the Status line.
- **`docs/adr/README.md:79` lists ADR-029 as Accepted**; the record's Status says Implemented.
- **ADR-088:39-40 says root `package.json` runs the TDD promoter as `posttest`** (so does `tests/claude.md`), but npm
  skips pre- and post-scripts when `ignore-scripts` is set (ADR-061's `.npmrc`). ADR-029's plain words keep the
  record's own "must be run manually" (`ADR-029:248`). Correct ADR-088 by amendment, or wire the promoter where it
  runs.
- **ADR-059:65 keeps the ts-jest 29.4.6 pin with a cause ADR-089 found to be a mis-diagnosis.** ADR-089 unpinned
  ts-jest (`ADR-089:125`) and does not cite ADR-059.
- **ADR-028's Dockerfile samples still say `node:18-alpine`.** `ADR-090:162-165` leaves superseding that template
  "to whoever next touches ADR-028"; a trim may not change it (ruling R-29), so it takes an amendment.
- **ADR-029's `CLAUDE.md` GitHub link is dead** and stays in the known-dead-links fixture (ruling R-30).
- **ADR-013's plain words say ADR-028 "makes"** (present tense) while ADR-028 is Accepted. Not a contradiction of
  ADR-028's own "would"; align the tense when ADR-013 is next touched.
- **`docs/ARCHITECTURE.md:32` says "9 independent backend services"**; ADR-071, ADR-080 and `claude.md` say 10.
- **ADR-087 never states that data a migration inserts misses a fresh install unless it is also in the seed file**
  (its schema-only dump plus the applied-migrations backfill). ADR-099 handles this for its own vocabulary
  (`ADR-099:51-52,110`). Record the consequence in ADR-087 by amendment if wanted.

Batch B4b (checked against the files, 2026-12-07):

- **ADR-002's title says "3-Tier"** (`ADR-002:1`), and its decision says "a 4-tier caching architecture" (`:53`). The
  plain words say the title names three layers and the decision lists four (`:19`). A trim never changes a title;
  fix it by amendment if wanted.
- **ADR-024 carries two statuses.** Its Status line says Implemented, amended in Sprint 117 (`ADR-024:3`); its older
  Status section still says "Proposed - Awaiting completion of:", last updated 2026-01-02 (`:475-485`). The plain
  words state both (`:24`). Retire the old section by amendment.
- **ADR-027 cites ADR-026 (Self-Hosted Docker Registry)** three times (`ADR-027:6,30,216`), but `docs/adr/` has no
  ADR-026 file and `docs/adr/README.md` no ADR-026 entry.
- **ADR-098's Status is Proposed** (`ADR-098:3`; `docs/adr/README.md:157`), but `docs/BUGS.md:1214` records BUG-049,
  the defect it decides, as fixed in Sprint 131 (#257 `96ffa619`) and deployed in v11.64.0, and `ADR-059:531-533`
  describes both rate-limit keys going through `ipKeyGenerator` (ADR-098 §1) as current code. The plain words
  describe the record as proposed. If the deploy is confirmed, mark it Implemented by amendment.
- **The pathspec gotcha points at the wrong section.** `docs/gotchas/git-pathspec-double-star-needs-glob-magic.md:26`
  says the defect is "Recorded in ADR-098 §3"; ADR-098 lists it as item 5 under §4, "Both halves are gated"
  (`ADR-098:194,214`). Fix the gotcha's pointer.
- **Three dead links in ADR-023 and ADR-027 have moved targets.** ADR-023 links `../DEVELOPMENT_PROCESS.md` and
  `../DEVELOPMENT_ROADMAP.md` (`ADR-023:410-411`), and ADR-027 links `../operations/SELF_HOSTED_REGISTRY.md`
  (`ADR-027:215`); all three files now live under `docs/archive/`. They stay in the known-dead-links fixture (their
  targets are not ADRs, ruling R-30's scope). Repoint them, and drop their fixture entries, when the records are
  next touched.
- **ADR-064's first follow-up is done in code, but no record says so.** `ADR-064:108-110` lists the cancel route as
  still reading `body.user_id`; `services/request-service/src/routes/matches.ts:693-694` now reads
  `req.user!.userId` and cites ADR-064, and `services/request-service/CONTEXT.md:3065` marks it resolved
  (2026-10-29). The plain words say the record does not say whether either follow-up was done (`ADR-064:17`).
  Record it by amendment.
- **"Deployment pending" for Sprint 128 looks stale in three places:** `ADR-059:178` (the Sprint 128 amendment, kept
  verbatim), `docs/adr/README.md:119` and `docs/BUGS.md:710` (BUG-038). Sprint 128 PR B (#221, `095fc856`,
  2026-09-09) is on `origin/master`, and every master merge deploys; the deploy itself is UNVERIFIED. Update all
  three once it is confirmed.
- **ADR-060 and ADR-061 assume Karmyq deploys by direct push to master.** `ADR-060:188` defers a pull-request
  severity gate because "Karmyq currently deploys via direct push to master" and says its poll-gate "fits the
  current direct-push flow"; `ADR-061:60` says the Socket app "pairs naturally with the direct-push flow".
  `CLAUDE.md:279` now forbids direct pushes to master, and no record documents the move to pull requests or which
  checks a merge requires. ADR-060 recorded the pull-request gate as "the preferred future option"; record the
  change by amendment.
- **ADR-099 widens ADR-024's reset without naming it.** `ADR-024:507` says only "migration/schema/UI-catalog rows
  and `federation.local_instance` are preserved"; `ADR-099:53,142-143` keeps the skill vocabulary through curated
  resets and does not cite ADR-024. ADR-024's plain words name ADR-099 for it (`:26`).
- **More evidence for the B2 entry on ADR-103's stale Status** (above): ADR-055's Sprint 142 amendment, deployed
  2026-11-15 (`ADR-055:8`), says "Simulated nomination/ratification remains disabled" (`:51`), the containment
  ADR-103 decides (`ADR-103:85-88`).

---

## [2026-12-08] docs — One upstream fix each for the repeated ADR status items above (Sprint 149 PR B, Task 10 `/simplify`)

The entry above logs the same kinds of defect record by record. The `/simplify` altitude pass on the PR B diff named
one fix for each kind:

- **Reconcile the stale Status lines in one amendment PR.** ADR-009, 030, 032, 033, 073, 095, 098 and 103, the Sprint
  147 amendments of ADR-102 and ADR-106, ADR-024's older Status section and ADR-059's "deployment pending" each wait
  on a deploy check (all logged above). Writing rule 11 makes every plain section that names one of them with its
  status use conditional wording, so the same PR rewords those records' own plain words and every plain section that
  cites them as Accepted or Proposed.
- **Check the index against the records.** `docs/adr/README.md` restates each status by hand, and 6 of 105 index lines
  disagree with their record's `**Status**` line today: ADR-007, 016, 019, 029, 032 and 042 (index lines 55, 82,
  85, 78, 91 and 101 at `efe1e765`). `tests/regression/doc-context-drift-gate.test.ts:79-86` already checks that
  every record is linked in the index; one more case comparing each index line's status word with the record's
  would catch all six and any new one. Candidate home: Knowledge graph Sprint A's drift checks.
- **Explain each status once, on the page.** Plain sections gloss Accepted and Proposed by hand (writing rule 40);
  Task 10 converged 16 of them on "Accepted: decided, not marked as in place" (ADR-098 and ADR-103: "Proposed: not
  yet decided"), but other wordings remain. The concept page
  already renders the status chip (`apps/landing/src/app/docs/concepts/[slug]/page.tsx:82-83`, classes from
  `apps/landing/src/components/docs/adrStatus.ts`); a one-line meaning beside it would give every page the same words.
- **Define the common terms once.** About 40 plain sections say "service" (one of our server programs); Task 10
  glossed it where the meaning rests on the word (ADR-004, 028, 101; ADR-027 already did) and said "server program"
  or "program" for passing uses in ADR-015, 023, 049 and 064, but about 15 records still use it in passing without a
  gloss (for example ADR-006, 010, 013, 050, 093, 099, 106). Karma, trust score, path and bond are glossed by hand on
  every page too. A short glossary page, linked from the template's plain section or rendered as hover text, would
  let writing rule 40 point at one definition instead of repeating it.
- **One ADR file rule.** `listAdrFiles` (`scripts/generate-docs.ts:215-218`) selects the records the site publishes.
  The format gate now compares against it through `buildDocRoutes()`, but the same rule is copied by hand at
  `apps/landing/tests/regression/sprint-149-doc-links.test.ts:237,272` and `sprint-149-adr-split.test.ts:163`, and
  `tests/regression/doc-context-drift-gate.test.ts:81,89` uses a different one (`/^ADR-\d+.*\.md$/`). Export it and
  import it.

---

## [2026-12-05] architecture — Post-quantum TLS (near-term, small)

Keep the server-readable model for normal chat (TLS in transit + encryption at rest), so moderation, search and notification previews keep working. The PQ path for that model is short: enable hybrid X25519+ML-KEM-768 key exchange wherever TLS terminates (needs OpenSSL >= 3.5 or a CDN/proxy that offers it), and use AES-256 for data at rest (symmetric crypto is already effectively quantum-resistant). No E2EE needed for this. UNVERIFIED: what currently terminates TLS in deploy, and whether Karmyq encrypts at rest today; audit both first.

---

## [2026-12-05] architecture — Emergency offline mesh over BLE + LoRa (future sprint)

An opt-in "Emergency mode" that keeps communities talking when the internet and cell networks are down. Store-and-forward mesh (the Briar/Meshtastic model): phones find each other over BLE, swap message IDs, exchange the missing messages, relay them with TTL/hop limit/dedup ID, and sync to the server once connectivity returns.

- **Scope v1:** offline copy of the community member list + public keys; three message types: "I need help", "I can help", "I'm safe" (with location if shared).
- **LoRa bridge:** pair the app over BLE with community-owned Meshtastic radios (`@meshtastic/js` BLE API). Handhelds: Heltec V3/T114 ($20-35), LilyGO T-Beam/T-Echo, SenseCAP T1000-E (~$40). Backbone: solar rooftop repeaters on RAK WisBlock ($100-200). Licence-free ISM bands (915 MHz US / 868 MHz EU). ~200-byte payloads, ~1 kbps, EU duty-cycle caps. Compare MeshCore as an alternative firmware.
- **Why E2EE here (and only here):** relays are other people's phones and radios, so hop-by-hop encryption would let every relay read messages. Mesh messages get encrypted with a community group key (members can read, outside relays can't) and signed by the sender. Synced to the server afterwards, so community moderation applies after the fact; the moderation gap is only the offline window.
- **Constraints:** ML-KEM-768 public keys are ~1.2 KB vs a ~512-byte BLE packet, so exchange keys while online or by QR code and send only session-encrypted data over BLE/LoRa. Expo needs native modules and a dev build (no Expo Go). iOS limits: BLE background advertising is restricted, no hotspot creation, no phone-to-phone NFC. Rotate BLE temporary IDs for privacy; relay only messages signed by keys from your own communities, plus rate limits. Use a vetted protocol (Bridgefy's 2020 crypto flaws are the warning). If full E2EE is ever wanted: libsignal (PQ built in; strong copyleft licence) vs MLS/RFC 9420 via OpenMLS or mls-rs (permissive licences). Needs an ADR (number maintainer-allocated).

---

## [2026-12-06] ux — Emergency mesh as an opt-in, taught in stages

Follow-up to the 2026-12-05 emergency mesh idea. Not every community needs it, so it is off by default and community admins turn it on per community.

- **Stages, each optional:** (0) off; (1) phone-only BLE mesh, no hardware; (2) a few members carry LoRa handhelds; (3) solar rooftop repeaters as a community backbone.
- **When to suggest it:** gently, from context only: disaster-prone regions (wildfire, hurricane, flood, earthquake) or rural areas with poor coverage. The geocoding-service may help here. Never force it.
- **How to teach it:** a plain-language page in the landing docs; a readiness checklist for admins; practice drills (a monthly "I'm safe" check-in in test mode), because emergency features nobody has practised fail when needed.
- **Use Karmyq to build it:** setting up a repeater or lending a radio becomes an ordinary request or offer, which is the mutual-aid model itself. Possible partners: CERT teams, local ham radio clubs, Meshtastic groups, local emergency management.
- **Licensing:** Meshtastic firmware and apps are open source (GNU copyleft licence); MeshCore uses a permissive licence. The LoRa radio itself is closed technology owned by Semtech. Note this in the docs.

---

## [2026-12-06] framing — "Can we do this as a community instead of buying a service?"

A standing design question for every feature and dependency: no trust escrows. Don't rely on a third party whose job is to be trusted on the community's behalf, when the community can hold the trust itself. The emergency mesh is the model case: community-owned radios and community-held keys instead of a carrier or a paid service.

Already consistent: Karmyq's copyleft open-source licence (ADR-092), federation schema reserved (ADR-093), public Nominatim with self-hosting noted as a future option (geocoding-service CONTEXT), self-hosted Docker registry. Where it is honestly not possible today: mobile push has to go through Apple/Google (APNs/FCM, via Expo), app-store distribution, and TLS certificate authorities. Name these as known exceptions rather than hide them.

Make it durable: a manifesto line plus an ADR (number maintainer-allocated), and a fixed question in the sprint-planning skill's design step ("which part of this depends on a bought or trusted third party, and could the community own it?").

Correction to the 2026-12-05 entry: libsignal's copyleft licence is not a blocker, because it is the same licence Karmyq itself uses (ADR-092). The libsignal vs MLS choice comes down to fit (1:1 vs group), not licensing.

---

## [2026-12-07] framing — Community-over-service: proposals to validate at sprint planning

Future idea, not decided. Validate during sprint planning before changing any other document. Builds on the 2026-12-06 framing entry. The drafts below were briefly written as files, then reverted so that IDEAS.md is the only home.

- **ADR (number maintainer-allocated):** "Ask 'Can the community own this?' before buying a service." Proposed decisions:
  1. Every design spec answers: which part depends on a bought or trusted third party, and could the community own it?
  2. Order of preference: the community owns and runs it; then an open, self-hostable option with a hosted default; then a third-party service behind a swappable interface.
  3. Choosing a third-party service needs a written reason in the spec.
  4. Members or communities hold cryptographic keys, never a service on their behalf.
  5. A public list of known exceptions with reasons: APNs/FCM push, app stores, TLS certificate authorities.
- **Manifesto (`/principles`, `principlesContent` in `apps/landing/src/lib/landingContent.ts`), two options:**
  - A (keeps six principles): add to "Community sovereignty": "And before Karmyq rents a service, it asks whether the community could own it instead — so no middleman ever holds your trust for you."
  - B (a seventh principle; intro changes to "seven"): "No trust middlemen. Before we buy a service, we ask: can the community do this itself? Your keys, your messages and your connections should not depend on a company staying kind, solvent or online. Where there is no way around one today — app stores, phone notifications — we name it openly."
- **Sprint-planning skill:** add the question to Step 2's scoping questions, plus a mandatory "Third-Party Dependencies" section in the design spec template ("None" is a valid answer).

---

## [2026-12-08] architecture — Knowledge graph arc and extended initiative sequence confirmed

The maintainer confirmed **Knowledge graph A → B → C**, then the extension proposed in the 2026-12-03 sequence entry:
**site review + shared design tokens → karmyq.org redesign → community skins → belonging-graph redesign**. This
confirmation supersedes that entry's "not yet confirmed" label. The possible combination of site review and redesign
remains undecided; plan them separately.

Sprint 150 is Knowledge graph A. Codex plans and performs adversarial review; Kimi executes, stopping with a clean,
tested branch **before PR creation** for Codex review. The maintainer authorized the next available architectural ADR
number; ADR-108 is available in the current record inventory (ADR-107 is the highest), and open PR #348 changes only
this file, checked 2026-12-08. Design approval is separate from this sequence/number confirmation. No demo-data
operations, dependency work, live RLS or role changes are authorized.

---

## [2026-12-09] architecture — Knowledge graph A input dispositions on the review branch

The approved Sprint 150 [design spec](superpowers/specs/2026-12-08-sprint-150-knowledge-graph-a-design.md)
contains the authoritative disposition table. This entry records what its execution branch does with the
2026-12-04 and 2026-12-08 inputs above. It does not rewrite those historical findings or authorize unrelated
ADR amendments. Independent Codex review, PR creation and deployment remain pending.

- **Header/index discrepancies and duplicated ADR selectors:** one shared selector now serves the generator,
  graph and tests. ADR-007, 016, 019, 029 and 042 index entries mirror their canonical headers, with phase
  qualifiers preserved. ADR-032 remains unchanged and produces a visible advisory mismatch. Disk-only and
  index-only ADRs produce separate warnings.
- **Missing Related documents, ADR-026, labels and moved targets:** explicit Related references are checked
  against indexed ADR identities and local fragments. ADR-026 remains a real unresolved warning. The existing
  whole-document link gate still owns ordinary Markdown links; unrelated history is not silently corrected.
- **Deployment claims, stale Accepted/Proposed statuses and deployment-pending prose:** raw status and phase
  text remain evidence, not proof of deployment. No status is promoted from Git ancestry, generated output or
  prose. Evidence-backed amendments remain separately scoped maintainer work.
- **Numerical, schema and JWT samples, governance/privacy/default contradictions, ADR-106 numbering, stale
  templates and source pointers:** deferred. Static extraction does not settle factual or policy disputes.
  No live database, RLS, role or demo operation is part of this work.
- **Common public status meanings, glossary/hover definitions, ADR tags and semantic public links:** deferred
  to Knowledge graph B. A only publishes the evidence model and page-to-own-source links.
- **ADR-066 link:** the earlier Sprint 149 fix remains intact. Sprint A does not claim a second fix.
- **Three registry defects:** the unpublished `karma_awarded` consumer route/handler is retired without
  removing independent template/type support; `match_accepted` remains intentionally unconsumed; simulation
  names its six observed service dependencies and PostgreSQL instead of a service wildcard.
- **Graph scope delivered for review:** deterministic local `build` and non-writing `check`, evidence-backed
  relationships, coverage reporting, escaped CI annotations and advisory drift in final pre-commit/CI.
  Operational failures remain blocking. Impact queries and inferred semantic links are explicitly not in A.

---

## [2026-12-09] process — Audit the agent framework: move steps to tools

Optimize the framework. Audit the skills, agents and checklists and find steps that are deterministic and could run as tools (scripts, hooks, CI checks) instead of agents spending tokens on them. Keep agents for judgment; give mechanical work to code.

Candidates to check during the audit (UNVERIFIED, not yet read against the files):
- `pre-commit-check` skill steps that are only "run X and read the output".
- `migration-validator` agent: cross-schema FKs and missing `IF NOT EXISTS` guards look like lint rules.
- Handoff reconciliation against `gh pr list` / `git log`: a script could produce the facts and the agent writes only the prose.
- Sprint-planning Step 1 orientation (sprint number, recent IDEAS, handoff state): a script could print a summary.
- PR template completeness (already partly gated by the `pr-contract` check).
- Docs feedback loop: detect which `CONTEXT.md` / `registry.json` / landing docs a diff should have touched.

Measure first: which skills and agents cost the most tokens per sprint, then convert the most expensive mechanical steps first.

---

## [2026-12-11] architecture — Knowledge graph B on the review branch

Sprint 151 ([design](superpowers/specs/2026-12-10-sprint-151-knowledge-graph-b-design.md),
[ADR-109](adr/ADR-109-knowledge-graph-impact-and-page-freshness.md)) is built on
`feature/sprint-151-knowledge-graph-b`. Independent Codex review, PR merge and deployment remain pending.

- **Sprint A follow-ups closed by this branch:** H1 operational errors print code, path, line and an allow-listed
  type, never message text; H2 the CLI suites run in process with a named subprocess set; H3 doc routes come from
  tracked files; H4 CI annotations are grouped and capped, with the full list in the log; H5 the graph loads without
  TypeScript helpers; H6 a parenthesized `publishEvent` callee on a recognized receiver resolves.
- **Delivered for review:** `kg impact` (evidence-only routes, per-target coverage, global gaps), `kg adrs`,
  `describes:` sidecars on 13 concept pages with six-month review dates, advisory stale-page and overdue-review
  warnings in `feedback:check`, ADR navigation from each record's own lines, and the bootstrap and
  `process-reviewer` wiring.
- **Deferred:** sidecars for the hand-written landing pages (D9, with the karmyq.org redesign); `governs`,
  `realized-by` and `demonstrates` producers, which need an explicit per-ADR or per-story declaration (a Sprint C
  candidate for the maintainer); serving the graph over MCP; the ADR-032 amendment; resolving the dynamic event
  publications in cleanup-service and request-service; and the agent-framework audit above.

---

## [2026-12-11] architecture — Sprint 152 scope and the ADR audit's open items

Sprint 152 ([design](superpowers/specs/2026-12-11-sprint-152-knowledge-graph-c-design.md)) re-scopes knowledge graph C
around the 2026-12-11 ADR accuracy audit
([audit](superpowers/research/2026-12-11-adr-accuracy-audit.md)). Maintainer decisions D1 to D4, 2026-12-11.

- **Done in PR A (documentation only):** 35 ADR Status lines and README rows reconciled with the code, each with an
  `**Amended**` line and commit evidence; ADR-003, `claude.md`, `infrastructure/claude.md`, `docs/ARCHITECTURE.md` and
  `tests/README.md` no longer say the database isolates communities; BUG-116 (ADR-003), BUG-117 (ADR-019), BUG-118
  (ADR-011 and ADR-044) and BUG-119 (ADR-058) logged as open, not scheduled, and each of those ADRs' plain words names
  its bug. PR B adds ADR link files and checks (ADR-110).
- **Your call, not started:** ADR-033 (offer fulfillment workflow): finish it or retire the record.
- **Substantive amendments (audit "PR 2"), where the code looks right and the record wrong:** ADR-001, 002, 005, 007,
  014, 017, 018, 034, 048, 057, 064, 065, 068, 081, 085. The ADRs marked "Parts of this record no longer match the
  code" (002, 009, 010, 011, 013, 022, 030, 031, 032, 073, 075) point here.
- **Other audit section 2 rows, each "amend the record" or "fix the code":** ADR-009 (expiry timings; match and session
  limits never built), ADR-033, ADR-035 (karma pool does not sum to the pool), ADR-038, ADR-039, ADR-045 (cohesion's
  "active members" and density above 1), ADR-054, ADR-055 (founder group, role rotation and the trust bar never built),
  ADR-056 (30 days is a time constant, not a half-life).
- **Security sprint for ADR-003 (D2):** make row-level security a real guard (a role subject to RLS,
  `FORCE ROW LEVEL SECURITY`, context set inside the transaction), or amend the record to application filtering.
  The gotcha `docs/gotchas/database-roles-bypass-rls-so-rls-is-not-an-isolation-proof.md` still quotes the old
  `claude.md` wording; update it with that sprint.
- **Isolation tests that can fail (with the ADR-003 security sprint):** `tests/integration/tenant-isolation.test.ts`
  accepts HTTP 200 for cross-community reads and a wrong `X-Community-ID`, and `tests/integration/rls-policies.test.ts`
  reads `relrowsecurity` without asserting it and accepts zero or more rows. Make them assert the denial, and test RLS
  under a role it applies to. `tests/README.md` describes what they check today (Sprint 152 PR A).
- **Dead code the audit found, a deletion candidate:** `requestParser.ts`, `ExtractedDataChips.tsx`, `LeftSidebar.tsx`,
  `RightSidebar.tsx`, `MilestonePost.tsx` and the five per-type request forms.
- **Shared metric definitions** wait for the decay decisions (ADR-011/044, 056, 058, 035).
- **Seeding findings from PR B (2026-12-11):** `kg check` names one real finding, `ADR_SYMBOL_UNREFERENCED` for
  ADR-001's `parseRequestDescription` (the `requestParser.ts` dead code above). It also prints three status leads to
  check: ADR-006, ADR-016 and ADR-017 are Accepted, and commit subjects named each 281 to 343 days ago. Decide whether
  each shipped (mark it Implemented) or not (say what is left). Sprint 153 settled all three: each is now "Implemented (partial: …)" with
  evidence and what is left in its status re-check section. `kg demos` lists 23 concept pages that no curated story
  shows; a demo-coverage sprint could add stories for the ones that matter. Ten ADRs have no link file, each with its
  reason in the PR B handoff (ADR-005, 008, 014, 020, 023, 027, 086, 088, 091, 092).


## [2026-12-12] ux

- **A connection path on the dibs suggestion (Sprint 153, P4):** the dibs card used to show how the requester and the
  suggested neighbour are connected. Sprint 153 removed it, because a path is shown only in the contexts ADR-111 names
  (a match or offer party, a request the viewer may read, a provider), and a suggestion is none of them. If the idea
  comes back, it needs its own context rule in ADR-111 first, then a path through the request-service context routes.

## [2026-12-12] architecture — Sprint 153 member privacy and its follow-ups

Sprint 153 ([design](superpowers/specs/2026-12-12-sprint-153-member-privacy-design.md),
[ADR-111](adr/ADR-111-member-data-disclosure.md)) keeps people-level community data for live members, shows the
inviter only to the member, live admins and the invitation's parties, shows paths only in context, and puts every
people-data response behind shared per-audience allowlists that the disclosure gate checks. Open follow-ups:

- **Stored notifications:** a notification delivered earlier still carries whatever names it was written with. Decide
  whether opening it later should re-check the reader's live role, as reads now do.
- **Dead edge shortcuts:** `infrastructure/nginx/nginx.conf` still proxies `/api/paths`, `/api/trust-card` and
  `/api/network` to social-graph routes that no longer exist. They reach nothing; removing them is a small
  deploy-config cleanup the sprint left out on purpose.
- **Allowlists for reads with no people data:** the gate covers people-data roots only; other reads could adopt the
  same fail-closed projection later.
- **Allowlists for the remaining reads that name people (PR review round 1 scope line):** request browse and detail
  (`GET /requests`, `GET /requests/:id`), the party reads (matches, offers, provider pages, a provider's pending dibs),
  and governance, activities, splits, stats and export already apply their own audience rules. Moving each onto a
  shared allowlist, inventoried and bound to its handler by the disclosure gate, makes them fail closed too. The
  gate's exemption list (`tests/fixtures/reputation-disclosure-inventory.json`) names the ones in the bound files.
- **One conversation per match:** creating a match's conversation checks for an existing one first, but two first
  requests at the same moment can still each create one, because nothing in the schema makes a match's conversation
  unique. A unique key needs a migration, out of scope for Sprint 153. Both parties are added to whichever
  conversation is used, so neither is shut out.
- **Communities that choose to be fully private:** an option a community could pick, beyond the members-only people
  data every community now has. Not designed.

---

## [2026-12-14] skill-idea — Portable process CI follow-ups

Extend the Dec. 9 framework audit later: one repo-native command and one behavior contract per deterministic check, runnable in local shells and CI without an agent integration. Prefer the existing Node CLI where structured parsing or portability matters; use a thin shell wrapper for orchestration when useful. Consider MCP only as an optional adapter with a concrete workflow benefit; compare setup friction, context cost, and reproducibility.

Candidates: emit read-only Git/PR facts for handoff reconciliation and sprint orientation; improve pre-commit reporting so passing test names do not hide the actual failure (**taken by Sprint 156**: focused diagnostics and a saved full log, ADR-104 amendment); check for silently skipped named CI suites (**taken by Sprint 156**: `scripts/check-jest-suite-evidence.js` on two call sites), ineffective lifecycle hooks, and mechanical migration or docs-drift checks after inspecting existing gates. Measure recurring work before adding a skill. Keep bug-label vocabulary, event naming, and ADR-003 tenant isolation separate from Sprint 154.
