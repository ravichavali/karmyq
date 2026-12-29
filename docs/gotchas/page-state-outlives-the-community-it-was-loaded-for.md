# Page state outlives the community it was loaded for

`/communities/[id]` is one mounted page. Going from community A to B changes only the router's id, so every `useState`
in the page, its hook and its tabs keeps A's values until something replaces them. The same happens when another
browser tab signs in as someone else.

## What happened

Before Sprint 162 the page showed A's settings, figures and split under B's name until B's answers came, and kept them
if B's request failed. A save pressed in that window could write A's values to B. The tab's data was refetched only when
the tab or the role changed, so an admin of both who stayed on Stewardship never got B's figures. A reply for A that
arrived after B's replaced it. The section open in Stewardship lived in a component, so a remount lost it.

Keeping data by community and account was not enough either. Going from A to B and back to A gives the same pair again,
so a reply that the first stay on A had asked for counted as current on the second, and a value it left behind stopped
the tab from asking for a new one. And a panel closes while its save is on its way: the one opened in its place knew
nothing of it, so two saves of the same settings could write each other's old values back.

Clearing the state in an effect does not fix this. The effect runs after a render that already showed the old values,
and it does nothing about replies still on their way.

## What to do

- Store data with the visit it was loaded for: one stay on one community as one account, a new object each time the
  scope changes. Derive what to show by comparing visits while rendering, never by comparing ids. `apps/frontend/src/hooks/useCommunityData.ts` does this once for everything the page loads.
- Take the visit and a turn number before a request, and check both before its result, its error or its busy flag is
  written. The newest request wins, not the last to answer.
- Check the visit again before a save, against the scope the form's values came from.
- Give a component that holds form or vote state a `key` made of its scope, so a new scope starts it fresh.
- Run a write under `useExclusiveWrite` (`apps/frontend/src/lib/exclusiveWrites.ts`), whose lock belongs to the page and
  covers every surface that writes the same thing. If the panel is gone when the answer comes, return `UNSEEN` and call
  no refresh: the page reads the community again if it still shows it.
- Send only the fields that changed since the form was filled. A form with no loaded values has no controls.
- Send a change that returns a membership token through `changeMembership` (`apps/frontend/src/lib/session.ts`).
- Keep the tab and section in the URL (`apps/frontend/src/lib/communityTabs.ts`).

`apps/frontend/tests/regression/sprint-162-community-navigation.test.tsx` and `sprint-162-split-identity.test.tsx`
hold the cases: slow, failed and out-of-order replies, across a change of community, account and proposal, and a return
to the first one. `sprint-162-membership-token.test.ts` holds the token's.
