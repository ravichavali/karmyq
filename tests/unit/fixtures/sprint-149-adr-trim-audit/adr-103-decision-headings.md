# ADR-103: Listings Trust the Authenticated Caller, "All" Is an Explicit Status, and a Security Fix Must Not Switch On Dormant Simulation

## Decision

### 1. A "my" listing derives its subject from the JWT and ignores any client-supplied identity

`GET /communities/my/communities` uses `req.user.userId` and nothing else.

- A legacy `user_id` parameter is **ignored**, whether it is omitted, the caller's own id or someone else's id.
  It is neither validated nor compared, and a mismatch is not answered 403.
- A token without a user id is answered **401 before any query runs**.
- The SQL, the active-membership and active-community filters, the ordering and the
  `{ communities, count, total }` envelope do not change.

Ignoring the parameter, rather than rejecting a mismatch, keeps every existing caller working: web, simulation, and
any old client still send their own id. It also means the parameter has no remaining authority anyone could rely on.

### 2. "All" is the explicit value `all`, implemented as a null-aware status predicate

The offers page sends `status=all`. In `GET /offers`, exactly `all` binds `NULL` behind:

```sql
WHERE ($1::text IS NULL OR o.status = $1)
  AND <readable audience on $2>
  AND <Sprint 139 owner/status/expiry OR on $2>
```

- `$1` stays the status and `$2` the viewer for every request. `community_id`, `type`, `limit` and `offset` keep
  their numbering from `$3`. No SQL fragment is dropped and no parameter is renumbered.
- An omitted status still means `active`, so simulation, mobile and every other client are unchanged. Every other
  value, including unknown values and `ALL`, keeps plain equality.
- The audience and expiry predicates remain mandatory outer `AND`s. `all` cannot show an outsider's row or another
  member's expired active offer, and it does not change whether an offer may be held (visibility is not eligibility).

### 3. Containment: a security fix must not activate dormant behaviour without its own decision

In every simulation profile, `nominateMember` and `ratifyNomination` now have **weight 0**. The `avgPerSession`
values stay, so the actions can be switched back on later. `selectWorkflow` only admits truthy weights, so neither
action can be selected. The workflows and the production governance routes are unchanged. Reactivating either
action needs a separate maintainer and product decision, taken after the ratification-quorum question is settled.

The general rule is this. When a correctness or security fix also removes a failure that some other component
depended on, without anyone intending that, find every caller the fix affects and contain any newly enabled
behaviour in the same PR. Do not let it ship as a silent side effect.

