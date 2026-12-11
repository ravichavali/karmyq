# ADR-099: Inventories and Directed Requests
**Nav group**: foundation
**Nav order**: 150

**Status**: Implemented (Sprint 132: PR A v11.78.0, PR B v11.79.0, PR C v11.81.0; all deployed and smoke-tested by 2026-10-06)
**Date**: 2026-10-01
**Sprint**: 132 (number allocated by the maintainer)

## In plain words

The record decided three things. First, your profile's skill tags are the one place skills are kept, and matching reads only from them. A list of known skills and synonyms recognizes common ones. Second, a person or a community can list things to share. A community's active admins manage its items. A personal item stays private until its owner shares it with chosen communities. Third, a borrow ask is aimed at the owner of one listed item, a person or a community. Only the person asking and that owner, or that community's active admins, can see it. A responder who already joined a match keeps their private history. The ask stays off browse pages such as the feed.

Why it matters: the record says a general request announces its title to active community members, so it cannot keep a borrow ask private.

What it means for you: you keep your skills in one place. Access follows your current membership. [ADR-102](ADR-102-live-membership-authorization.md) makes live checks the platform rule and changes nothing here.

Does it still hold? The record is marked Implemented and has two amendments. One, for the third part of the work, sends private-ask notices through their own queue, a waiting line of jobs. The Completion delivery amendment, approved on 2026-10-05, gave the notification, reputation and social-graph services each their own completion queue. Before, a finished private loan wrote no karma (points for helping). Later records: [ADR-100](ADR-100-skill-visibility-and-endorsements.md), dated 2026-10-12, dropped the old skills table this record kept for rollback. It also retired the matched-requests route in the request service. [ADR-101](ADR-101-per-consumer-event-queues.md), dated 2026-10-15, leaves these queues as they are. Its Sprint 134 amendment removed the old handlers on the shared queue that this record kept for older queued jobs. We found no other later record that changes it.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-099 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-099-inventories-and-directed-requests.md)

### Context

Members need to describe both skills they offer and things they can share. Before PR A,
the profile's fixed skill picker and free-text tags were separate stores, and matching read
only the picker store. PR A makes the tag editor the single source consumed by matching
(`services/request-service/src/routes/requests.ts:302`).

The approved sprint design adds a catalog in PR B and a private borrowing request in PR C.
A general request cannot implement that privacy contract by itself: the existing
`request_created` subscriber sends the title to active community members
(`services/notification-service/src/events/subscriber.ts:164`). PR S has already closed the
notification and match-view caller-scoping holes (BUG-055 and BUG-057). BUG-056 remains a
separate maintainer decision about ordinary request visibility.

### Decision

#### One skill store

`auth.user_tags`, filtered to `tag_type='skill'`, is authoritative. A new
`auth.skill_vocabulary` table provides canonical slugs, display labels and synonyms.
The nullable `user_tags.skill_slug` foreign key records a recognized skill. A check constraint
permits a non-null slug only on skill tags.

Resolution is exact after case, whitespace and slug normalization: slug, label or synonym.
An unrecognized phrase remains a valid tag. Curated matching uses its normalized text when no
slug exists. We do not add fuzzy write-time resolution: the shared scorer already compares
substrings (`packages/shared/src/matching/utils.ts:62`). `/requests/matched/for-user` retains
its category map using canonical skill slugs.

The migration resolves existing tags and copies legacy selections into the tag editor, with
idempotent inserts and updates. The vocabulary seed is also in `seed-data.sql`; a parity test
and a blocking fresh-install check before migration replay protect installations whose
ledger already marks the migration applied. Curated demo resets preserve the vocabulary.

Remove the fixed picker and its three `/users/:userId/skills` handlers. Retain the deprecated
`auth.user_skills` table for image rollback; do not dual-write. A rolled-back image sees the
legacy snapshot, not new tag edits. Removing the table is a later decision.

#### Inventory catalog (PR B)

Use request-service with a new `inventory` schema, rather than another service. Each item has
exactly one owner: a user or a community. Personal items are private until their owner shares
them with selected communities. Active community admins manage community-owned items.
Reuse the borrow request's category and condition vocabulary. A catalog records availability;
it does not add due dates, returns or an on-loan state machine.

Centralize SQL predicates in `inventoryDb.ts`. Managers can read every status and write.
Other viewers see only available items through active community membership. A personal share
requires both the owner and viewer to remain active members of the shared community.
Leaving withdraws access without deleting the share; rejoining restores it.

#### Directed borrowing (PR C)

An item-specific borrow ask creates an ordinary help request with `is_directed=true`, a user
or community target, and the item reference. The private audience is the requester plus the
target owner or the target community's active admins. Existing offer, message, completion and
karma flows are reused. A responder who already joined a match retains their private exchange
history and actions after admin demotion or target deletion; current recipients still gate new offers.

Two shared predicates have distinct jobs:

- `notDirectedSql` excludes directed requests from every browse surface, even for their
  requester and recipient: feed, curated, pulse, open asks, matched, dibs, admin lists and exports.
- `directedAudienceSql` permits the audience on private surfaces: detail, own requests,
  incoming asks, offers and participant-scoped match views. Others receive absence or 404.

The boolean flag is the fail-closed boundary. Target foreign keys use `ON DELETE SET NULL`;
losing a target narrows access to the requester instead of making a request public.
Own-request listing admits directed rows only when `requester_id` equals the authenticated
caller. A separate incoming-asks query and Helping section expose unanswered asks before a
match exists.

Never publish `request_created` for a directed ask. Publish `directed_request_created` with
recipients resolved from live ownership/membership; notify exactly those recipients.

#### Enforcement

All audience and write decisions query live membership. JWT claims are role hints, not
authorization evidence. Do not rely on RLS: the generated schema does not force it, and an
owner connection can bypass policies. The demo connection role remains UNVERIFIED.

PR C must derive its read-surface inventory from an untruncated source scan, require either
the correct predicate or a justified non-listing classification, and prove the gate fails on
an injected unguarded listing. Real database tests must prove both audience access and
non-audience absence; notification and match tests also cover data outside help-request SQL.

### Consequences

Members maintain skills once. Existing selections survive the transition, and arbitrary skills
remain expressible. Vocabulary changes require migration/seed parity; a recognized label is
a matching hint, not an endorsement or verified qualification.

Catalog and request privacy become explicit application responsibilities. Every new read path
must preserve the shared predicates. Directed asks cannot appear on browse pages, so the
incoming inbox is necessary for recipients to act. Item possession does not yet influence the
shared BorrowMatcher; inventory-aware matching is deferred.

### Alternatives Considered

- **A separate inventory-service:** adds deployment and cross-service authorization work for a
  bounded catalog that already feeds requests.
- **Community-visible borrowing asks:** violates the owner's/requester's directed audience.
- **Keep the fixed `user_skills` picker:** preserves two editors with conflicting matching behavior.
- **Drop the legacy table immediately:** breaks image rollback against an already migrated schema.
- **RLS alone:** does not protect against owner-role connections and cannot replace tested SQL scope.

### Delivery Notes

PR B implements the catalog through seven authenticated routes under `/requests/inventory`.
The router mounts before the broad `/requests` routes, so `/:id` and admin middleware cannot
capture inventory paths. Reads apply one
`itemAudienceSql`, composed from `itemManagerSql`, and writes apply the manager predicate.
Non-audience item reads and writes return 404; visible-but-unmanageable writes return 403.
Unavailable personal/community items remain visible only to owners/active admins respectively.

Creator attribution uses nullable `created_by REFERENCES auth.users(id) ON DELETE SET NULL`.
The supported simulation deletion script hard-deletes users
(`services/simulation-service/delete-simulated-users.sql:11`); community property must survive
its creator's deletion. Ownership still cascades when the owning user/community is deleted.
Share replacement locks the item and validates live owner memberships before replacing the set
within one transaction. Community listing validates the share in the selected community even
when the viewer can see the item elsewhere. The curated reset includes both inventory tables
as runtime data; vocabulary remains preserved. Borrowing remains PR C scope.

PR A review corrected the illustrative migration backfills: the old API accepted arbitrary
skill text, so an inner vocabulary join would hide valid legacy skills from the sole editor.
The importer retains unmatched text with a null slug. Existing tags and legacy selections
both use trim/lowercase/whitespace normalization and exact slug/label/synonym lookup before
insertion, preserving canonical hints on the first run and keeping reruns idempotent. Exact
raw tag uniqueness remains unchanged.

PR A implements skills only. PR B and PR C will amend this record with their implementation
evidence, including account-deletion and aggregate-count decisions. This ADR remains Accepted
until PR C is deployed; catalog and directed-request behavior above is the approved design,
not a claim that those later PRs have shipped.

#### PR C implementation amendment

Borrow creation locks the item and relevant live membership rows, validates the selected
community's audience, and writes one directed borrow row and one attribution junction in a
transaction. It reuses a caller's existing open ask for the item on a resend, preserving the original
terms and attribution. The same transaction writes `inventory.borrow_notification_outbox` with
the explicit event recipients. After commit, it publishes only `directed_request_created` to
**`karmyq-directed-notifications`**, consumed solely by notification-service. A failed publish returns
the committed ask's ID (201); the durable relay retries it. Acknowledged but unconfirmed deliveries
are checked again after five minutes; exhausted failed jobs are retried with the same stable job ID.
Delivery re-resolves canonical request content and the current personal target or active admins,
ignoring the saved recipient/content snapshot. Only open, unexpired asks qualify at the delivery
lookup. Deleted, cancelled, completed or expired asks are terminal: acknowledge their queued job
without sending a new borrow invitation. Deleted recipients cannot receive a queued private title.
The subscriber stamps delivered_at after processing every current recipient. Its partial
unique index on (user_id, data.request_id) prevents duplicate notifications/SSE across retries.
This acknowledgement is an explicit cross-service write exception: request-service owns
`inventory.borrow_notification_outbox`, creates its rows and manages relay publication state;
notification-service writes only `delivered_at` for the processed request ID
(`services/notification-service/src/events/subscriber.ts:172`). Notification-service does not create
or change borrow requests or saved intent payloads. A terminal job with no eligible recipients is
also acknowledged so the relay does not keep resending it.
No membership fan-out occurs, and unrelated consumers cannot steal these jobs. Existing shared
event routing is unchanged. Curated reset classifies the outbox as reset; hard request deletion
cascades its intent. Preferences that disable in-app delivery count as handled.

Browse reads use `notDirectedSql`; detail/own-request lists use `directedAudienceSql`, with existing
responders retaining history. Incoming asks and new-offer eligibility use current recipients only.
Match reads/mutations and action items use `matchParticipantSql`. Existing owner-only provider-offer
history and retention counts need no redundant audience filter. Own-request access requires
the requester filter to equal the JWT caller. Community triage, boost, dibs and match proposals
cannot act on directed rows. Relationship-context endpoints return no context for directed
asks because the shared topology contract has no directed tier; shared packages stay unchanged.

Community stats/export request and match lists **and their counts**, feed pulse counts and
named recent helpers exclude directed exchanges. Internal karma, standing, badges, retention
and graph projections still include them. Private match participants receive mark-done and rating
decisions. The offered-awaiting preview and its count exclude directed asks; private proposed
matches render once in Helping commitments. Nullable activity joins put the exclusion in ON and
use the canonical request_communities junction, retaining member stats with no public requests.
Non-manager item share metadata omits communities the owner has left; refreshed metadata updates
the borrow form's choice, and a stale-access 404 explains recovery.
Existing cohort-gated reputation health aggregates remain unchanged. The SQL surface gate checks
WHERE guard placement per query block and alias, rejects unconstrained OR/marker-only guards and
unparenthesized dynamic predicate fragments, and matches
reviewed exceptions by exact SQL SHA256, never by substring. It remains conservative static coverage,
not a general SQL authorization proof; ON semantics need exact reviewed exceptions and runtime
tests remain authoritative. Execution notes carry
the full file:line inventory.

#### Completion delivery amendment (maintainer-approved, 2026-10-05)

Real PR C integration reproduced a preexisting event-delivery defect: notification, reputation
and social-graph workers consumed the same Bull queue. Bull distributes jobs among workers;
named handlers do not broadcast them. A completed private loan notified both people but wrote
no karma because notification-service consumed the only completion job. The maintainer approved
expanding this PR to repair completion delivery.

Request-service now persists one `match_completed` dispatch job, whose processor publishes
three independent service-specific completion jobs. Fixed destination queues prevent competing
subscribers stealing another service's delivery. A partial fanout failure retries the persisted
dispatch job with the same target job IDs. Ten total attempts use exponential retries starting at 2 seconds; completed
identities remain for 24 hours without count eviction and failed jobs remain inspectable.
Legacy handlers remain registered for pre-upgrade queued jobs; those older jobs are not repaired.
Other event types retain their current transports, including the dedicated directed-ask queue.

Completion notifications serialize a per-user/match existence check and insert in one database
transaction under an advisory lock, preventing duplicate stored notifications/SSE emissions
when a later recipient fails. Canonical karma remains idempotent. Existing graph counters remain
at-least-once effects and can increment on a partially interrupted handler retry. This change
does not promise exactly-once side effects or unbounded queue deduplication. The preexisting
database-completion-to-first-Redis-enqueue gap still requires operator recovery after a publish
failure; adding a transactional completion outbox is separate scope. No new schema is required.
Integration evidence must show karma, both notifications and the community trust edge for the
same match, including a demoted participant and independent notification redelivery.

**Rollout and rollback:** the additive migration is compatible with earlier binaries, but
earlier binaries have no directed privacy guards (`services/request-service/src/services/feed/basicFeedRanker.ts:171`).
Earlier consumers also do not subscribe to the new `karmyq-completion-*` queues
(`services/request-service/src/events/completionEvents.ts:20`). If they replace the new consumers
after dispatch, jobs retained in those queues wait until a forward deployment restores the new
subscribers. Karma and other completion effects can therefore be delayed by rollback; the old
shared-queue handlers do not drain these dedicated queues. Preserve Redis queues during recovery.
After the first directed row exists, image rollback must retain these guards or make affected
reads unavailable. Never clear `is_directed` to accommodate rollback. The maintainer must choose
a privacy-preserving rollback path before authorizing deployment. This ADR remains Accepted
until PR C deploys.
