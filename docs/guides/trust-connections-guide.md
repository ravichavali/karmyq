# Trust Connections in Your Feed

When you scroll through your feed, you may see a small badge next to the name of the person who posted a request. These are **trust connection badges** — they tell you how this person is connected to you through your community network. A badge appears only when a connection is found.

The badge is how your feed and a provider's page show a connection. Other screens show the same connection differently, for a match or provider offer between you and on someone else's request you can offer help on. Those screens show a **How you're connected** panel: the page of someone else's request you can offer help on, the form where you offer help, a helper's offer on your open request, and a provider offer on your request. Your own request's page has no panel. When no path is found, the panel says so. It shows nothing on a request sent only to particular people, on some matches and offers (for example, once the helper or provider is no longer in the request's community), or once the request or offer is no longer open to you, and it says so when it can't be loaded. On the **Commitments** tab, a match opens the other person's **Trust Card**.

---

## Why Does This Matter?

Mutual aid works best between people who have some connection — even an indirect one. Knowing that "this person was helped by Alex, who you've worked with" is meaningfully different from responding to a request from a complete stranger.

Karmyq makes these invisible social connections visible so you can make more informed decisions about when and how to help.

---

## Reading the Badges

### 🔗 Direct connection
**Green badge.** You and this person have directly completed an exchange together. You already know each other.

### 🤝 Connected through [Name]
**Blue badge.** You have a mutual connection — someone who has helped both of you. One step removed.

### 👥 Connected through [Name] → [Name]
**Gray badge.** Two steps removed. You share a network connection but haven't had a direct exchange.

### 🏘 Fellow member of [Community]
**Purple badge.** You're both active members of the same community. You haven't exchanged yet, but you've both been welcomed into the same space. This badge names the community, never a person — there's no individual route between you to show.

### 🤝 Joined through [Name]
**Yellow badge.** This person joined the community through the same invitation tree as you.

---

## No Badge?

A request without a trust badge has one of two causes. Either no connection was found within 3 degrees of separation, or the connection can't be loaded right now. The first can happen with very new members, or in large communities where the exchange graph is still growing. So a missing badge doesn't prove you have no connection.

---

## How Connections Are Built

Every time you complete an exchange with someone, a trust connection is created. These connections spread outward: your connections' connections become your 2° network, and so on. The more you participate, the more people will see a trust badge on your requests in their feed.

**Vouches strengthen a connection.** After an exchange, either of you can vouch for the other's skills. A vouch adds to the connection in the community where the exchange happened, at most once per person (so a pair adds at most two vouches), and the added trust goes away if the vouch is withdrawn. See [Skill Endorsements](/docs/concepts/skill-endorsements).

---

## What Each Label Really Means

We're careful that a badge never claims more than what actually happened. Each label maps to one specific kind of truth:

| Label | What it means |
|---|---|
| Direct exchange connection | You completed a help exchange together (1°). |
| Indirect exchange path | You're linked through completed exchanges, 2–3 steps away. |
| Fellow community member | You're both **active** members of the same community — no exchange implied yet. |
| Invitation connection | You joined through the same accepted-invitation lineage. |
| Shared provider/community context | A provider you both actively share a community with — not a completed exchange. |

**Trust paths are platform-wide.** A real exchange counts no matter which community it happened in, so the same connection shows in each place Karmyq looks for one. It is a badge on an open request of theirs in your feed and on their provider page. When you decide on a helper's offer or a provider offer, it is a **How you're connected** panel. A match on the **Commitments** tab opens a **Trust Card**. The badge's *strength* reflects your current community context, but the connection itself doesn't disappear when you switch communities. See [ADR-077](/docs/concepts/adr-077-trust-path-platform-topology) for the full model.

---

## Related

- [How Trust Paths Work](/docs/concepts/trust-paths)
- [Skill Endorsements](/docs/concepts/skill-endorsements)
- [Your Karma & Reputation](/docs/guides/understanding-karma)
