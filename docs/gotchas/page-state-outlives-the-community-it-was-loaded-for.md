# Page state outlives the community it was loaded for

`/communities/[id]` is one mounted page. Going from community A to B changes only the router's id, so every `useState`
in the page, its hook and its tabs keeps A's values until something replaces them. The same happens when another
browser tab signs in as someone else.

## What happened

Before Sprint 162 the page showed A's settings, figures and split under B's name until B's answers came, and kept them
if B's request failed. A save pressed in that window could write A's values to B. The tab's data was refetched only when
the tab or the role changed, so an admin of both who stayed on Stewardship never got B's figures. A reply for A that
arrived after B's replaced it. The section open in Stewardship lived in a component, so a remount lost it.

Clearing the state in an effect does not fix this. The effect runs after a render that already showed the old values,
and it does nothing about replies still on their way.

## What to do

- Store data with the scope it was loaded for (community and account), and derive what to show by comparing scopes
  while rendering. `apps/frontend/src/hooks/useCommunityData.ts` does this once for everything the page loads.
- Take the scope and a turn number before a request, and check both before its result, its error or its busy flag is
  written. The newest request wins, not the last to answer.
- Check the scope again before a save, against the scope the form's values came from.
- Give a component that holds form or vote state a `key` made of its scope, so a new scope starts it fresh.
- Keep the tab and section in the URL (`apps/frontend/src/lib/communityTabs.ts`).

`apps/frontend/tests/regression/sprint-162-community-navigation.test.tsx` and `sprint-162-split-identity.test.tsx`
hold the cases: slow, failed and out-of-order replies, across a change of community, account and proposal.
