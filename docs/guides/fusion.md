# Community Fusion

Fusion lets two Karmyq communities voluntarily merge into one. It is the mirror of fission — where fission splits a large community, fusion unites two communities that share values, trust, and mutual aid goals.

## Who Can Propose

Any admin of either community can initiate a fusion proposal, as long as neither community is in another active one. The proposal names the new merged community and optionally provides a rationale.

## The Fusion Flow

### Step 1: Proposal

Admin A opens **Stewardship → Fusion** on their community's page and clicks **Propose Fusion**. They enter:
- The target community ID
- The name for the merged community
- An optional rationale

### Step 2: Acceptance

Admin B sees the proposal in **Stewardship → Fusion** on their community's page. They can **Accept** (moving to discussion) or **Reject** it. Rejection closes the proposal.

### Step 3: Discussion

Once accepted, both communities are in the discussion phase. Either admin can open the community vote when ready.

### Step 4: Parallel Vote

Each community votes independently. Both communities must reach:
- **60% quorum** — at least 60% of active members must vote
- **60% approval** — at least 60% of weighted votes must be "yes"

Votes are weighted by each member's trust score in their own community. When both tallies pass, the proposal automatically advances to "approved," even before the closing date.

The vote stays open for seven days in both communities. The page shows the closing date and time on your own clock, and how
long is left. If both communities have not passed by then, the proposal is **rejected** and no later vote counts. Members
of both communities get a notice, and either admin can propose again.

### Step 5: Execution

Either admin can execute the approved fusion. A new merged community is created instantly.

## What Members See

- The badge (●) on **Fusion** appears whenever there is an active proposal
- When a vote closed without passing, **Stewardship → Fusion** says when, until a new proposal starts
- If a step fails, the page says so and keeps its buttons, so you can try again
- During voting, members see both their community's tally and the partner community's tally (read-only)
- After execution, a link to the merged community is shown

## What Gets Carried Over

A merged pair retains 70% of the sum of its present bond strength from both originals, even after later interactions. The merge uses the longer of each pair of community decay settings; zero karma decay counts as the longest. If the merge creates a config, its rules appear on the community page but the config stays out of the public list.

| Item | Treatment |
|------|----------|
| Members | All active members from both communities join the merged community |
| Trust edges | Copied with 0.70 carry factor (preserving relationship history) |
| Karma records | Fully copied from both communities |
| Who can join, and the member limit | Taken from the community that proposed the fusion. A merged community that starts over the limit keeps everyone, and nobody new gets in until there is room |
| Original communities | Archived with status='merged' — history remains accessible |

## Trust Carry Factor

Fusion carries trust at 0.70 — significantly higher than fission's 0.40 — because the merger is consensual. Members chose to come together, so their relational history should carry forward with high fidelity.

## Notifications

When voting opens, all members in both communities get an in-app notification with the closing time in Coordinated
Universal Time (UTC). When a vote closes without passing, they get another. Each links to that proposal in their own
community, and still opens it after a newer one starts.
