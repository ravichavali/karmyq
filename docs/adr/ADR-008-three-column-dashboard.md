# ADR-008: 3-Column Dashboard Layout (V7)
**Nav group**: foundation
**Nav order**: 190

**Date**: 2025-12-29
**Status**: Superseded by ADR-005 (Minimalist Dashboard)
**Deciders**: Development Team
**Related**: docs/architecture/V7_UI_ARCHITECTURE.md, ADR-005

## In plain words

The record described a three-column dashboard, called V7. The left column showed your profile, karma, trust score and community picker. Karma means points for giving and getting help. A trust score is a person's score inside one community. [ADR-037](ADR-037-multi-signal-trust-score.md), written later, describes it. The middle column was a feed with a quick post box, milestones and requests. The right column showed community health, recent milestones and top helpers. Below 1024 pixels wide it would collapse to the middle column alone.

This record is superseded, which means replaced. The record says [ADR-005](ADR-005-minimalist-dashboard.md), dated the same day, replaced it. The record says user feedback preferred a minimalist, action-focused design. The three columns felt overwhelming on smaller screens and asked too much of people's attention.

What it means for you: nothing from this record. It is kept as history. The record lists four lessons. Crowded screens have limits. Starting from phones beats starting from desktops. Action beats stats. Showing less at first beats showing everything.

Does it still hold? No. ADR-005 is itself only accepted, so it does not prove what the dashboard shows today. Two later records are marked Implemented. [ADR-079](ADR-079-visual-design-system-v2.md), dated 2026-06-17, says Dashboard Home was redesigned. [ADR-082](ADR-082-reputation-disclosure-boundary.md) shows exact reputation numbers only to their owner and removed the member leaderboard. Neither cites this record. We found no other later record that changes it.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-008 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-008-three-column-dashboard.md)

### Context

V7.0 introduced a complete UI overhaul focusing on information density and social engagement.

### Decision

**3-column layout inspired by Twitter/X and professional networking platforms:**
- **Left Sidebar (25%)**: User profile, karma, trust score, community selector
- **Center Feed (50%)**: Quick create, milestones, feed posts, requests, inline chat
- **Right Sidebar (25%)**: Community health, recent milestones, top helpers

**Responsive:**
- Desktop (≥1024px): Full 3-column
- Mobile (<1024px): Single column (center feed only)
- Sticky sidebars on desktop

### Why Superseded

User feedback preferred **minimalist, action-focused design** over information-dense layout:
- 3-column was overwhelming on smaller screens
- Cognitive load too high
- Mobile-first approach better for target users
- **V8.0 adopted minimalist dashboard (ADR-005)**

### Historical Value

V7 architecture teaches important lessons:
- Information density has limits
- Mobile-first > desktop-first for mutual aid
- Action-oriented > stats-oriented
- Progressive disclosure > show everything

### References

- V7 Architecture: `docs/architecture/V7_UI_ARCHITECTURE.md`
- Current design: ADR-005 (Minimalist Dashboard Design)
- User feedback: "Preferred compact design"
