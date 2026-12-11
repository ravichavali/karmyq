# ADR-036: Private Feedback Model — Trust Without Rating Economies
**Nav group**: trust-reputation
**Nav order**: 20

**Date**: 2026-02-25
**Status**: Implemented (`ba634616`, 2026-02-25)
**Amended**: 2026-12-11 (Sprint 152): status reconciled with the code; evidence in the status line and in `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`
**Deciders**: Development Team

## In plain words

We decided that feedback ratings stay private. After a finished exchange you can give a rating of one to five stars. The rating feeds the trust score, which shapes what appears in your feed and how close people seem. The rating is never shown to anyone. You cannot see another member's ratings, and you cannot see your own average.

Why it matters: the record says public ratings make people chase the score. One bad review can hurt a person in a small community. Everyone drifts toward five stars. Private ratings let you be honest without fear of payback.

What it means for you: rate honestly. Nobody sees what you chose. You also cannot see why your feed shifts. The record admits this is less transparent and harder to debug. The record kept your karma, points for giving and getting help, public on your profile. It also kept the trust path badge, which shows whether someone is a direct connection, a second-degree connection or in your community. A later record, [ADR-082](ADR-082-reputation-disclosure-boundary.md), made your exact reputation numbers, karma included, visible only to you. It still lets Karmyq show how people are connected.

Does it still hold? The record is marked Implemented: ratings are private today. A later record, [ADR-037](ADR-037-multi-signal-trust-score.md), changed how the trust score is worked out. It still uses ratings, and it says the score is not shown as a number. [ADR-082](ADR-082-reputation-disclosure-boundary.md) ended the public karma, as described above. [ADR-100](ADR-100-skill-visibility-and-endorsements.md) also cites this record to keep ratings private.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-036 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-036-private-feedback-model.md)

### Context

After implementing the trust score formula (`50 + karma_contribution + feedback_contribution`), we needed a mechanism for users to submit quality feedback after a completed interaction. The `feedback.feedback` database table and `avg_feedback_score` field in `reputation.trust_scores` were already designed for this.

The key design question was: **should feedback ratings be visible to other users?**

#### The Social Gossip Problem

In human societies, peer reputation forms through quiet word-of-mouth — not public scorecards. When people whisper "she's reliable" or "he follows through," that reputation propagates through trust networks organically. No one publishes a leaderboard.

Public rating systems disrupt this natural dynamic in several ways:

**1. Performative behavior**: When ratings are visible, people optimize for the score rather than the interaction. The goal becomes "get 5 stars" rather than "be genuinely helpful." This distorts the signal we're trying to measure.

**2. Asymmetric power dynamics**: A negative public review can damage someone disproportionately — especially in small communities where the population is limited and reputation is everything. A helper who gives a bad experience once shouldn't carry a public 1-star for years.

**3. Rating chilling effect**: Users avoid giving honest negative feedback out of fear of retaliation ("I gave them 2 stars, now they'll give me 2 stars"). This compresses all feedback toward 5 stars, making the signal useless.

**4. Rating economy emerges**: Public scores create a secondary currency. Users start tracking their scores, comparing scores, and feeling anxiety around them. This is the Uber/Airbnb problem — the rating number becomes an identity artifact divorced from actual helpfulness.

**5. Gaming and reciprocal inflation**: When ratings affect visibility or status, communities develop implicit norms of reciprocal 5-star exchange that defeat the measurement purpose entirely.

### Decision

**Feedback ratings are private inputs to the trust score algorithm. They are never exposed via API or displayed in any UI.**

- Users submit a 1–5 star rating after each completed interaction
- The rating feeds into `avg_feedback_score` in the trust formula
- The trust score itself influences feed curation and trust distance filtering
- No user can ever see another user's rating or their own average feedback score
- The feedback endpoint (`POST /reputation/feedback`) is authenticated but the aggregated result is never returned to clients

The trust score (50–100) is surfaced in the trust path display, but it's presented as a holistic "trust distance" indicator — not decomposed into "this person's average rating is 3.7 stars."

### Analogy

Credit scores work the same way: lenders use them to make decisions, but individuals don't see each other's credit scores. This enables honest assessment without social comparison or anxiety.

### Consequences

#### Positive

- **Honest signal**: Users can rate honestly without fear of retaliation
- **Organic reputation**: Trust shifts feel natural, not punitive — you don't know why your feed changed
- **No rating anxiety**: Users aren't watching a number
- **No gaming**: No visible score to optimize, so behavior optimizes for the interaction instead
- **Simpler UI**: No rating display component or history view needed

#### Negative

- **Less transparent**: Users can't see why their feed weight is changing
- **Harder to debug**: If feedback data is affecting results incorrectly, users can't surface the issue
- **Some user expectation mismatch**: Users familiar with Uber/Airbnb may expect to see ratings

#### Neutral

- **Karma is still visible**: Public karma score and interaction count remain surfaced on profiles
- **Trust distance still shown**: The "trust path" badge (direct / 2nd degree / community) gives directional information without rating numbers

### Implementation

- `services/reputation-service/src/routes/reputation.ts` — `POST /reputation/feedback` (authenticated, no GET exposed); insert/query layer in `feedbackDb.ts`
- Frontend: the star picker appears inline after match completion (`UpcomingPanel.tsx`), silently submits, no confirmation of the rating value shown; `reputationService.submitFeedback()` is fire-and-forget (errors swallowed client-side)

### References

- ADR-035: Karma Allocation Strategy and Trust Score Abstraction
- ADR-011: Reputation Decay System
- `services/reputation-service/src/services/trustScoreStrategy.ts`
