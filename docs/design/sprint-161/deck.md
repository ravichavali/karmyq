# Deck draft: a neighbor helps

**Status:** draft for review. Each caption below is checked against its screen from capture run 51680528001 at
`202549b3` (`captures/`) and against the code. Five scenes (4, 5, 7, 11 and the karma figure in 9) are retaken in the
next run: a page tour covered the dashboard, and three screens were on the wrong route or cut at the fold. Sprint 162 verifies and polishes the deck and picks website assets. Not published anywhere.

One exchange between fictional neighbors in a fictional community, Alder Street Neighbors: Maya asks for a hand
moving a couch, Sam (new, invited by Maya) helps, and the deck ends on what Karmyq keeps and forgets. The
journey starts from the [Sprint 160 twelve-scene list](../../superpowers/research/2026-12-22-sprint-160-site-review.md#sprint-161-deck-one-demo-journey);
the changes below come from reading the code, and every image comes from the capture job
([README](README.md#how-the-captures-are-made)). Image names are `captures/images/<id>--<viewport>-<theme>.png`.

## The scenes

Image names are `captures/images/<id>--<viewport>-light.png`. The phone image is the deck's default.

| # | Screen and capture id | Who | Caption | What the screen shows |
|---|---|---|---|---|
| 1 | Invitation page, `j01-invite` | Sam, before signing up | Maya invites Sam, so he joins through someone who already belongs. | "Maya Okafor invited you to join Alder Street Neighbors … You'll arrive in Alder Street Neighbors with Maya Okafor at your side." The form asks for a name, an email and a password. No code is visible. |
| 2 | First-run arrival, `j02-welcome` | Sam | Joining asks for a name, an email and a password, and then shows you your neighbours. | "Welcome to Alder Street Neighbors", the arrival graph with Ana, Theo and Maya, and "These are your new neighbours. Bonds form through the help you give and receive." Sprint 160's "takes a minute" is dropped: nothing on screen measures it. |
| 3 | Community people tab, `j03-community-people` | Maya | A community stays small on purpose: 150 members at most. | "4 neighbours · room for 146 more" and "Capped at 150, on purpose — small enough that people still know each other." |
| 4 | Maya's posted request, `j04b-request-posted` | Maya | Asking takes one sentence. | "Need a hand moving a couch on Saturday", asked by Maya Okafor in Alder Street Neighbors, with one line of detail. `j04-requests` is retaken: the requests tour covered it. |
| 5 | Dashboard feed, `j05-dashboard-feed` | Sam | Maya's request reaches Sam on his home feed. | Retake: the feed tour ("Your Feed, 1 of 7") covered the screen. Not a ranking claim (ADR-066 cannot be shown by one small community). |
| 6 | Request page before offering, `j06-request-offer` | Sam | Offering help is one step on the request itself. | The request with one "Offer to Help" button. Above it, the relationship panel: two dots and "No completed-help path is visible within 6 degrees." |
| 7 | Sam's Helping tab with the conversation open, `j07-coordination` | Sam | Coordination happens in a private thread between the two people. | Retake: the first run captured the request page, which has no thread. The conversation is on the helper's Helping tab (`CommitmentsTab`), and the messaging service refuses it to anyone but the two people (`messaging-service/src/routes/messages.ts`). |
| 8 | Request after completion, `j08b-request-completed` | Maya | When both confirm, the request reads Completed and Maya can rate how it went. | "Completed", "Sam Rivera helped with this ask", "Rate this exchange". Sprint 160's "both people earn karma" is true in the local run (Maya 40, Sam 75) but not on this screen, so it moves to scene 9 if the retake shows Sam's figure. `j08-dashboard-after-completion` is retaken (feed tour). |
| 9 | Sam's profile with the private karma view on, `j09-profile-karma` | Sam | Karma is visible only to you, and only if you choose. | "Karma & Reputation — Private view - only you can see this" with a "Hide Karma" button. The retake is full page, to show the figure itself. |
| 12 | What Karmyq remembers, `j12-memory` | Any member | After six months, the words of a finished exchange are anonymized; the record that it happened stays. | "Completed exchanges — after 6 months. The free text of a completed request … is anonymized, along with the conversation that went with it. Anonymized — aggregates kept." The retake is full page. |

Scene 10 (how Maya is connected, `j10-connected`, `j10b-network`) is out of the main deck for now: the graph
review finds the ring and ego views fail the visual review ([graph-review.md](graph-review.md#recommendation-for-the-deck)).
It is retaken full page so the redesign sprint has it.

## Appendix: organizer controls

| # | Screen and capture id | Who | Caption | What the screen shows |
|---|---|---|---|---|
| 11 | Community settings, `j11-admin-decay` | Maya, organizer | Each community chooses how fast karma fades: by default it loses half its weight in 180 days. | Retake: `/communities/:id/admin` only redirects to the community page, so the first run shows its top. The settings are under Stewardship (`?tab=settings`), which shows the karma half-life (`ProfileTab.tsx`; default 180 days, 0 to 365, `community_configs`). |

## Before the captions are final

For each scene, with its committed image open:

1. Confirm the image's manifest line says `captured`, account `verified`, community `shown` where one is named.
2. Read the caption against the screen. Keep it only if the screen shows it; otherwise recaption from what is on
   screen or drop the scene, and say which in the PR's Review packet.
3. Check every name on screen is one of the fictional people, and nothing on screen is a code, token or real URL.
4. Pick the viewport the deck shows (phone first for the website story, desktop where the phone view hides the
   point), and check the image renders on GitHub.
