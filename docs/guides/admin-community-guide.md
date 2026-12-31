# Running a Community

## Community-owned items

The **Shared things** tab separates community property from members' personal items.
Active admins use **Add community item** and can edit, remove or change availability of
community property. Unavailable community items are hidden from ordinary members.
Members manage their own shared things through **My things**.

As a community founder, you shape the environment your members live in.

---

## Creating a Community

1. From your dashboard, click **Create Community**
2. Give it a name and description — be clear about who it's for
3. If you want a pre-configured starting point, choose a template — otherwise proceed to the trust model questionnaire
4. **Answer a few questions** about how your community thinks about trust and relationships — the system infers config parameters from your answers
5. Check the last page: it asks whether people can join right away or ask to join, and how many members you want. It starts from your template or answers (otherwise open, up to 150), and what you choose there counts. You can change the other settings too, or click "Skip & Create"
6. Publish

See [Setting Your Community's Trust Model](/docs/guides/community-trust-model) for a full explanation of each question and what it controls.

---

## The Community Page (warm four-tab model)

As of Sprint 89 ([ADR-068](/docs/concepts/adr-068-community-page-information-architecture)), the
community page opens as a *neighbourhood*, not a console — and **everyone, admins included, lands on
the warm Home tab**, not on a management view. A community is [a place you belong to](/docs/concepts/community-home),
and running it lives one altitude down.

| Tab | What's there | Visible to |
|-----|--------------|------------|
| **Home** (default) | The warm hero (with the Dunbar cap bar), the weekly **"this week in the neighbourhood" pulse**, and the open asks members can help with | Everyone |
| **People** | Members + their trust, and your community's norms | Everyone |
| **How we're connected** | The community trust graph | Members |
| **Stewardship** | Decisions, Split, Fusion (all members) + the admin **Steward requests** manager, **Settings**, and **Providers** (admins) | Members; admin tools gated within |

Group communities also see an **Activities** tab.

> **Where management moved.** The old `Requests`, `Settings`, and `Providers` admin tabs now live as
> sub-sections **inside Stewardship**. Everything below still works exactly as before — it's reached
> via *Stewardship → Steward requests / Settings / Providers* instead of its own top-level tab. Old
> deep links (`?tab=requests`, `?tab=settings`, …) redirect into the new model automatically, and open the section they
> name: `?tab=settings` opens Settings and `?tab=fission` opens Split. The address then reads
> `?tab=stewardship&section=settings`, so reloading, sharing the link and the browser's Back button all keep the section.

### The weekly pulse

Home replaces the old empty KPI tiles with an honest weekly summary: how many neighbours helped each
other, how many open asks are waiting (and how many are time-sensitive), and who recently joined.
Rows with nothing to report are hidden rather than shown as "0". The same numbers power the in-feed
activity card — there's one source of truth, so the pulse and the feed never disagree.

---

## People (Members + Norms)

The People tab consolidates member management and community norms in one place.

Use the **sub-toggle** at the top of the tab to switch between two views:

- **Members** — Browse all current members and manage roles (exact karma and trust scores stay private to each member, ADR-082)
- **Norms** — An accordion of your community's stated norms, values, and conduct expectations

This keeps community culture and membership in context with each other, since a community's norms define the expectations its members are held to.

### Role changes take effect immediately

Admin powers follow a person's **current** role in the community. If you change an admin to a member, or they leave or
are removed, their next admin action is refused, even if they never sign out. That covers editing tags or location,
fusion and split steps, trust-evolution settings, boosting or flagging requests, and linking provider collectives. Their
screen may still show admin controls for a while, but using one is refused. Karmyq checks the current role on every
admin action, so a newly promoted admin's actions are accepted at once.

### Leaving, removal and rejection

An active member can use **Leave community** on the community page. A sole admin must assign another admin first.
Someone who left can rejoin a public community immediately as an ordinary member, or request approval again for a
private community. Rejoining never restores their previous moderator or admin role.

Staff removal and join-request rejection are different: they block the membership. A removed or rejected person
cannot use self-service Join to return; Join asks them to have an admin lift the block. Staff cannot make someone a
member again without that person's own action. An admin can **lift the block**, and the person then rejoins
themselves: right away in an open community, or with a new request where joining needs approval. Someone who left rejoins
themselves; staff cannot restore them. Lifting a block is an admin action through the API; there is no button for it
yet.

### Approving and rejecting join requests

Where joining needs approval, join requests appear under **Pending Requests** on the People tab. Moderators and admins can
**Approve** or **Reject** them. Approving makes the applicant an ordinary member, whatever role their old record
carried. Approval counts toward the member cap, so it is refused when the community is full. Rejecting blocks the
request; the applicant can rejoin only after an admin lifts the block.

### Invitations from members

Any active member can invite people, and an accepted invitation admits the person at once, even where
joining needs approval. Staff approval is not part of it. The member cap and blocks still apply: an invitation never admits anyone into
a full community, and it never lifts a block. It also only works while the member who sent it is still active in
your community.

Only someone who is an active member of your community right now can create an invitation for it. A person who
left, was removed or is still waiting for approval cannot, whatever role their sign-in still shows, and neither can
someone who belongs only to other communities. A full community can still hand out invitations, but each one admits
someone only if there is room when they accept it.

**People always join through their own action.** Staff cannot add someone to a community directly. Ask the person
to accept an invitation from a member, or to send a join request you can approve. The old "add member" request now
answers that it has been retired, and it adds no one.

Someone whose join request is still pending becomes an ordinary member as soon as they accept a member's invitation.
Any join-request notification you already received about them can then be out of date. Check the People tab before
acting on it.

Every other change is an admin power: removing a member, lifting a block, and changing someone's role. The community
always keeps at least one admin, so the last admin cannot be demoted or removed.

The member count on the community page always equals the number of active members. The database keeps it, so every
join, approval, removal and departure updates it. Joining, approval, accepting an invitation and re-creating an
existing community all check the cap at the moment they admit the person, so two of them can never take the last free
place at once. Merging two communities can still go over it.

---

## Stewardship → Decisions

Active members can nominate an eligible active member for Moderator or Admin. Open the eligible member's
**Nominate** control, choose an available higher role, and submit. An existing admin has no higher role here;
a moderator can be nominated only for Admin. If there are fewer than three other active members, nomination
controls are unavailable.

Each nomination fixes its voter list when it opens, excluding the nominee. Every voter has one equal vote.
The required number is **20% of those voters, rounded up, with a minimum of three**: 10 voters need 3 votes,
50 need 10, and 149 need 30. Submitting a nomination does not cast a vote. Eligible members can then select
**Ratify**; the screen shows both the live count and the fixed requirement.

Later arrivals cannot vote on that nomination. Votes stop counting when their members leave or become inactive, but
the target does not shrink. An original voter's existing vote counts again when they rejoin. For a removed or
rejected voter, an admin first lifts the block, and the vote counts again once that person rejoins.

When enough previous votes are restored to meet quorum, a prior active voter sees **Finalize decision**.
Select it to recheck the decision and grant the role if the nominee still qualifies. It does not add a second vote.

Karmyq rechecks the nominee's active membership and eligibility before granting the role. A stale screen can
therefore be refused; its inline message explains the refusal and the decision refreshes. If the nominee is not
eligible, the screen explains that the nomination cannot be finalized. If an overlapping membership change asks you
to retry, refresh and try again. An already completed nomination stays closed.

The nominator can select **Withdraw nomination**, and the nominee can select **Decline**. Both ask for confirmation,
close the nomination and preserve its ballot history. Every pending nomination also closes 30 days after it was
created. Expired decisions leave the open list, so a new nomination can be opened for that member and role.

Pending nominations from the old fixed-quorum system closed at the earlier upgrade and had to be resubmitted; granted
roles remained. In the demo, the simulation does not cast these votes, so a community with many personas may have too
few human voters to reach its target. That limitation is accepted; simulation governance stays off.

## Stewardship → Steward requests (Requests + Insights + Admin Actions)

The **Steward requests** sub-section of Stewardship is the primary tool for admins who play an active
role in matching and facilitation.

### Summary Cards

At the top of the Requests tab, summary cards give you a snapshot of community health:
- Open requests (waiting for help)
- In-progress matches (active exchanges)
- Completed exchanges this week

### Browsing Requests

Below the summary, you can browse all requests in your community:
- Filter by status: Open, Pending, Matched, Completed
- See who requested, what they need, and when

### Admin Actions

Each request card in the admin view has three additional actions that regular members don't see:

**Boost** (⚡)
Boosts a request's visibility in the feed for 48 hours. Boosted requests show a ⚡ badge and receive a +0.3 increase to their feed score, making them more likely to surface for potential helpers. Use boost for requests that have been waiting a long time or come from vulnerable members.

**Mark Urgent**
Flags a request as community-urgent priority. Urgent requests are visually distinguished and sorted higher. Use this sparingly — if everything is urgent, nothing is.

**Propose a Match**
Allows you to connect a specific member to a request. When you propose a match:
1. Select the member you think can help
2. Confirm the proposal
3. A real match record is created in the system with `proposed` status
4. The proposed member sees the request appear in their Helping tab under **"Needs Your Response"**
5. They can accept or decline — it's always their choice

This is the key tool for high-touch facilitation. It doesn't force anyone into anything; it surfaces the opportunity where the proposed helper will see it.

### Exporting community data

The **Export Data** panel offers three downloads, each as JSON or CSV. Only a current, active admin of the
community can download them. Karmyq checks your membership at the moment you click, so a former admin, an admin
of a different community, or a regular member gets "Only community admins can export data".

**Full Export** is the community's record:
- The community itself (name, description, access type, size, creation date)
- The full member roster, including members who have left, with names, emails, roles, statuses and join dates
- The community's requests and their matches
- Norms, with how many members have approved each
- Community settings (request, offer, message and notification lifetimes, karma half-life in days, activity types)

The CSV version of the full export contains the member roster only. Use JSON for everything else. In CSV files,
text that begins with `=`, `+`, `-` or `@` starts with an apostrophe, so a spreadsheet shows it as text instead of
running it as a formula.

**Members** is the roster alone: Name, Email, Role, Status, Joined Date.

**Activity** has one row per active member, sorted by name:

| Column | What it counts |
|---|---|
| Helps Given | Completed exchanges where the member was the helper |
| Helps Received | Completed exchanges on the member's own requests |
| Requests Created | Requests the member posted |
| Requests Completed | The member's own requests that reached completed |

Every request count covers only requests shared with this community. A request shared with two communities appears
in both communities' exports. Private requests directed at one person or community never appear in any export.

No export shows an individual member's karma or trust score. The full export includes a community reputation
summary (members who earned karma, number of karma transactions, total points) only when at least five members have
earned karma. With fewer, the totals could be traced back to individuals, so the summary is left out.

---

## Acting as a Connector

Admins don't just maintain a community — you connect people. These two tools are your primary instruments for active facilitation.

### Spotlight a Request (Boost)

Click the ⚡ Boost button on any open request in Stewardship → Steward requests. The request rises in member feeds with a "Community Pick" badge for 48 hours. Use this for requests that need urgent community attention — a member in a difficult situation, a time-sensitive need, or a request that's been waiting too long.

### Suggest a Helper (Propose a Match)

Click **Propose a Match** on any open request. Select a community member from the picker. They'll see "Suggested by your community admin" in their Helping tab and can Accept or Decline the suggestion. You're surfacing the opportunity — the decision stays with them. If the request stops being open before you propose, you see "This request is no longer open".

### When to Use Each

**Boost** = surface the need. You want more people to see this request and self-select to help.

**Propose** = connect the people. You have a specific person in mind and want to make a direct introduction.

These tools work best when used with intention. Boosting everything dilutes the signal. Proposing works because it's personal — use it when you have a genuine reason to think a specific person is the right fit.

---

## Stewardship → Providers

Browse the service providers who have listed themselves in your community. Useful for recommending vetted providers to members who post service requests.

---

## Stewardship → Settings (Community Settings + Trust Configuration)

The **Settings** sub-section of Stewardship consolidates all community configuration in one place — previously a separate top-level tab.

### Location & Discovery

Set your community's geographic coordinates and interest tags. These control how your community appears on the [community discovery page](/docs/guides/finding-communities):
- **Location** — latitude/longitude used for distance sorting in geography mode
- **Tags** — interest chips members can filter by (stored lowercase, e.g., `tool-sharing`, `elderly-care`)

### Community Configuration

Access the trust model questionnaire and all configuration parameters:

**Revisiting Your Trust Model**

As your community matures, you can revisit the questionnaire at any time:
1. Open your community → **Stewardship → Settings**
2. Click **Revisit trust model**
3. Answer the questions reflecting your community as it is now
4. Review the diff: see exactly which fields would change, with current and proposed values
5. Apply all changes, apply only selected fields, or discard

### Copying another community's configuration

On the **Thriving Communities** page (`/communities/configs/public`) you can copy a configuration that works well elsewhere into a community you founded.

- **Which community you can copy into:** one you founded and are still an active member of.
- **Which community you can copy from:** any on the page whose configuration is public. **Hybrid** ones are listed too,
  but only their active members can copy them. **Members-only** ones are not listed, so you can't choose one here, even
  one you belong to.
- **What a copy replaces:** your karma and trust settings and your visibility setting. Request types are copied unless
  you turn that off. Feed weights and provider settings stay as they are.
- **What a copy leaves alone:** who can find or join your community, and how many members it takes. You choose those
  yourself in Settings.

If a copy is refused, the page says why and nothing in your community changes.

### Request Types

Choose which types your community supports. Enable or disable:
- General Help, Rides, Services, Events, Borrowing

**Enforcement:** When you configure enabled request types, the platform enforces them. Members who try to post a request type not on your list will receive a clear error. Communities with no configured types accept all types — enforcement is opt-in.

For each enabled type, set a **karma multiplier** — how much karma helpers earn relative to the base pool. A multiplier of `1.5` means helpers earn 50% more karma for that type than usual. Use multipliers to signal which kinds of help your community values most (e.g., set a higher multiplier for rides or childcare to incentivize underserved needs).

**Custom types:** New request types are platform-wide, so **platform admins** create and publish them in the
**Schema Manager**. As a community admin you enable any published type here, alongside the built-in ones. If your
community needs a type that doesn't exist yet, ask a platform admin.

**Two admin roles.** Running a community makes you its **community admin**: you govern its members, settings and
request types. A **platform admin** is a separate role, granted by an operator, that manages what every community
shares: the request-type catalog and the trust questionnaire's questions. Being an admin of a community, including
one you created, gives no platform powers, and a platform admin gets no powers inside your community (ADR-105).
The Schema Manager links appear only for platform admins.

### Karma Mechanics

- **Split (helper/requestor):** How karma is divided between helpers and people who ask
- **Karma multipliers by request type:** Applied automatically when a match completes — the base karma pool is scaled by the multiplier for that request type before distribution
- **Karma half-life and bond fade time:** Live admins can set both in Community Settings. Karma 0 means no decay; bond fade time is 30–365 days.

**Advanced → Data Retention** holds the lifetimes of requests, offers, notifications and messages. Completed matches and
sign-in sessions have no such setting, so there are no fields for them.

### Trust Mechanics

- **Depth vs. breadth:** Whether trust comes from repeated interactions with few people or many interactions across the community

### Membership

- **Who can join:** Open, where anyone joins right away, or Approval required, where people ask and an admin or
  moderator decides. New communities start open.
- **Maximum members:** From 1 to 150 (150 to start with). When you lower it below your current size, nobody is removed,
  and nobody new gets in until there is room.
- **Visibility:** Public, Members Only, or Hybrid. It decides whether your settings are listed on Thriving Communities
  and who can copy them.

Only the founder changes these, under **Stewardship → Settings**, and only while they are still a member. A change
applies to the next person who joins, whichever way they come in. If you switch from Approval required to Open, requests
already waiting still need an answer. Your community's settings are visible to its members only.

---

## Community Trust Score

Your community has a trust score (0–100). Members see it as a "★ N% trust" badge on that community's chip in the **Your Communities** strip at the top of the discovery page, once the community has at least five active members. It is a community aggregate, so it is shown only to members: communities you have not joined, and communities too small for the number to stay anonymous, show no badge (ADR-082). It reflects the quality and depth of exchanges in your community — not just how many members you have. Communities with consistent, well-reviewed exchanges build higher trust scores over time.

The score is calculated from member trust signals and updated periodically. You cannot set it manually; it reflects what actually happens in your community.

---

## Setting the Right Culture

**Participate yourself.** Founders who actively help build trust and model the behavior they want to see.

**Welcome new members.** A short personal message to someone who just joined goes a long way.

**Use admin tools judiciously.** Boosting every request or marking everything urgent dilutes the signal. Reserve these tools for requests that genuinely need a nudge.

**Handle problems early.** Address issues before they affect the community's trust in each other.
