# Running a Community

## Community-owned items

Open **Shared things** and choose **Add community item** to catalog community property.
Active admins can add, edit, delete and mark these items unavailable. Available items are
visible to active members; unavailable items are visible only to active admins. Items remain
community property if the member who created them leaves or their account is deleted.
The **Shared by members** section contains members' personal items, which only their owners manage.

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

## Community Configuration

Access configuration from the **Config** tab in your community (founder only).

The trust model questionnaire pre-fills all parameters when you create the community. You can always edit individual values directly in the config editor for fine-grained control.

### Revisiting Your Trust Model

As your community matures, the answers that made sense at the start may no longer fit. You can revisit the questionnaire at any time:

1. Open your community → **Config** tab
2. Click **Revisit trust model**
3. Answer the questions reflecting your community as it is now
4. Review the diff: see exactly which fields would change, with current and proposed values
5. Apply all changes, apply only selected fields, or discard

This makes it easy to evolve your trust model gradually without touching every setting.

---

### Request Types

Choose which types your community supports. Enable or disable:
- 🤝 General Help, 🚗 Rides, 🔧 Services, 📅 Events, 📦 Borrowing

For each enabled type, set a **karma multiplier** — how much karma helpers earn. Use multipliers to signal which kinds of help your community values most.

**Custom types:** If your community has specific needs (dog walking, language exchange), ask a **platform admin**.
Request types are shared by every community, so platform admins create and publish them in the Schema Manager. Once
a type is published, you enable it here like a built-in one. Community admins don't see the Schema Manager links
(Sprint 141, ADR-105).

### Karma Mechanics

- **Split (helper/requestor):** How karma is divided between helpers and people who ask
- **Karma half-life and bond fade time:** Live admins can set both in Community Settings. Karma 0 means no decay; bond fade time is 30–365 days.

### Trust Mechanics

- **Depth vs. breadth:** Whether trust comes from repeated interactions with few people or many interactions across the community

### Membership

- **Who can join:** Open, where anyone joins right away, or Approval required, where an admin or moderator approves each
  request
- **Maximum members:** From 1 to 150 (150 to start with). Lowering it removes nobody.
- **Visibility:** Public, Members Only, or Hybrid

Only the founder changes these.

---

## Admin: Browsing Requests

From the **Requests** tab (admins only), you can browse all requests in your community:

- Filter by status: Open, Pending, Matched, Completed
- See who requested, what they need, and when
- Useful for high-touch communities where admins play an active matchmaking role — spotting needs and connecting requestors with potential helpers

---

## Member Privacy: Who Sees Emails and Pending Requests

**Only active members see the member list.** Someone who has not joined, or who has left, sees the community's
description, counts and norms, but not who is in it. Who invited a member is shown to that member and to the
community's admins; the person who sent the invitation sees it in their own invitations list.

Member email addresses are visible to **community admins only**. On the People tab, admins see every
member's email in an Email column; moderators and members see names and roles, and no Email column. Pending join
requests, and the message someone wrote when asking to join, are visible to admins and moderators (who
can approve them) and to the person who asked, including after the request is approved. Karmyq checks your role when you open the page, so a
member who was just promoted or demoted sees the right view straight away.

**Your "my communities" list is yours alone.** It always shows *your* memberships and roles, taken from
your sign-in, and nobody — admins included — can load another person's list. (Before Sprint 140, a signed-in
user could load another member's list, roles included, by naming them; that is closed.) Other surfaces still
show what they always did: for example, the relationship context shows the names of the communities the people
around you belong to, without their roles.

**Trust questions.** The questionnaire's questions and choices are shared by every community, so only a **platform
admin** can edit them, on the **Admin → Trust Questions** page. Your community still answers the questionnaire, and
you can revisit your answers at any time. (Until Sprint 141, any community admin could open that page and edit the
shared questions. Sprint 140 fixed the page's earlier error.)

**Two admin roles.** Running a community makes you its **community admin**. A **platform admin** is a separate role,
granted by an operator, that manages the request-type catalog and the trust questionnaire. Each role gives nothing of
the other, and one person can hold both (ADR-105).

---

## Community Trust Score

Your community has a trust score (0–100). Members see it as a "★ N% trust" badge on that community's chip in the **Your Communities** strip at the top of the discovery page, once the community has at least five active members. It is a community aggregate, so it is shown only to members: communities you have not joined, and communities too small for the number to stay anonymous, show no badge (ADR-082). It reflects the quality and depth of exchanges in your community — not just how many members you have. Communities with consistent, well-reviewed exchanges build higher trust scores over time.

The score is calculated from member trust signals and updated periodically. You cannot set it manually; it reflects what actually happens in your community.

---

## Setting the Right Culture

**Participate yourself.** Founders who actively help build trust and model the behavior they want to see.

**Welcome new members.** A short personal message to someone who just joined goes a long way.

**Handle problems early.** Address issues before they affect the community's trust in each other.

---

## Provider Services

Some neighbourhoods contain people who offer services for pay — rickshaw drivers, handypeople,
tutors. Karmyq keeps that separate from the karma economy, but your community can choose to surface
those neighbours to its members.

**To turn it on:** Stewardship → Providers → *Enable provider services*.

This adds a **Providers** section to your community's Home for every member. It lists members who
have registered a provider profile and who meet two conditions you control.

### Minimum personal standing

A slider from 0 to 100. This is the member's **personal standing in your community** — how they
have shown up here — not their star rating as a provider. The two are different scores.

> ⚠️ **Someone with no standing here yet counts as 0.** Any value above 0 hides brand-new members
> until they build a track record. Set 0 (the default) if you want every provider in your community
> to appear.

### Service types allowed

Pick the service types your community wants to surface. **Selecting nothing means every type is
allowed** — this is the default, and it is not the same as "none". Use *Clear restriction* to
return to allowing all types.

### What enabling does NOT do

- It does not create provider profiles. Members register their own.
- It does not remove anyone from the platform-wide directory. Turning the switch off hides the
  section in your community; it does not touch anyone's profile or their visibility elsewhere.
- It does not gate who may register as a provider anywhere. Your settings control **reach into
  your community**, nothing more.

Members who are not part of your community cannot see this section at all.
