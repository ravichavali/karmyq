Sprint 153 ([ADR-111](../adr/ADR-111-member-data-disclosure.md)) put every response that carries people-level
community data behind one shared module, `@karmyq/shared/privacy/person-fields`. Each row type (member, norm,
graph node, path node, trust card, request card and the rest) has an allowlist per audience. A row is projected for
the caller's audiences and anything not listed is dropped. An unknown row type gives an empty row, and no valid audience means the non-member list, the narrowest.

Three rules follow, and each has a failing test behind it:

1. **Audience comes from live data.** Read the caller's role and status from `communities.members` (the
   `getLiveRole` helpers or an equal live query), never from the JWT `communities` claim. A member who left, or an
   admin who was demoted, keeps that claim until the token expires.
2. **Paths and trust cards need a context.** request-service places the viewer in a match or offer, a readable open
   request, or a provider profile first, then calls social-graph's internal routes with the viewer named. No member
   token reaches those routes. Anything outside a context gets the same no-path answer as a pair with no path, so a
   denial cannot be told apart from an empty result.
3. **A new field is hidden by default.** Adding a column to a people query does not publish it. Add it to the
   allowlist for the audiences that should see it, and to the row's sample response in
   `tests/fixtures/reputation-disclosure-inventory.json`.

**Adding a people-data route:** register it in `services/registry.json` and give it an inventory entry that names
its allowlist. `tests/regression/reputation-disclosure-gate.test.ts` fails when a GET route under a people-data root
has no entry, or when an entry's allowlist is not used in the service's source.

Sprint 158 emergency enrollment illustrates the boundary: a member's own credential/envelope can be returned to
that member, while an admin list of pending members or key holders is people data. Add the emergency root to the
gate's `PEOPLE_DATA_ROOTS`, return counts/caller-own readiness by default, and inventory any admin person rows
before exposing them. Otherwise the new route can fall outside a root the gate recognizes.

**Proving what a read sends (PR review round 2):** a projection call in the handler is not proof; the handler can
still return the original row. Each inventoried read also has a service test titled `R4 response: GET <path>` (one
per entry in the inventory's `response_cases`) that calls the real route over rows carrying extra columns and checks
the body with `responseOutsideAllowlists` from `tests/regression/helpers/r4-response.ts`, naming the viewer. The gate
fails a read with no such title; the helper fails a titled test that checks nothing, a check run in a test titled for
another read, a field outside the viewer's audiences, and another person's `self`-only field. A route registered in a
loop compares its registered routes with the inventory at runtime (`inventoryRoutesBoundTo`). The check is not
positional (a field one listed row type permits passes in any object of the response); member reads also run as a
plain member.

**Making the proof cover every output (PR review round 3):** an empty list proves nothing about what the route sends
there, so `responseOutsideAllowlists` fails on every empty array in the body unless the test names its full path in
`allowEmpty`. A people-data object that may be null or absent is not caught that way, so the test asserts it. A response test therefore seeds each people-data output its read builds (the home view's decisions and
both responder-ask lists, every network list, both memory lists) and asserts each is present. A skipped, focused or
todo test keeps its title and call in the source, so the gate fails a contract test that uses `.skip`, `.only`,
`.todo`, `.failing`, `xit`, `xtest`, `xdescribe`, `fit` or `fdescribe`, and the helper fails a contract test file, at its end,
when a response test the inventory requires of it did not run its check. A run narrowed by `-t` (read from Jest's
runner state, so it holds in every worker) is not held to that. A proof check fails closed (narrow check after
round 3): when it lacks an input it needs to decide (Jest's test file path or test name, or a path inside the repo),
it throws rather than passing, and a red case supplies the missing input.

**Describing where people data shows:** a user guide names only the places a connection path is sent (an open
request in the feed, a match or provider offer between the two, a provider's page) and says what each screen shows: a
badge on the feed's request card and on a provider's page; a "How you're connected" panel on the page of someone
else's request the viewer can offer on (`viewer_relation === 'can_offer'`, never the requester's own page), the offer
form, a proposed match on the requester's open request and a pending provider offer; and a Trust Card from a match
on the Commitments tab. When no path is found the panel says so (the service's no-path summary). It shows nothing when
the route returns no context (204: the viewer's own request, a directed request, or a match or offer whose helper or
provider no longer reaches the request, which request-service checks against current membership, not the match's age),
refuses (403, 404) or fails with another 4xx; it shows the unavailable note on a 5xx or a network failure. "No context"
is not "no connection". Read each screen's mount condition before describing it: "always" is a claim about every viewer and state. A badge needs a path to be
found, and it also stays hidden when the path can't be loaded, so no page may read a missing badge as no connection. The dibs suggestion never shows a path or a trust score. `tests/regression/sprint-153-trust-guide-claims.test.ts`
reads every guide and concept page by sentence and fails a page that says otherwise.

**Changing who may read something:** the root integration suite runs only on a pull request, so an old test that
expects the wider audience fails there, not on push. Search `tests/integration/` for the route before you push. A new
`@karmyq/shared` subpath whose name differs from its file also needs an entry in the root Jest configs;
`tests/regression/sprint-153-shared-export-mapping.test.ts` fails until it has one.
