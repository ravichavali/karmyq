# ADR-058: Fusion Mechanism
**Nav group**: trust-reputation
**Nav order**: 200

**Status**: Implemented
**Amended**: 2026-12-11 (Sprint 152): plain words noted the then-open bond carry bug in `docs/BUGS.md`; the decision is unchanged
**Amended**: 2026-12-16 (Sprint 155): ADR-112 sums each pair’s present strength before applying 70%, and preserves the carried contribution during future interactions. Earlier fusions are not repaired.
**Amended**: 2026-12-31 (Sprint 163): the vote closes seven days after it opens. A merge that has not passed in both communities by then is rejected.
**Date**: 2026-05-27
**Deciders**: Ravi Chavali

## In plain words

We decided how two communities can merge into one. The record calls this fusion. It is the reverse of splitting a community, and both sides must agree at every step.

One admin proposes the merge. The admin of the other community accepts or rejects it. The two admins can talk it over. Then each community votes on its own. Each vote is weighted by trust. Each community needs at least 60% of its members to vote, and at least 60% of the weighted votes to be yes. The vote stays open for seven days. If both have not passed by then, the merge is rejected, and a new one can be proposed. If both pass, either admin runs the merge. The result is a new community with all members, and with the trust and karma from both originals. The two originals stay on record as merged. Each pair carries 70% of the sum of its present bond strength; later interactions preserve that contribution.

What it means for you: if your community is asked to merge, you get a vote. Neither community merges unless its own vote passes. If both pass, every active member moves to the new community, including members who voted no. If you are an admin, you can propose or accept, but your community's members decide.

Does it still hold? Yes. Sprint 163 made the vote's closing date count, and Sprint 155 brought the changes in [ADR-112](ADR-112-community-decay-settings.md). ADR-112 sums each pair’s present strength before applying 70%, and preserves the carried contribution during future interactions. Earlier fusions are not repaired.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-058 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-058-fusion-mechanism.md)

### Context

Fission (ADR-057) allows a community to split into two. Fusion is the symmetric inverse — two communities voluntarily merge into one. Both mechanisms complete the community lifecycle toolkit in the v10.0 Trust Network arc.

### Decision

Fusion is bilateral and consensual at every step:

1. **Proposal**: Admin A initiates, naming the merged community and providing a rationale.
2. **Acceptance**: Admin B accepts or rejects the proposal.
3. **Discussion**: Both admins can discuss before opening the vote.
4. **Parallel vote**: Each community votes independently; both must pass 60% quorum + 60% approval (trust-weighted).
5. **Execution**: Either admin executes. A new merged community is created with all members, trust, and karma from both originals.

On execution:
- All active members are added to the merged community.
- One edge is written per normalized pair. It stores 70% of summed present weight as both raw and carried weight, uses the higher stability, and starts fading at the merge.
- Karma records from both communities are copied into the merged community.
- Original communities receive `status='merged'`.
- Two `fusion_origin` community_links are created: (merged↔A) and (merged↔B).

### Trust Carry Factor (0.70)

Fission uses 0.40 — low, because the split severs relationships. Fusion uses 0.70 — higher, because the merge is consensual and the member base is actively choosing to come together. Trust history should be preserved with high fidelity.

### Database Schema

Two new tables in the `communities` schema:

- `fusion_proposals` — lifecycle record for each proposal (status: `pending_acceptance → discussion → voting → approved → executed | rejected`)
- `fusion_votes` — per-member, per-community votes with prestige weighting

The `community_links.link_type` CHECK constraint is extended to include `'fusion_origin'`.

### Rationale

- Bilateral consent ensures no community is absorbed against its will.
- Parallel votes preserve each community's democratic sovereignty.
- New merged community (rather than absorption) is symmetric with fission and avoids privileging one community's identity over the other.
- Trust and karma inheritance reduces the activation energy for fusion, making it a viable governance tool rather than a last resort.
- Auto-approval: the status advances to `approved` in the transaction of the vote that makes both tallies pass.

### Amendment, Sprint 163 (BUG-153): the vote ends on its date

The rule is the one in [ADR-057](ADR-057-fission-mechanism.md): seven days by the database's clock, then `rejected` unless
both communities passed. Accepting, declining, opening the vote, voting and merging each run in one transaction that holds
both communities' rows in id order, then the proposal's, so two votes can't each miss the other and a merge can't cross a
vote. Closing publishes `fusion_vote_closed` once, to both communities. A proposal that the other admin declined never had a
vote and has no closing date.
