# ADR-005: Minimalist Dashboard Design
**Nav group**: foundation
**Nav order**: 180

**Date**: 2025-12-29
**Status**: Superseded by ADR-066 (dashboard redesigned in Sprint 34, `50879c89`, and Sprint 35, `1841fd76`)
**Amended**: 2026-12-11 (Sprint 152): status reconciled with the code; evidence in the status line and in `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`
**Deciders**: Development Team, User Feedback
**Related**: DEVELOPMENT_ROADMAP.md Decision Log (Session 8e414c6e)

## In plain words

The record chose a minimalist, action-focused dashboard. It calls the dashboard the main entry point after login. The main area would hold requests that match your skills, a quick box to post a request, and your own active requests. Two sidebars would sit beside them, minimized by default. One would hold your karma and trust scores. The other would hold community health and milestones. Karma means points for giving and getting help. A trust score is a person's score inside one community. [ADR-037](ADR-037-multi-signal-trust-score.md), written later, describes it. Detailed karma, member lists, skills management, leaderboards, notifications and messages would move to their own pages.

Why it matters: the record says the earlier crowded dashboard overloaded people, suited phones badly and loaded slowly. It accepted the costs: less discovery, hidden stats and more clicking. It rejected a dashboard showing everything, one members customize, a feed-first one and one listing every open request.

What it means for you: the record asks designers to start from small screens and put helping others first.

Does it still hold? No. The record is marked Superseded by [ADR-066](ADR-066-unified-feed-model.md): the dashboard was redesigned in Sprints 34 and 35. [ADR-008](ADR-008-three-column-dashboard.md), a three-column layout dated the same day, records that this record replaced it. [ADR-066](ADR-066-unified-feed-model.md), dated 2026-06-03, put one feed on Dashboard Home. It holds requests you can fill and decisions you owe, and the decisions rise to the top. [ADR-079](ADR-079-visual-design-system-v2.md), dated 2026-06-17, says Dashboard Home was redesigned and the standalone requests feed page redirects there. [ADR-081](ADR-081-belonging-graph-system.md) says the dashboard keeps the belonging graph as a compact card, which this record does not list. [ADR-082](ADR-082-reputation-disclosure-boundary.md) shows exact reputation numbers only to their owner, and community totals only with five or more members. We found no other later record that changes it.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-005 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-005-minimalist-dashboard.md)

### Context

The dashboard is the main entry point after login. We needed to decide what information and actions to show on the dashboard to create an effective, engaging user experience.

#### Initial Approach

Early prototypes showed extensive information:
- All karma/reputation stats
- Community list with details
- Skills and profile info
- Leaderboards
- Activity feed
- Multiple CTAs

#### Problem

- **Information overload**: Too much on one screen
- **Mobile unfriendly**: Cramped on small screens
- **Unclear focus**: What should users do first?
- **Cognitive load**: Hard to decide what to look at
- **Performance**: Slow to load all data

### Decision

**We will adopt a minimalist, action-focused dashboard** that emphasizes helping others over self-promotion.

#### Core Principles

1. **Mobile-first**: Design for smallest screen, scale up
2. **Action-oriented**: Focus on what users can DO, not stats
3. **Helping first**: Prioritize helping others over requesting help
4. **Progressive disclosure**: Info available when needed, not always visible
5. **Clean design**: Whitespace, clear hierarchy, limited colors

#### Dashboard Layout

**Main Content**:
- **Matched Requests** - Help requests matching user's skills (primary focus)
- **Quick Request Creation** - Natural language input with type selection
- **My Active Requests** - User's own pending requests

**Sidebar (Collapsible)**:
- Left: Karma/trust scores (minimized by default)
- Right: Community health, milestones (minimized by default)

**What's NOT on Dashboard**:
- ❌ Detailed karma breakdown
- ❌ Community member lists
- ❌ Skills management
- ❌ Leaderboards
- ❌ Notifications (separate page)
- ❌ Messages (separate page)

These moved to dedicated pages (Profile, Communities, Notifications).

### Consequences

#### Positive Consequences

- **Clarity**: Users know exactly what to do (help others or ask for help)
- **Mobile-friendly**: Works great on phones
- **Faster load**: Less data to fetch and render
- **Better engagement**: Clear CTAs increase action rate
- **Reduced cognitive load**: Simple decisions, not overwhelming
- **Scalable**: Works for users in 1 community or 20
- **Focus on value**: Helping others is front and center

#### Negative Consequences

- **Less discovery**: Users might not know about features in other pages
- **Stats hidden**: Power users who want to see karma have to click
- **More navigation**: Need to go to profile for detailed info
- **Initial confusion**: Some users expect "dashboard" to show everything

#### Neutral Consequences

- **Design consistency**: Other pages follow same minimal approach
- **Information architecture**: Clear separation of concerns across pages
- **Onboarding important**: Need to teach users where things are

### Alternatives Considered

#### Alternative 1: Expansive Dashboard

- **Description**: Show all info on dashboard (karma, communities, skills, feed, etc.)
- **Pros**:
  - Everything in one place
  - No navigation needed
  - Meets traditional "dashboard" expectations
- **Cons**:
  - Information overload
  - Slow to load
  - Poor mobile experience
  - Unclear what to do first
- **Why rejected**: Too overwhelming, especially on mobile

#### Alternative 2: Customizable Dashboard

- **Description**: Let users choose what widgets to show
- **Pros**:
  - Personalized experience
  - Power users can see everything
  - Flexible for different use cases
- **Cons**:
  - Complex to implement
  - Adds configuration burden
  - Most users won't customize
  - More maintenance
- **Why rejected**: Over-engineering for MVP

#### Alternative 3: Feed-First Dashboard

- **Description**: Make activity feed the primary focus (like Facebook)
- **Pros**:
  - Engaging content
  - Shows community activity
  - Familiar pattern
- **Cons**:
  - Passive consumption vs active helping
  - Less action-oriented
  - Feed can be empty for small communities
- **Why rejected**: Doesn't align with "mutual aid" focus

#### Alternative 4: Request-First Dashboard

- **Description**: Show ALL open requests in all communities
- **Pros**:
  - Maximum help opportunities
  - Good for active helpers
- **Cons**:
  - Overwhelming with many communities
  - No prioritization
  - Signal-to-noise ratio poor
- **Why rejected**: Matched requests (filtered by skills) are better

### Implementation Notes

#### Files Affected

The record lists the main dashboard component (`apps/frontend/src/pages/dashboard.tsx`), the karma sidebar (`LeftSidebar.tsx`), the community health sidebar (`RightSidebar.tsx`) and the profile page (`apps/frontend/src/pages/profile.tsx`), where the detailed stats moved. The sidebar components are in `apps/frontend/src/components/`.

#### Dashboard Sections

**1. Matched Requests** (Primary Focus):
Shows requests matching the user's skills.

**2. Quick Create**:
- Natural language textarea
- Type selector (Ride, Event, Service, Borrow, Generic)
- Post to all communities or specific one
- Inline validation and error handling

**3. My Requests**:
- User's own active requests
- Status indicators (open, matched, completed)
- Quick actions (edit, cancel)

#### Mobile Layout

- Single column on mobile (<768px)
- Sidebars become tabs or collapse completely
- Touch-friendly buttons (44x44px minimum)
- Bottom navigation for primary actions

#### User Feedback

Previous session user feedback:
> "Preferred compact design, not overwhelming"

User validated minimalist approach during development.

### Future Considerations

#### Personalization

Could add simple preferences without full customization:
- Show/hide sidebars by default
- Sort matched requests by urgency vs distance
- Filter by request type

#### Smart Matching

Improve "Matched Requests" algorithm:
- Distance-based ranking
- Urgency weighting
- Past interaction history
- Trust path strength

#### Gamification (Careful)

Subtle gamification without becoming stats-focused:
- Streak badges (helped X days in row)
- First-time helper celebration
- Keep it supportive, not competitive

### References

- Dashboard implementation: `apps/frontend/src/pages/dashboard.tsx`
- Previous decision: DEVELOPMENT_ROADMAP.md Decision Log (Session 8e414c6e)
- User feedback: "Positive, preferred compact design"
- Mobile-first design: https://www.lukew.com/ff/entry.asp?933
