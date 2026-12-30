# Deck draft: a neighbor helps

**Status:** draft for review. Each caption below is checked against its screen from capture run 51719933003 at
`35a8b39` (`captures/`; scenes 1 to 10 and 12 are unchanged from run 51709754157) and against the code. Sprint 162 rechecked every caption against the final images and picked three for the public site
([record](../sprint-162/README.md)). The deck itself is not published anywhere.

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
| 3 | Community people tab, `j03-community-people` | Maya | Alder Street Neighbors is capped at 150 members, on purpose, so people still know each other. | "4 neighbours · room for 146 more" and "Capped at 150, on purpose — small enough that people still know each other." The cap is this community's Member Cap setting (10 to 150, scene 11); a merger carries every active member over without applying it (`fusionService.ts`), so the deck does not claim 150 as a hard limit for every community. |
| 4 | Maya's posted request, `j04b-request-posted` | Maya | Asking takes one sentence. | "Need a hand moving a couch on Saturday", asked by Maya Okafor in Alder Street Neighbors, with one line of detail. `j04-requests` shows Maya's home, because `/requests` only redirects to the dashboard; the suite no longer takes it, and the next capture run drops its images. |
| 5 | Dashboard feed, `j05-dashboard-feed` (desktop) | Sam | Maya's request reaches Sam on his home feed. | "Good to see you, Sam Rivera." and Maya's card "in Alder Street Neighbors": the couch request, its detail and "Offer to Help". The phone image stops at Maya's name, so this scene uses the desktop one. Not a ranking claim (ADR-066 cannot be shown by one small community), so the "good match" line is not captioned. |
| 6 | Request page before offering, `j06-request-offer` | Sam | Offering help is one step on the request itself. | The request with one "Offer to Help" button. Above it, the relationship panel: two dots and "No completed-help path is visible within 6 degrees." |
| 7 | Sam's Helping tab with the conversation open, `j07-coordination` (desktop) | Sam | Coordination happens in a private thread between the two people. | Sam's Helping tab, "In progress", the couch request "For Maya Okafor" with three messages ("Happy to help. Does 10am Saturday work?", Maya's reply, "See you then.") and "Mark Done". The messaging service refuses the thread to anyone but the two people (`messaging-service/src/routes/messages.ts`). The full-page phone image repeats the fixed header halfway down, so this scene uses the desktop one. |
| 8 | Request after completion, `j08b-request-completed` | Maya | When both confirm, the request reads Completed and Maya can rate how it went. | "Completed", "Sam Rivera helped with this ask", "Rate this exchange". Sprint 160's "both people earn karma" is not on this screen, and scene 9 shows only Sam's figure, so the deck says what Sam earned. The suite no longer takes Maya's dashboard after completion (`j08-dashboard-after-completion`) or after accepting (`j07b`): both showed only "You're caught up", and the next capture run drops their images. |
| 9 | Sam's profile with the private karma view on, `j09-profile-karma` | Sam | Helping Maya earned Sam karma. Only he can see it, and only because he chose to. | "Karma & Reputation — Private view - only you can see this", "Hide Karma", "75 Current Karma", "1 Recent Helps", and "Your karma fades with a 180-day half-life." The full page also shows Sam's fictional email and the profile graph; crop to the karma card. |
| 12 | What Karmyq remembers, `j12-memory` | Any member | After six months, the words of a finished exchange are anonymized; the record that it happened stays. | "Completed exchanges — after 6 months. The free text of a completed request … is anonymized, along with the conversation that went with it. Anonymized — aggregates kept." The image is full page. |

Scene 10 (how Maya is connected, `j10-connected`, `j10b-network`) is out of the main deck for now: the graph
review finds the ring and ego views fail the visual review ([graph-review.md](graph-review.md#recommendation-for-the-deck)).
`j10-connected` is full page and `j10b-network` is the visible screen; both are kept for the redesign sprint.

## Appendix: organizer controls

| # | Screen and capture id | Who | Caption | What the screen shows |
|---|---|---|---|---|
| 11 | Community settings, `j11-admin-decay` | Maya, organizer | Each community sets its own rules, from how many people it holds to how karma and trust work. | Stewardship, Settings: "Community Settings", "Member Cap 150", "Visibility Mode: Public", and closed sections for Request Types, Karma Mechanics, Trust Mechanics and Community Onboarding. The karma half-life sits inside the closed Karma Mechanics section (`ProfileTab.tsx`; default 180 days), so the Sprint 160 caption about it is not on this screen; scene 9 shows the 180 days to a member. Earlier runs opened Decisions because the `?tab=settings` link loses its section ([graph-review.md](graph-review.md#new-findings-only-what-the-audit-did-not-list), finding 7). |

## Before the captions are final

For each scene, with its committed image open:

1. Confirm the image's manifest line says `captured`, account `verified`, community `shown` where one is named.
2. Read the caption against the screen. Keep it only if the screen shows it; otherwise recaption from what is on
   screen or drop the scene, and say which in the PR's Review packet.
3. Check every name on screen is one of the fictional people, and nothing on screen is a code, token or real URL.
4. Pick the viewport the deck shows (phone first for the website story, desktop where the phone view hides the
   point), and check the image renders on GitHub.
