# ADR-058: Fusion Mechanism
**Nav group**: trust-reputation
**Nav order**: 200

**Status**: Implemented
**Amended**: 2026-12-11 (Sprint 152): plain words now name the open bug BUG-119 in `docs/BUGS.md`; the decision is unchanged
**Date**: 2026-05-27
**Deciders**: Ravi Chavali

## In plain words

We decided how two communities can merge into one. The record calls this fusion. It is the reverse of splitting a community, and both sides must agree at every step.

One admin proposes the merge. The admin of the other community accepts or rejects it. The two admins can talk it over. Then each community votes on its own. Each vote is weighted by trust. Each community needs at least 60% of its members to vote, and at least 60% of the weighted votes to be yes. If both pass, either admin runs the merge. The result is a new community with all members, and with the trust and karma from both originals. The two originals stay on record as merged. Trust between members carries over at 70% of its weight.

What it means for you: if your community is asked to merge, you get a vote. Neither community merges unless its own vote passes. If both pass, every active member moves to the new community, including members who voted no. If you are an admin, you can propose or accept, but your community's members decide.

Does it still hold? The record is marked Implemented. One part does not hold: the next interaction recomputes a carried bond and drops its 70% weight. Our bug list records this as BUG-119 in [BUGS.md](../BUGS.md). [ADR-102](ADR-102-live-membership-authorization.md), dated later, checks admin and member rights against current membership. It leaves the vote rules unchanged. No other later record changes it.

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
- Trust edges from both originals are copied with 0.70 carry factor (maintains normalization constraint: `user_id_a < user_id_b`).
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
- Auto-approval (status advances to `approved` when both tallies pass) eliminates the need for a polling background job.
