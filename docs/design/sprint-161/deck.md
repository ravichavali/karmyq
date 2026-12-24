# Deck draft: a neighbor helps

**Status:** draft for review. Scenes, routes and caption claims are checked against the code at this branch;
captions are final only once the captured screens are committed to `captures/` and each claim is checked against
its screen. Sprint 162 verifies and polishes the deck and picks website assets. Not published anywhere.

One exchange between fictional neighbors in a fictional community, Alder Street Neighbors: Maya asks for a hand
moving a couch, Sam (new, invited by Maya) helps, and the deck ends on what Karmyq keeps and forgets. The
journey starts from the [Sprint 160 twelve-scene list](../../superpowers/research/2026-12-22-sprint-160-site-review.md#sprint-161-deck-one-demo-journey);
the changes below come from reading the code, and every image comes from the capture job
([README](README.md#how-the-captures-are-made)). Image names are `captures/images/<id>--<viewport>-<theme>.png`.

## The scenes

| # | Screen and capture id | Who | Caption to use | Checked against code |
|---|---|---|---|---|
| 1 | Invitation page, `j01-invite` | Sam, before signing up | You join a community through someone who already belongs. | Invitations belong to the inviter and a community (`social-graph-service/src/routes/invitations.ts`, generate and accept). The code is masked on screen. |
| 2 | First-run arrival, `j02-welcome` | Sam | Joining takes a minute and asks for no payment details. | Sign-up asks for name, email and password only (`auth-service/src/routes/auth.ts`, register). Whether "a minute" holds is for the screen to show; drop it if the arrival screen adds steps. |
| 3 | Community people tab, `j03-community-people` | Maya | A community holds 150 members at most. | `max_members` defaults to 150 and is refused above 150 (`community-service/src/routes/communities.ts`, create). Sprint 160's wording said "a new community"; the limit applies to every community created through this route. |
| 4 | Requests page and Maya's posted request, `j04-requests`, `j04b-request-posted` | Maya | Asking takes one sentence. | One sentence is enough: without a title, the server takes it from the first 80 characters of the description (`request-service/src/routes/requests.ts`, create). Show `j04b` (the posted request) if the empty requests page does not make the point. |
| 5 | Dashboard feed, `j05-dashboard-feed` | Sam | Maya's request reaches Sam on his home feed. | Recaptioned. Sprint 160's "reaches the people most likely to help" is a ranking claim (ADR-066) that one two-person community cannot demonstrate, so the deck does not make it. |
| 6 | Request page before offering, `j06-request-offer` | Sam | Offering help is one step on the request itself. | The request page's offer button creates the match (`apps/frontend/src/pages/requests/[id].tsx`, `createMatch`). The standalone offers page stays out (ADR-033). The screen also shows how Sam is connected to Maya before he offers; caption that only if it is legible. |
| 7 | Request page after acceptance, `j07-coordination` (also `j07b-dashboard-commitment`) | Maya | Coordination happens in a private thread between the two people. | Route corrected: `/matches/[id]` only redirects to the request page (`pages/matches/[id].tsx`). Match messages are refused to anyone but the two people (`messaging-service/src/routes/messages.ts`, `/match/:matchId`). |
| 8 | Dashboard and request after completion, `j08-dashboard-after-completion`, `j08b-request-completed` | Maya | Both people earn karma, the asker as well as the helper. Feedback stays private. | Both confirm completion (`PUT /matches/:id/complete`). In the local journey run Maya received 40 karma and Sam 75. "Feedback" is a private 1 to 5 rating (`reputation-service/src/routes/reputation.ts`, `POST /reputation/feedback`); say rating if the screen does. |
| 9 | Profile with the private karma view on, `j09-profile-karma` | Sam | Karma is visible only to you, and only if you choose. | "Show My Karma" sets `show_my_karma_to_me` (`pages/profile.tsx`, `PATCH /users/me/settings`); the card then reads "Private view - only you can see this". |
| 10 | How we're connected, and the network page, `j10-connected`, `j10b-network` | Maya | Trust paths show how you are connected to someone, not a score. | The ring and ego views draw disclosed relationships only, with no numbers (ADR-081, ADR-083). Include a graph here only if it passes [graph-review.md](graph-review.md); otherwise end the main deck at scene 9 and keep 10 for Sprint 162. |
| 12 | What Karmyq remembers, `j12-memory` | Any member | The words of old exchanges are forgotten after 180 days by default; the record of helping stays. | Completed-request and message windows default to 180 days (`request-service/src/routes/requests.ts`, retention defaults). |

## Appendix: organizer controls

| # | Screen and capture id | Who | Caption to use | Checked against code |
|---|---|---|---|---|
| 11 | Community admin, `j11-admin-decay` | Maya, organizer | Each community chooses how fast karma fades: by default it loses half its weight in 180 days. | `karma_decay_half_life_days` defaults to 180 and may be 0 (no decay) to 365 (`infrastructure/postgres/init.sql`, `community_configs`). "Six months by default" in Sprint 160's wording is the same number; use whichever the screen shows. |

## Before the captions are final

For each scene, with its committed image open:

1. Confirm the image's manifest line says `captured`, account `verified`, community `shown` where one is named.
2. Read the caption against the screen. Keep it only if the screen shows it; otherwise recaption from what is on
   screen or drop the scene, and say which in the PR's Review packet.
3. Check every name on screen is one of the fictional people, and nothing on screen is a code, token or real URL.
4. Pick the viewport the deck shows (phone first for the website story, desktop where the phone view hides the
   point), and check the image renders on GitHub.
