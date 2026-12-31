# ADR-111: Member Data Disclosure
**Nav group**: trust-reputation
**Nav order**: 320

**Status**: Implemented (Sprint 153, #355 `d1e9ad6f`, v11.127.0, deployed 2026-12-13, CI/CD 49074191058)
**Amended**: 2026-12-31 (Sprint 163): a split or fusion under way, and a community's full settings, go to active members only
**Date**: 2026-12-12
**Sprint**: 153 (Member privacy)
**Deciders**: Maintainer (decisions D1–D7 and proposals P2–P7); Codex (planning and adversarial review); Claude (implementation)
**Related**: [ADR-019](ADR-019-referral-chain-trust.md), [ADR-082](ADR-082-reputation-disclosure-boundary.md), [ADR-084](ADR-084-context-bound-connection-visibility.md), [ADR-081](ADR-081-belonging-graph-system.md), [ADR-102](ADR-102-live-membership-authorization.md), [ADR-074](ADR-074-canonical-error-response-contract.md)

## In plain words

We decided who may see people-level details about a community. A community is like a village with a public square and private homes.

Anyone signed in can read a community's purpose, its norms, its size and its activity. A plan to split it or to merge it with another is for its members, and so are its settings. That helps you decide whether to ask to join. Who the members are, who invited whom and how two people are linked are for members only.

Who invited you is shown only to you, to the person who invited you and to the community's admins. A connection path shows how two people are linked through others. You see one only when you have a reason to meet the other person. That means an offer on a request, a request you can read or a provider's public page.

Why it matters: a small community runs on trust between neighbours. Strangers should not be able to map who knows whom.

For you, it means three things. If you are not a member, you see a community's details and member count, but no names. If you are a member, you see your fellow members, but not who invited them. If someone offers to help with your request, you see how you are connected.

The server sends only the fields each person may see. Anything nobody allowed is dropped. So a new column added to a database query stays hidden until someone decides who may see it.

This decision is current and marked Implemented. It was deployed in Sprint 153.

## For builders

### Context

[ADR-019](ADR-019-referral-chain-trust.md) promised that who vouched for a member stays private. The Sprint 152 audit
found the member list returned each member's inviter to any signed-in caller (BUG-117). A sweep of every service for
reads that join `auth.users`, `communities.members` or `auth.user_invitations` (Sprint 153 Task 2, recorded in the
sprint handoff) found further reads to hold to one rule. [ADR-082](ADR-082-reputation-disclosure-boundary.md) already
bounds reputation fields, and [ADR-084](ADR-084-context-bound-connection-visibility.md) already binds the full
relationship view to a resolved pair. Neither covered identity and membership fields, and person-to-person paths were
served to any pair.

### Decision

1. **R1, members-only people data.** In any service, a response field that names a member of a community, ties a
   member to a community, or ties one member to another inside a community goes only to that community's active
   members. Membership and role are read live from `communities.members` ([ADR-102](ADR-102-live-membership-authorization.md)),
   never from the JWT. The community's own fields (name, description, norms' text, size, category, access type,
   activity aggregates) stay readable by any signed-in user. The creator fields follow R1.
2. **R2, the inviter.** Who invited a member goes only to that member, the community's live admins and the two parties
   to the invitation. A moderator does not see it.
3. **R3, paths in context.** A person-to-person path or trust card goes to viewer V about target T only when they share
   a context: C1, V and T are the two parties of a match or a provider offer, in any status; C2, T is the requester of
   an open, unexpired request V may read by request-service's `requestReadableSql`; C3, T owns a provider profile.
   Without a context the answer is the route's ordinary no-path response, so a denial cannot be told from a missing
   path (P3).
4. **R4, fail-safe allowlists.** Every in-scope response projects each person row through the per-audience allowlist
   for its row type in `@karmyq/shared/privacy/person-fields`. Audiences are `non_member`, `member`, `moderator`,
   `admin` and `self`; a missing or unknown audience gets the narrowest list. A field no list names is dropped.
5. **Parties to an invitation (P5).** The invitee sees who invited them, including on the invitation preview, and the
   inviter sees whom they invited. Holding a valid, unaccepted code counts as being the invitee for the preview.
6. **A readable request carries its requester (P6).** A request V may read by `requestReadableSql` carries its
   requester's name and the names of the communities it was posted to, since the requester chose that audience.
7. **Belonging graphs follow R1 (P7).** Trust-graph reads, including a graph or neighbourhood centred on another active
   member, return a person or link only when every person it ties together is an active member of the community it is
   drawn from. They are a trust scaffold for members, not person-to-person paths.
8. **One owner for path context.** request-service resolves every path context. social-graph serves path, batch and
   trust-card reads only under `/internal`, behind `internalAuth`; no public route takes a target person. The caller
   sends the viewer in the `x-viewer-id` header and the scope it chose for the pair in `x-community-id`. The plan
   placed these in a request body; GET routes carry none, so headers are used, and `internalViewer` rejects a call
   without a valid viewer. No server-side caller forwards a user's `Authorization` header to social-graph.
9. **No dibs path (P4).** The dibs suggestion makes no path call and returns `trustPath: null`.
10. **The disclosure gate covers people data.** The ADR-082 inventory lists the people-data reads with an `allowlist`
    field naming their allowlists. The gate fails when a GET registered under a people-data root has no entry, when an
    in-scope entry names no allowlist, or when a named allowlist is missing or unused by the projecting service.

### Consequences

- Positive: the ADR-019 promise holds on the server, and a non-member cannot list a community's members.
- Positive: a new column in a people query stays hidden until an allowlist names it, and the gate catches a new
  people-data read registered without a binding.
- Positive: request visibility has one owner. social-graph does not copy request-service's rules.
- Negative: allowlists are a second place to change when a screen needs a new person field.
- Negative: the gate finds a new read only under a known root. A read under a brand-new root that returns people is
  not caught statically; the gotcha entry `docs/gotchas/people-data-reads-go-through-person-field-allowlists.md`
  covers that gap.
- Neutral: nginx keeps its `/api/paths` and `/api/trust-card` locations; they reach no route.

### Alternatives considered

- **Hide fields in the web app.** Rejected: the client would still receive data it is expected to hide.
- **Blocklist the sensitive columns.** Rejected: a new column would leak until someone noticed. An allowlist fails
  closed.
- **Let social-graph check request context itself.** Rejected: it would copy request-service's visibility rules,
  which already have one owner.
- **Keep the creator's name public (P1, withdrawn).** It conflicts with D3. A public steward contact would need the
  maintainer's explicit exception.

### Amendments to earlier records

- [ADR-019](ADR-019-referral-chain-trust.md): admins see the inviter (D2); the referral tables and endpoints the record
  describes were never built.
- [ADR-082](ADR-082-reputation-disclosure-boundary.md): identity and relationship fields join the disclosure boundary
  (decision 10).
- [ADR-084](ADR-084-context-bound-connection-visibility.md): a path, though not the full relationship view, also shows
  in the C2 and C3 contexts; relationship-context community lists hold only the viewer's active communities; no public
  route takes a target person.

### Amendment: community plans and settings (Sprint 163, 2026-12-31)

1. `active_split_proposal` and `active_fusion_proposal` in `GET /communities/:id` go to that community's active members.
   The proposals' own pages already required membership, so the community page no longer says more than they do. The
   `fusion_proposal` allowlist has nothing for a non-member; an active member of either community sees the proposal, and
   only an admin of either sees who proposed and accepted it.
2. `GET /communities/:id/config` answers active members only, by their live role ([ADR-030](ADR-030-community-configuration-system.md)).
   It carries no person fields, so it has no allowlist here.

### References

- Spec: `docs/superpowers/specs/2026-12-12-sprint-153-member-privacy-design.md`
- Plan: `docs/superpowers/plans/2026-12-12-sprint-153-member-privacy.md`
- Allowlists: `packages/shared/src/privacy/personFields.ts`
- Context routes: `services/request-service/src/routes/pathContext.ts`, `services/request-service/src/db/pathContextDb.ts`
- Internal path routes: `services/social-graph-service/src/middleware/internalViewer.ts`
- Gate: `tests/regression/reputation-disclosure-gate.test.ts`, `tests/fixtures/reputation-disclosure-inventory.json`
- Bugs: BUG-117 and the Sprint 153 entries in `docs/BUGS.md`
