# Sprint 153: Member privacy — Design Spec

**Date**: 2026-12-12
**Status**: Scope decisions D1–D5 approved by the maintainer on 2026-12-12 (listed under *Decisions*). The plan,
with proposals P2–P7, approved by the maintainer on 2026-12-12 (D6) after Codex's planning review passed. P1 was
withdrawn in revision 2. Revision 4.
**Version**: provisional v11.127.0. The implementer takes the next minor version from `origin/master` at PR time and
checks it again immediately before any merge (`.claude/handoff/README.md`, *Parallel development rules*).
**Sprint Branch**: `feature/sprint-153-member-privacy`, cut from `origin/master` `a36684b1` (#354, v11.126.0)
**Roles**: Claude plans and implements; Codex reviews (planning review, then adversarial review of the PR). Maintainer
decision, 2026-12-11, kept for this sprint.

---

## Overview

Karmyq promises that who vouched for you stays private ([ADR-019](../../adr/ADR-019-referral-chain-trust.md)), and its
trust model rests on members knowing each other inside a community of at most 150 people. This sprint sets the rules
for who sees member lists, inviters and connection paths, in every service, and enforces them on the server. BUG-117
is the public record of the member-list part.

This sprint draws the line the maintainer chose: a community is a village with a public square and private homes.
Anyone signed in can read a community's purpose, its norms, its size and its activity and decide whether to ask to
join. The people-level details (who the members are, who invited whom, how two people are linked) are for members, and
a connection path is shown when two people have a reason to meet: an offer on a request, a request the viewer can
read, or a provider's public page.

The sprint also makes the next leak of this kind a failing test. People-data responses are projected through a
per-audience field allowlist, so a column added to a query stays hidden until someone allows it, and the existing
ADR-082 disclosure inventory gains these endpoints. Two small items ride along: BUG-113 (a sign-in link on the invite
page) and the status lines of ADR-006, ADR-016 and ADR-017 that `kg check` flags.

### Core principle: people-level data is for neighbours, and the server sends only what the screen needs

The server decides who may see a person-level field and drops every field nobody allowed. The client never receives
data it is expected to hide.

---

## Multi-sprint arc

### Sprint 152 — Knowledge graph C, re-scoped (merged #352 `fa225e56` and #354 `a36684b1`, v11.126.0, deployed)
### Sprint 153 — Member privacy (this sprint)
### Sprint 154 — ADR-003 row-level security (proposed, not yet planned)

Make RLS a real guard: a non-owner app role subject to RLS, `FORCE ROW LEVEL SECURITY`, community context set on the
checked-out client inside a transaction, isolation tests that can fail (BUG-116, BUG-112, `docs/IDEAS.md` 2026-12-11).

### Then

The confirmed design arc resumes: site review + shared design tokens → karmyq.org redesign → community skins →
belonging-graph redesign (`docs/IDEAS.md`, 2026-12-08). A later scoring sprint is proposed for BUG-118, BUG-119,
ADR-045 and ADR-056.

---

## Decisions (maintainer, 2026-12-12, Claude Duet planning thread)

The maintainer answered "all five, add both, yes to push access" (2026-12-12 04:14 UTC) to these options:

- **D1 Sprint shape:** a privacy sprint now (this spec); ADR-003 in its own sprint next.
- **D2 Who sees a member's inviter:** the member themself and the community's live admins.
- **D3 Non-members:** member names and other people-level data become members-only; community details and norms stay
  open so people can decide to join.
- **D4 Public repository:** the spec and plan describe the design and the rule, not a step-by-step way to use the gap.
  BUG-117 is already public on master. Anything new the sweep finds is fixed in the same PR before it is written up.
- **D5 Connection paths:** the maintainer's rule, "If someone requests and they get an offer... they should see the
  path" (2026-12-12 04:08 UTC): the requester sees the full path to each offerer, names included, invitation chains
  included. The path also stays on a request in the viewer's feed and on a provider's page. Outside those contexts no
  person-to-person path is returned.
- **Add-ons:** BUG-113 and the ADR-006, ADR-016 and ADR-017 status lines.
- **D6 Plan approval (2026-12-12 16:07 UTC):** the maintainer approved the plan with P6 and P7, allocated the next free
  ADR number for P2 (ADR-111, the highest on `origin/master` being ADR-110 with no open PR), and said of P7: "the idea
  of trust graphs is to act as trust scaffold".

---

## The rules this sprint establishes

These four rules are the contract. Step 5e sweeps are done against them, and the new record (P2, ADR-111) states them.

- **R1 (D3):** in any service, a response field that names a member of a community, ties a member to a community, or
  ties one member to another inside a community goes only to that community's active members (live status read from
  `communities.members`, never the JWT). The community's own fields (name, description, purpose, norms' text, size,
  category, access type, activity aggregates) stay readable by any signed-in user. The community's creator
  (`creator_name`, `creator_id`) is a member, so those fields follow R1. Two people-level reads are defined
  elsewhere: a request the viewer may read carries its own content (P6), and the invitation preview goes to the
  holder of a valid code, signed in or not (P5).
- **R2 (D2):** who invited a member (`invited_by`, `invited_by_name`, or any field derived from
  `auth.user_invitations` that ties an inviter to an invitee) goes only to that member, the community's live admins,
  and the two parties to the invitation (P5). The one exception is R3: a path shown in context carries
  invitation-chain names, by D5.
- **R3 (D5):** a person-to-person path or trust card goes to viewer V about target T only when V and T have a context:
  - **C1 offer or match:** V and T are the requester and the responder of a `requests.matches` row, or the requester
    and the provider of a `provider.offers` row, in either direction, in any status and for any request scope,
    directed requests included. Being a party to the row is the whole test. This covers the requester's offer list
    (both offer flows), the provider's view of a requester, and the commitments trust card;
  - **C2 readable request:** T, a person other than V, is the requester of an open, unexpired request V may read by request-service's
    canonical read predicate, `requestReadableSql` (`services/request-service/src/db/eligibility.ts:79`), the one the
    request detail route applies. Every audience that predicate admits is covered: members, sister communities, wide
    scopes, a directed request's audience, match responders and a preselected provider. This covers the feed,
    open-asks and request-detail cards;
  - **C3 provider:** T owns a provider profile (`requests.provider_profiles`). This covers the provider page.
  - **Community graphs are not paths:** social-graph's trust-graph reads (`services/social-graph-service/src/routes/trustGraph.ts`)
    are belonging-graph reads (ADR-081) held to R1, not R3: each returns a person or a link only when every person it
    ties together is an active member of the community it is drawn from. They are the graph across the viewer's own
    communities (`GET /trust/graph`, `:197`), a whole community's graph (`GET /trust/graph/:communityId/full`, `:211`),
    a community graph centred on the viewer or on another member (`GET /trust/graph/:communityId` with or without
    `?center=`, `:246`), a neighborhood centred on any member (`GET /trust/neighborhood/:userId`, `:303`), and the
    viewer's own relationship memory (`GET /trust/me/memory`, `:397`, and `GET /trust/relationships/fading`, `:422`).
    The reads centred on another member follow P7, which the maintainer approved (D6).
  - **Server-side callers:** request-service is the only caller of social-graph's internal path routes. Its feed
    ranker gets degrees only, through the internal batch route with the viewer's id, and its targets are limited to
    requesters of requests the viewer may read by `requestReadableSql`. Its existing internal relationship-context
    call (`services/social-graph-service/src/services/relationshipContextService.ts:186-190`) already carries a path
    inside a resolved pair and stays as it is, apart from item 2's community lists.
  The community scope request-service sends with a pair is a community the request was posted to in which the viewer
  is an active member, or the platform scope when there is none; the provider route sends the platform scope. Without
  a context the response equals the no-path response (P3), so a denial cannot be told from a missing path.
- **R4 (fail-safe allowlist):** every endpoint in scope projects each person row through an allowlist for the
  caller's audience (non-member, member, self, moderator, admin). A field not on the list is dropped, never sent.

---

## Scope

One PR, `feature/sprint-153-member-privacy`. D4 governs this section: it names each read the rules change and the
result it must give, not how any read behaves before the fix.

### In scope

1. **Members-only member data in community-service (R1, R2).** The member list
   (`GET /communities/:communityId/members`, `services/community-service/src/routes/members.ts:44`), the community
   detail (`GET /communities/:id`, `src/routes/communities.ts:423`) and the community list (`GET /communities`, `src/routes/communities.ts:153`, in every listing
   mode it serves)
   follow R1 and R2, the creator fields included. A non-member reading the member list gets a members-only denial
   (P3). The community detail and list keep the community fields and member count for a non-member and leave out
   member rows and creator fields. The frontend shows a non-member the count and a prompt to ask to join, and shows
   "stewarded by …" (`apps/frontend/src/components/community/CommunityHero.tsx:110`) and "Invited by"
   (`apps/frontend/src/components/community/tabs/ActiveTab.tsx:194-195`) only where the API sends the field.
2. **Every other people-level read, in every service, held to R1 and R2.** The implementer lists every HTTP route in
   every service that returns people-level community data (a live search over each service's `src/index.ts` mounts
   and `src/routes/`, not a sample) and records each with its verdict in the handoff. A field whose class is unclear
   goes to the maintainer, not guessed. A planning sweep of all services at `a36684b1` places these reads in scope,
   each with the result it must give:
   - community-service: every `GET` a non-member can reach, whatever middleware its mount uses, mounts that accept
     unauthenticated callers included. A norm's proposer name (`ActiveTab.tsx:342`) is one field to classify.
   - social-graph `GET /network` (`services/social-graph-service/src/routes/network.ts:16`): retired, with its mount,
     registry entry and `CONTEXT.md` line. It is marked legacy and no frontend or mobile code calls it.
   - social-graph trust-graph reads (`src/routes/trustGraph.ts:197,211,246,303,397,422`, listed in R3 under
     *Community graphs are not paths*): each returns a person or a link only when every person it ties together is an
     active member of the community it is drawn from; the reads centred on another member follow P7.
   - request-service relationship context (`services/request-service/src/routes/relationshipContext.ts:101,113,125`,
     with social-graph's internal relationship context): each person's community list holds only communities in which
     the viewer is an active member.
   - request-service `GET /requests/feed` (`src/services/feed/basicFeedRanker.ts`): returns a request, with its
     requester and community labels, only to a caller who may read it by `requestReadableSql`; for the
     community-scoped requests the ranker selects, that means an active member of the request's community.
   - request-service `GET /requests/:id/dibs-candidate` (`src/routes/dibs.ts:28`): suggests a candidate only from a
     community in which the requester is an active member, and makes no path call (P4).
   - social-graph invitation preview (`GET /invitations/validate/:code`, `src/index.ts:62`) and invitation list
     (`GET /invitations`, `src/routes/invitations.ts:72`): follow R2 with P5. The preview stays open to a caller who is
     not signed in, as the invite flow needs, and carries only the inviter's name and the community's fields.
3. **Paths in context (R3), resolved where request context already lives.** request-service gains context-keyed path
   and trust-card routes beside its relationship-context routes: one each for a request (C2), a match (C1), a provider
   offer (C1) and a provider (C3). The match and provider-offer routes reuse the party check of
   `resolveMatchPair` and `resolveProviderOfferPair` (`services/request-service/src/db/relationshipContextDb.ts:75,109`:
   the row exists and the viewer is one of its two parties) and not their reachability tier, which a path does not
   need. The request route authorizes on C2's predicate, `requestReadableSql` with the request open and unexpired, not
   on `resolveRequestPair`. The provider route resolves the provider profile's owner. Each route then asks social-graph for the path over an internal route, passing the viewer's and
   target's ids and the community scope, through the existing origin-checked internal client pattern
   (`services/request-service/src/services/socialGraphContextClient.ts:44-57`), and fails closed: an unresolved pair,
   an error or a timeout give the no-path response (P3). request-service already depends on social-graph in
   `services/registry.json`, so this adds no service dependency and no cycle, and request visibility keeps one owner.
   social-graph's path, batch and trust-card routes (`src/routes/paths.ts:62,240`, `src/routes/trustCard.ts:16`) move
   under its `/internal` prefix behind `internalAuth` (`src/middleware/internalAuth.ts:11`), mounted beside the
   internal relationship-context route (`src/index.ts:121`), and keep a default router export. Their public mounts
   (`src/index.ts:134,136`) are removed. nginx is unchanged: its `/api/paths`, `/api/trust-card` and `/api/network`
   (`infrastructure/nginx/nginx.conf:298`) locations then reach no route, and it already refuses `/api/social-graph/internal/` (`infrastructure/nginx/nginx.conf:276`).
   The feed ranker (`services/request-service/src/services/feed/basicFeedRanker.ts:216`) calls the internal batch route
   through the same origin-checked client with the viewer's id, and stops forwarding the user's token.
   Frontend callers move to the context routes: `Feed/RequestCard.tsx` (request), `pages/providers/[id].tsx`
   (provider) and `TrustCard.tsx` in `CommitmentsTab.tsx` (match). `OfferItem.tsx` has no importer at `a36684b1`; a
   live search decides whether it is deleted or moved to its match or provider-offer route. The batch wrapper and
   hook (`apps/frontend/src/lib/api.ts:969-972`, `apps/frontend/src/hooks/useTrustPath.ts:89`) are removed
   if a live search confirms no caller.
   Configuration: `INTERNAL_SECRET` is added for `request-service-test` and `social-graph-service-test` in
   `tests/docker-compose.test.yml`. The dev and prod compose files already set it for both services. No other
   environment variable changes.
4. **Runtime allowlist (R4).** A shared module in `packages/shared` holds the per-audience field allowlists and one
   projection helper. The set of allowlists is every person row type the Task 2 inventory finds in an in-scope read,
   in any service; at least the member row, community-detail and community-list rows, norm rows (creator and
   approver), trust-graph node and link, relationship-memory peer, trust path node, trust card, relationship-context node, request card (P6), dibs candidate, and the
   invitation preview and list rows. A row type Task 2 adds joins the set before any task builds on it. Each in-scope route
   returns only projected rows. This builds on ADR-082's strict schemas
   (`packages/shared/src/schemas/reputationDisclosure.ts`).
5. **Disclosure inventory and gate.** `tests/fixtures/reputation-disclosure-inventory.json` and its gate
   (`tests/regression/reputation-disclosure-gate.test.ts`) gain the people-data endpoints this sprint changes or
   adds, each with an `allowlist` field naming its allowlist. The moved social-graph routes are classed `internal`,
   and `/network` leaves the inventory. The gate's list of sensitive read roots gains the people-data roots this sprint
   covers (member list, community detail and list, trust graph, relationship context, invitations, the context path
   routes, the feed), so a read registered later under one of them fails the gate until it is classified. The gate
   fails when an in-scope endpoint has no allowlist binding.
6. **Records.** The new record (P2, ADR-111) states R1–R4 and amends ADR-019 (admins see the inviter; referral tables never
   built), ADR-082 (identity and relationship fields join the disclosure boundary) and ADR-084 (a path, though not the
   full relationship view, also shows in the C2 and C3 contexts; relationship-context community lists hold only the
   viewer's active communities; no public route takes a target person). BUG-117 is marked fixed; each
   other read item 2 fixes gets a BUG entry written as fixed in the same PR (D4). A gotcha entry (`.md` plus its
   `.json` scope file) names R1–R3 for the paths that depend on them. Guides change where they describe member lists,
   invitations or connection paths.
7. **BUG-113.** On the invite page, "Sign in again" goes to `/login` once membership is confirmed by either the
   acceptance response or the membership read (`apps/frontend/src/pages/invite/[code].tsx:367`), with a regression
   test for the lost-response state. BUG-113 is marked fixed.
8. **ADR-006, ADR-016, ADR-017 status lines.** Each is checked against code at `origin/master`; each becomes
   Implemented with commit evidence or keeps Accepted with one sentence on what is left, in the `**Amended**` form
   Sprint 152 used. `kg check` stops printing a status lead for each one changed.

### Proposals (approved with the plan, D6)

- **P1 (withdrawn in revision 2).** Revision 1 proposed keeping the creator's name open. That conflicts with D3, so the
  creator fields follow R1. A public steward contact would need the maintainer's explicit exception.
- **P2 New record, "Member data disclosure".** R1–R4 are a new boundary decision, not a wording fix, so they get their
  own ADR that amends ADR-019, ADR-082 and ADR-084. The maintainer allocated ADR-111 (D6), titled "Member data disclosure"
  (`docs/adr/ADR-111-member-data-disclosure.md`). If `origin/master` or an open PR has taken ADR-111 by Task 10, the
  maintainer is asked again; no agent picks another number.
- **P3 Denials.** The member list answers a non-member with 403 in the ADR-074 envelope (the community's existence is
  not secret, since its detail is open). The new path routes answer an unresolved pair with the path's no-path
  response ("No connection found", `services/social-graph-service/src/routes/paths.ts:173-184`), and the new
  trust-card routes with the trust card's no-path shape (empty `trustPath`, null `invitationPath`, `degrees` and
  `path_type`, `src/routes/trustCard.ts:54-69`), so a denial cannot be told from a missing path. A malformed id stays a
  400, as in the relationship-context routes.
- **P4 Dibs path call removed.** The dibs suggestion's path call (`services/request-service/src/routes/dibs.ts:84`) is
  removed, and its response carries `trustPath: null`. A dibs path would be a disclosure outside D5's contexts, so it
  goes to `docs/IDEAS.md` for the maintainer.
- **P5 Parties to an invitation.** The invitee sees who invited them, including on the invite preview before joining,
  and the inviter sees whom they invited in their own invitation list. Both are parties to the invitation, so R2 treats
  them like the member themself. Holding a valid, unaccepted invitation code counts as being the invitee for the
  preview. Nobody else sees the link, apart from live admins (D2) and a path in context (D5).
- **P7 Graphs centred on another member.** A community graph or neighborhood centred on another active member of the
  same community (`?center=` and `/trust/neighborhood/:userId`) follows R1, not R3 (R3, *Community graphs are not
  paths*). D5 speaks of person-to-person paths; the belonging graph (ADR-081) shows members of one community to its
  other members, which R1 already allows. The maintainer approved it (D6): trust graphs act as a trust scaffold. Had it been declined, those two
  reads would answer only for the viewer as centre. Either way the other trust-graph reads, the whole-community graph
  (`/full`) included, stay under R1: they are centred on the viewer or on no one.
- **P6 A readable request carries its own content.** A request the viewer may read by `requestReadableSql`, in any
  scope its requester chose (sister communities, trust network or platform), carries its requester's name and the
  names of the communities it was posted to. The requester chose that audience, so this is the request's content,
  not a member list. D3 did not address it; the maintainer approved it with the plan (D6).

---

## Data model, API and frontend

- **Data model:** no schema change and no migration.
- **API:** community-service member list, detail and list per item 1 and other reads per item 2; social-graph
  `/network` retired, `/trust/graph` and invitation reads per item 2, path, batch and trust-card routes moved under
  `/internal`; request-service gains the context-keyed path and trust-card routes (item 3) and changes relationship
  context and dibs per item 2. `services/registry.json` (routes, `apis.provides`, and dependencies checked unchanged)
  and each changed service's `CONTEXT.md` record the changes; `packages/shared/CONTEXT.md` records the new export.
- **Frontend (AC10):** the community page handles a non-member view with no member rows or creator name; path and trust-card
  callers use the context routes; BUG-113 on `pages/invite/[code].tsx`; the batch wrapper and hook go if unused.

## Third-party dependencies

None. No dependency or lockfile change.

## Acceptance contract

Each item names its red case. The tests run against real routes or real SQL where the tier allows.

- **AC1 (R1):** a signed-in non-member gets no member row and no creator field from the member list, the community
  detail or the community list; a member gets them; a non-member still gets the community fields and count. Red case:
  a signed-in non-member reading the member list.
- **AC2 (R2, P5):** `invited_by` and `invited_by_name` appear on the caller's own row and in a live admin's view, and on
  no other row for any other caller, a moderator included; the invite preview and the invitation list show the link
  only to its two parties, a code holder counting as the invitee. Red case: an ordinary member's view of another
  member's row.
- **AC3 (R3):** a path and a trust card are returned for C1 (both offer flows, both directions, directed requests and
  any status included), C2 (each audience `requestReadableSql` admits, a preselected provider included) and C3 pairs and
  for no other pair; a denial equals the no-path response (P3); a failed or slow social-graph call gives the no-path
  response. Red cases: a stranger pair with an invitation chain between them; social-graph returning an error.
- **AC4 (R3):** social-graph's internal path, batch and trust-card routes reject a call without internal auth,
  including one that carries only a user token; the old public paths no longer reach a path route; the feed ranker
  still gets degrees through the internal batch route and sends no user token; the dibs response carries no path and
  makes no path call.
- **AC5 (R4):** projecting a row that carries an extra column returns only allowlisted fields, for each audience. Red
  case: a fixture row with an added key (for example `user_email` on a member's view of another member) is dropped.
  Every row type item 4 names, and every one Task 2 adds, has its allowlist and this test.
- **AC6 (gate):** the disclosure gate fails when an in-scope endpoint has no inventory entry or allowlist binding, or
  when a read registered under a people-data root has no entry, and passes on the branch. Red case: remove one entry in a fixture copy.
- **AC7 (sweep):** the handoff lists every route checked under item 2, in every service, with its verdict, and each
  read item 2 names gives its stated result. Red case for each, by the audience its rule permits: a caller who may not
  read a request by `requestReadableSql` gets none of its content; a pair with no C1–C3 context gets the no-path
  response; community member data (member rows, trust-graph nodes and links, relationship-memory peers, dibs
  candidates, a relationship-context person's communities) read by a caller who is not an active member of that
  community gets none of it; someone who is not a party to an invitation gets no inviter field; and `/network` answers
  no caller.
- **AC8 (BUG-113):** in the lost-response state with membership confirmed only by the membership read, "Sign in
  again" links to `/login`. Red case: that state with no acceptance response recorded.
- **AC9 (records):** each of ADR-006, 016, 017 cites evidence re-read at `origin/master`; ADR-019, ADR-082 and ADR-084 match R1–R4.
- **AC10 (frontend):** a non-member's community view shows the count and a join prompt, with no member list and no
  steward name; "Invited by" and "stewarded by" render only when the API sends the field; each path and trust-card
  caller calls its context route. Red case: a community payload with no member rows and no creator fields.

## Explicitly out of scope

- ADR-003 and everything under it (BUG-116, BUG-112, RLS isolation tests): Sprint 154.
- Fully private communities chosen by each community: a later option, not designed here.
- Stored notifications: whether reading a notification delivered earlier should re-check the reader's live role is a
  follow-up recorded in `docs/IDEAS.md`.
- Allowlists for reads that return no people-level community data: follow-ups.
- R4 boundary, set in PR review round 1: the shared allowlists cover every read in the disclosure inventory, the
  caller's own community list, the curated feeds and their stories, the community pulse and open asks, the offered and
  suggested ask previews, messaging and invitations (nested rows and stats included). Other reads that name a person
  (request browse and detail, match, offer and provider reads, governance, activities, splits, stats and export) keep
  their existing checks and are a recorded follow-up in `docs/IDEAS.md`; the disclosure gate lists each one it leaves
  out, with its reason.
- BUG-118, BUG-119, ADR-045, ADR-056, ADR-033, dead-code deletion, tooling bugs.
- Demo-data operations, live database changes, dependency changes. Merge and deploy wait for the maintainer.

## User guide & doc updates

Rule: every current record that states a route, caller, rate-limit mount or visibility this sprint changes is updated
in the same PR. Dated records (sprint audits, design notes, changelog sections, archived handoffs) stay as they are.
Task 10 records the search it ran; a planning search at `a36684b1` found at least these:

- Guides: `docs/guides/finding-communities-guide.md`, `joining-karmyq-guide.md`, `community-admin-guide.md`,
  `admin-community-guide.md`, `trust-connections-guide.md`, `group-communities-guide.md`, `dashboard-home.md`,
  `provider-dibs-guide.md`, `understanding-trust.md`, `understanding-karma-guide.md`,
  `your-memory-and-relationships-guide.md`, `demo-data.md`. Each is re-read and changed only where it states a route,
  caller or visibility this sprint changes.
- Records: ADR-019, ADR-082, ADR-084 and the new record (P2, ADR-111); ADR-034, ADR-071, ADR-077 and ADR-098, which name the path
  routes, their callers or their rate-limit mounts; `docs/DATA_FLOWS.md`. Changed ADR pages are regenerated into the
  landing JSON.
- Service notes: `services/social-graph-service/README.md`; `CONTEXT.md` for community-service, social-graph,
  request-service and `apps/frontend`; `packages/shared/CONTEXT.md` (new export and the rate-limit mount list).
- `services/registry.json`, then `npm run analyze:services` and `npm run feedback:check` (`claude.md`, docs feedback
  loop).
- `docs/BUGS.md` (BUG-117 and BUG-113 fixed; new entries per D4), `docs/IDEAS.md` (sprint entry, dibs path, stored
  notifications), `docs/gotchas/` (one entry for R1–R3).
- `.claude/skills/sprint-planning/SKILL.md`: the PR-opening step names `.github/pull_request_template.md`, so the next
  plan includes it (round 2, finding 4).

## Critical Implementation Notes

1. Claude implements; Codex reviews. The sprint stops at a clean, tested branch and an open PR. No merge or deploy
   without the maintainer's explicit word.
2. Every visibility decision reads the caller's live role and status from `communities.members` through the existing
   `getLiveRole` helpers or an equivalent live query, never the JWT `communities` claim.
3. Fail closed everywhere: a missing role, an unresolved pair, a failed internal call, a timeout or an unknown audience
   gives the narrower answer. The allowlist drops unknown fields; it never passes them through.
4. A denied path or trust card returns exactly the no-path response (P3). No path is computed or read from the path
   cache before the pair is resolved.
5. request-service owns request visibility and resolves every path context. social-graph serves paths only on internal
   routes and does not copy request-service's rules.
6. Internal routes use internal auth only and never accept a user token in place of it. After this sprint no
   server-side caller forwards a user's `Authorization` header to social-graph, and the internal secret goes only to
   the allowlisted internal origins of `socialGraphContextClient.ts`.
7. D4: committed text states rules, the reads to change and acceptance results, never how an unfixed read behaves,
   and existing tests and gates are named without describing what they check today. A new gap is fixed before its BUG entry is written,
   in the same PR.
8. No schema change, migration, dependency change, demo-data operation or live database change. The only configuration
   change is `INTERNAL_SECRET` for two services in `tests/docker-compose.test.yml`.
9. New tests start in the changed workspace's `tests/tdd/` per `tests/claude.md`. CI's `npm test` runs only
   `test:unit` and `test:regression`, and the root `posttest` promotion never runs (`.npmrc` sets
   `ignore-scripts=true`), so each task moves its own new tests to the workspace's `tests/regression/` with `git mv`
   once they pass. Never run `scripts/promote-tdd-tests.js` here: it would also move other sprints' passing `tdd/`
   files. `packages/shared` tests go straight into `src/<area>/__tests__/`, which its `jest` runs. Cross-service tests
   that need Postgres go in root `tests/integration/` named `*.integration.test.ts`, the only integration suite CI
   runs. Each task that changes a read first records a live search for CI-run tests that cover it and updates them in
   the same task. The planning search found these, at least:
   - community-service: `tests/regression/sprint-133-member-email-admin-only.test.ts`;
   - social-graph: `tests/regression/sprint-116-*`, `sprint-118-*`, `sprint-119-*`, `sprint-120-*`, `sprint-145-*`,
     `sprint-147-*`, `sprint-148-*`, the invitation tests and the trust-graph tests (`sprint-65-*`, `sprint-74-*`,
     `sprint-98-*`);
   - request-service: `tests/unit/basicFeedRanker.test.ts`, `dibs-candidate-kind.test.ts`, and regression
     `sprint-51-*`, `sprint-52-*`, `sprint-93-*`, `sprint-112-feed-dibs-privacy.test.ts`, `sprint-116-*` and
     `sprint-132-directed-context.test.ts`;
   - frontend: regression `sprint-134-pr-b-completed-exchange`, `sprint-39-provider-ux`, `sprint-40-admin-connectors`,
     `sprint-85-unified-feed`, `sprint-119-trust-card-community`, `sprint-133-vouch` and `sprint-38-trust-profile`;
   - root: `tests/integration/community-flow.integration.test.ts` and
     `tests/integration/sprint-148-invitation-codes.integration.test.ts`, reviewed in each task that moves or removes a
     social-graph route module the test names (Tasks 6 and 7).
10. Verification commands never pipe a tested command into `head`/`tail` without capturing its exit status.
11. In a cloud session, `npm ci` needs the maintainer's yes first, and `npm test` needs a local `redis-server`.
12. Regenerate landing docs with `cd apps/landing && npm run generate-docs`; commit only the JSON for pages this PR
    changed; restore environment-only churn (`architecture.json`, `build.json`, `adr-022`). Stage ADR pages with
    `git add -f`.
13. The maintainer allocated ADR-111 for P2 (D6); no agent picks another. BUG numbers and the version come from `origin/master`, rechecked
    against open PRs immediately before use and again before merge.
14. Task order follows the sprint-planning skill's table. The plan is tagged `no-deploy`: it stops at opening the PR;
    a later merge follows the `/deploy` skill.

---

## Planning review

Step 5b self-audit before round 1: 21 findings fixed; the classes are listed in the handoff.

At the maintainer's word (D6), the four planning revisions were rewritten into one commit before implementation. The
revision SHAs named below (`0bbc0f7`, `95d05c2`, `354c024`, `58c7bd0`) identify what each review read; they no longer
resolve on the branch.

### Round 1 (Codex, against `0bbc0f7`, pasted 2026-12-12 04:46 UTC): FAIL, 6 P1s and 2 P2s

| # | Finding | Verdict | Fix and Step 5e sweep |
|---|---|---|---|
| 1 | P1 kept the creator's name open, against D3; `creator_id` unclassified | Accepted | P1 withdrawn; R1 names both creator fields; item 1, AC1 and the frontend cover detail and list. Other identity fields on open reads fall under item 2's all-service list |
| 2 | R1 sweep limited to community-service; social-graph `/network` missed | Accepted | R1 now covers every service. A planning sweep of all services found `/network`, `/trust/graph`, relationship context, dibs candidate and the invitation reads; item 2 names each with its result and AC7 its red case. Stored notifications are out of scope, with a follow-up |
| 3 | Committed text described how unfixed reads behave (D4) | Accepted | Note 7 states the rule. Rewrote the overview, D5, the scope section, the proposals and note 9; swept the plan and handoff for descriptions of base behaviour and of test expectations |
| 4 | Shared-export and dependency docs missing | Accepted | `packages/shared/CONTEXT.md`, the registry, `npm run analyze:services` and `npm run feedback:check` added to docs and Task 11. The path redesign (item 3) also drops the new service dependency the finding flagged |
| 5 | ADR number derived, not allocated | Accepted | P2 and note 13: the maintainer allocates; fallback is an ADR-082 amendment. Swept Task 1, Task 10 and the handoff |
| 6 | Version fixed at v11.127.0 against the moving-base rule | Accepted | Header, note 13 and Task 11: provisional, re-derived at PR time and before merge. Swept every version mention |
| 7 | P2: C1 named only `requests.matches` | Accepted | C1 names both offer flows; AC3 tests both, in both directions |
| 8 | P2: `REQUEST_SERVICE_URL` already in the test compose | Rejected as stated, now moot | `tests/docker-compose.test.yml:245` sets it for `test-runner`, not social-graph. Item 3 no longer adds that variable and names the one key and two services that change |

Revision 2 also took one fresh-context check on the session model before round 2. It found 4 serious and 5 smaller
items, each verified and fixed: the feed's own read added to item 2 (P1); request content in wider scopes made
explicit as P6 (P1); C1 and C2 defined without the resolvers' reachability tier, so directed requests and any status
are covered (P1); the logged-out invitation preview defined (P1); and the community-list citation, `OfferItem.tsx`'s
missing importer, more D4 sentences, the Step 5e record, frontend tests and an AC for frontend callers (P2).

### Round 2 (Codex, against `95d05c2`, pasted 2026-12-12 06:22 UTC): FAIL, 4 P1s and 1 P2

Codex agreed with P2–P5, and with P6 if the maintainer approves it.

| # | Finding | Verdict | Fix and Step 5e sweep |
|---|---|---|---|
| 1 | C2 cited `resolveRequestPair`, not the canonical read predicate | Accepted | C2, the ranker clause, the feed read, item 3 and P6 now name `requestReadableSql`; AC3 covers each audience it admits. Swept every reference to who may read a request in the three files |
| 2 | R4's allowlist set omitted rows the inventory finds, such as norm creator and approver | Accepted | Item 4 derives the set from Task 2 and names norm rows, request card and dibs candidate; the conflicting deferral is gone; AC5 covers every row type. Swept every list of row types |
| 3 | Docs list missed records the route move makes false | Accepted | Docs section now states the rule, the search and the records found: social-graph README, ADR-034, ADR-071, ADR-077, ADR-098, `DATA_FLOWS.md`, frontend and shared `CONTEXT.md`, seven more guides |
| 4 | Task 14 omitted the PR template the `pr-contract` check requires | Accepted | Task 14 copies and fills `.github/pull_request_template.md`. The sprint-planning skill never names the template, so Task 10 adds it there |
| 5 | P2: note 9 described what a test expects | Accepted | Note 9 names the test only; note 7 now covers gates too; swept the plan for descriptions of what existing tests and gates check |

Before round 3, one more fresh-context check of revision 3 looked for P1s only. It found three, each verified at
`a36684b1` and fixed by class:

| # | Finding | Verdict | Fix and Step 5e sweep |
|---|---|---|---|
| 6 | ADR-084 (Implemented) states the context-bound rule R3 widens and the affiliations item 2 narrows, and was not in the records list (a sibling of round-2 finding 3) | Accepted | Item 6, P2, AC9, the docs list, the plan's File Map and Task 10 now amend ADR-084. Swept every ADR for path, trust-card, relationship-context, affiliation, `/network` and neighborhood wording: ADR-073 and ADR-081 state nothing this sprint changes (ADR-081's `/network` is the frontend page) |
| 7 | Note 9 tied the root integration test's review to Task 7 only, though Task 6 removes a route module it names; three CI-run frontend tests render the rewired trust card | Accepted | Note 9 reviews the root test in each task that moves or removes a module it names (Tasks 6 and 7) and lists `sprint-119-trust-card-community`, `sprint-133-vouch` and `sprint-38-trust-profile`. Swept every test file naming `TrustCard`, `routes/network`, `routes/paths` or `routes/trustCard`; the remaining hit is a tdd test CI does not run |
| 8 | R3 did not place graphs centred on another member inside one community | Accepted | R3 places them under R1 (P7, for the maintainer); item 2 names both routes; item 4 adds the trust-graph node and link rows. Swept social-graph and request-service routes that take a target person: the rest are the path, trust-card and relationship-context routes R3 already covers |

### Round 3 (Codex, against `354c024`, pasted 2026-12-12 15:48 UTC): FAIL, 2 P1s

Codex agreed with P2–P6, and with P7 once `/full` is included; P6 and P7 need the maintainer's word. Under the stop
rule the maintainer chose to fix both and send Codex a narrow check of these fixes, not a round 4.

| # | Finding | Verdict | Fix and Step 5e sweep |
|---|---|---|---|
| 1 | The community-graph rule omitted the whole-community graph (`/trust/graph/:communityId/full`) | Accepted | R3 lists every trust-graph read that returns people (`trustGraph.ts:197,211,246,303,397,422`); item 2, item 4 (relationship-memory peer), Task 6 and AC7 follow it; P7 now covers only the reads centred on another member and says the rest stay under R1 either way. Swept every `router.get` in social-graph's route files and every `app.get` in its `src/index.ts`: the others are paths, trust card, invitations (the preview included), `/network` and decay config, each already placed |
| 2 | AC7 and Task 6's red case ("not an active member gets no people-level field") contradicted P6 and C1 | Accepted | Each red case is now stated by the audience its rule permits: request content by `requestReadableSql`, paths by C1–C3, community member data by live membership, invitations by party. Swept every red case and acceptance item in the three files for membership-only wording: the remaining ones (AC1, Task 5) cover community-service member data, where membership is the rule |
| — | Note: C2 read as covering the requester's own request | Accepted | C2 names T as a person other than V; the existing self-path refusal stands |

Narrow check (Codex, against `58c7bd0`, pasted 2026-12-12 15:55 UTC): PASS, no P1. One note: the handoff's round-3
search named only `router.get` in route files, leaving out the invitation preview's `app.get` (`src/index.ts:62`),
which P5 and item 2 already cover. The search description now names it.

## PR review

### Round 1 (Codex, PR #355 at `cd6a08e8`, pasted 2026-12-12 20:32 UTC): FAIL, 9 P1s and 1 note

Each finding was checked against the code before it was fixed; the handoff records each Step 5e sweep.

| # | Finding | Verdict | Fix |
|---|---|---|---|
| 1 | Code scanning blocked the PR | Accepted | Closed before the paste; the code scanning gate re-ran green on `cd6a08e8` |
| 2 | Some person rows bypassed the shared allowlists | Accepted | Every person row in the R4 boundary above goes out through an allowlist at its producer, nested rows included |
| 3 | The disclosure gate did not prove each read is bound to its projection | Accepted | Each inventoried read names the handler chain that reaches its projection; the gate follows it, checks every read in a bound file is inventoried or exempted, and has red cases |
| 4 | An existing conversation could leave out a match party | Accepted | Opening a match's conversation adds both parties every time; a new conversation and its parties are written together |
| 5 | A former norm proposer could still archive the norm | Accepted | Archiving needs live active membership; the same rule now covers config changes by the founder |
| 6 | C3 refused a provider profile the viewer can open | Accepted | C3 uses the same rows as the profile detail page |
| 7 | The ADR-098 amendment described the wrong limiter order and key | Accepted | Amendment rewritten; page regenerated |
| 8 | The trust guide promised screens that do not exist | Accepted | Both trust guides describe the current screens; pages regenerated |
| 9 | The handoff pointed the next session at finished work | Accepted | Handoff state, Quick Start and next action rewritten |
| — | Note: two first requests can create two conversations for one match | Accepted as a follow-up | Predates this PR; needs a unique key (a migration), recorded in `docs/IDEAS.md` |

### Round 2 (Codex, PR #355 at `830691f6`, pasted 2026-12-12 22:17 UTC): FAIL, 2 P1s

Codex confirmed the round 1 fixes held, and said C3 accepting a switched-off provider profile is not a P1 (it matches
the profile page; changing both is a follow-up). Both findings were checked against the code before they were fixed.

| # | Finding | Verdict | Fix |
|---|---|---|---|
| 1 | The gate proved a projection call appears in a handler's source, not that the response uses it; the loop-registered context routes were bound from a hand list | Accepted | Each inventoried read has a service test that calls the real route over rows with extra columns and checks the sent body against the read's allowlists for the named viewer (one test per curated view and dibs kind); the gate fails a read without one; the helper fails a titled test that checks nothing or checks another read; the context routes are compared with their registrations at runtime; red cases return the original row while keeping the projection call |
| 2 | The trust guides said a path shows in the dibs prompt and wherever you see the person | Accepted | Both guides and four more pages name the three places a path is sent and say a badge needs a path; the dibs pages say the prompt shows no path or trust score; a docs check reads every guide and concept page by sentence |

### Round 3 (Codex, PR #355 at `24eca293`, pasted 2026-12-12 23:46 UTC): FAIL, 3 P1s

Codex confirmed the round 2 fixes held for the dibs claims, and again listed the non-positional check, the switched-off
provider and the two-conversation race as notes, not blockers. Under Step 5d a round 3 P1 goes to the maintainer: all
three were checked against the code and brought to him, and he chose to fix all three (2026-12-12, "Fix all three").

| # | Finding | Verdict | Fix |
|---|---|---|---|
| 1 | The curated home test left decisions and both responder-ask lists empty, so it checked only the request card | Accepted | The fixture seeds a decision of each kind and both ask lists, with extra columns, and the test asserts each is present; the response check now fails on any empty list unless the test names it, which made three more tests seed their empty lists (shared networks, a fading peer, the caller's skills) |
| 2 | A required response test could be skipped and keep its title and call in the source | Accepted | The gate fails a contract test that uses any skip, focus or todo form; the helper fails a contract test file, at its end, when a response test the inventory requires of it did not run its check (a run narrowed by name is exempt) |
| 3 | The trust guides put a badge on a match or provider offer, and read a missing badge as no connection | Accepted | Both guides and the trust-paths concept page say what each screen shows (badge in the feed and on a provider's page, the "How you're connected" panel on requests, offers and matches, the Trust Card from a match) and that a missing badge can also mean the connection can't be loaded; the docs check fails both claims on every guide and concept page |

### Narrow check of the round 3 fixes (Codex, PR #355 at `209b76dc`, pasted 2026-12-13 03:03 UTC): FAIL, 2 P1s

Codex confirmed the curated home fixture and the badge and Trust Card wording closed. Both P1s went to the maintainer,
who chose to fix both (2026-12-13, "Fix both").

| # | Finding | Verdict | Fix |
|---|---|---|---|
| 1 | The end-of-file run check returned without checking when Jest gave no test file path | Accepted | The run check and the per-test check fail closed: no path, a path outside the repo, or no test name throws; only a run Jest confirms as narrowed by name is exempt; red cases supply each missing input |
| 2 | The guides said the "How you're connected" panel always shows, including on a request's own page | Accepted | The three pages say the panel shows on someone else's request the viewer can offer on, never the requester's own page, and shows nothing once the request or offer is no longer open (corrected by the second narrow check below); the docs check fails "always" and unqualified request-page panel claims, and a test pins the frontend lines they describe |

### Second narrow check (Codex, PR #355 at `292f880c`, pasted 2026-12-13 04:36 UTC): FAIL, 1 P1

Codex confirmed the missing-Jest-input finding and the own-request page wording closed. The P1 went to the maintainer,
who chose to fix it (2026-12-13, "Fix it").

| # | Finding | Verdict | Fix |
|---|---|---|---|
| 1 | The guides said the panel shows nothing when there is no connection; with no path it shows the no-path summary, and it shows nothing only when the route returns no context or refuses | Accepted | The three pages say the panel says so when no path is found, and name the no-context cases (a request sent only to particular people, some matches and offers, no longer open); the docs check fails a clause that reads a hidden panel as no connection, and a source pin ties the guides to the no-context returns, the no-path summary and the hook's status mapping |
