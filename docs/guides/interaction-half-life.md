# Interaction Half-Life

> **The transaction fades. The relationship endures.**

Every time you exchange help with someone on Karmyq, you strengthen a trust edge between you. But trust isn't a static number — it fades over time. Connections that go quiet gradually fade. Connections that stay active grow stronger and last longer.

---

## What Is Interaction Half-Life?

Bond fade time is the time in which a bond with stability one falls to about 37% of its strength, if there are no new interactions.

The default bond fade time is **30 days**. A community can set a different value. Whether a bond drops below the visibility threshold depends on its starting strength and stability.

But here's the key: each new exchange **extends** the fade time of the connection. Repeat interactions don't just add weight — they add *stability*. A relationship with five exchanges has a fade time of over 60 days. One with twenty exchanges has a half-life measured in years.

---

## How Stability Works

Each trust connection has a hidden `stability` value that starts at 1.0. Every time you interact with someone:

1. The interaction is counted and contributes to the raw trust weight
2. The stability score grows: `stability = stability × 1.20` (20% per interaction, by default)
3. A higher stability means a longer effective fade time: `effective_fade_time = stability × bond_fade_time`

| Interactions | Stability | Effective fade time |
|---|---|---|
| 1 | 1.0 | 30 days |
| 5 | ~2.1 | ~62 days |
| 10 | ~5.2 | ~155 days |
| 20 | ~38 | ~957 days |

A relationship built on twenty exchanges is effectively permanent — it would take nearly a decade of silence to fade away.

---

## What the Fading UI Means

### In the Trust Graph

Edges in your trust graph fade in opacity as they decay. A bright, fully opaque edge means a recently active relationship. A faint edge means the connection exists but hasn't been reinforced recently.

The opacity formula: `opacity = 0.2 + (current_weight / raw_weight) × 0.8`

- A fresh connection (just interacted): full opacity (1.0)
- A connection that's halfway to its fade time: ~0.6 opacity
- A nearly-faded connection: 0.2 opacity (minimum visible)

**Reading edge opacity:** If you see many faint edges in your trust graph, it means those relationships are going quiet. Completing another exchange will instantly re-brighten the edge.

### In the Request Feed

Completed requests that are approaching their 30-day deletion window will appear increasingly faded in the feed. This is a visual signal that the transaction history is being archived — but the trust relationship it created lives on.

---

## What Happens at 30 Days (Request Deletion)

Completed, fully-rated requests are permanently deleted 30 days after completion. This is intentional:

- The **transaction** is ephemeral. Once rated, it has served its purpose.
- The **relationship** is durable. The trust edge it created — with its accumulated stability and raw weight — persists and continues to decay on its own biological clock.

What is preserved: the trust edge's `raw_weight` and `stability`. What is deleted: the original request text, descriptions, and match records.

This keeps the platform lightweight and focused on active mutual aid, not historical record-keeping.

---

## How Your Community Configures It

Community admins can tune the decay parameters for their community via the admin panel or the decay config API:

- **Bond fade time** (default: 30 days): How quickly a single interaction fades
- **Stability growth rate** (default: 20%): How much each interaction extends the fade time
- **Disappearance threshold** (default: 0.5): The weight below which a connection is swept away

Communities with faster social cycles (high-activity neighborhood groups) may prefer shorter half-lives. Communities with slower rhythms (regional networks, professional associations) may prefer longer ones.

---

## Summary

- Trust connections are alive — they decay when dormant, strengthen when active
- Each new interaction extends the connection's fade time (stability effect)
- Fading edges in the trust graph are a signal, not a problem
- Completed requests are deleted after 30 days; the relationship they created is not
- The platform cleans up dead edges automatically via a nightly sweep job
