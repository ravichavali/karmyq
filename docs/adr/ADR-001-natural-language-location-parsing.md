# ADR-001: Natural Language Parsing for Location Input
**Nav group**: infrastructure
**Nav order**: 200

**Date**: 2025-12-29
**Status**: Superseded by ADR-032 (Sprint 35 request wizard, `1841fd76`; the free-text location parser is no longer used)
**Amended**: 2026-12-11 (Sprint 152): status reconciled with the code; evidence in the status line and in `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`
**Deciders**: Development Team
**Related**: DEVELOPMENT_ROADMAP.md Decision Log (2025-12-29)

## In plain words

The record decided how you would name a place when you create a ride or event request. At first, you had to type an at sign (@) to see suggested places. The record says people do not type that naturally, and it had to be taught. It broke the flow of writing, and it is more common in tools for programmers than in everyday apps.

So the record chose to read your own words. A parser, code that scans what you type, would look for set patterns: "from" and "to" for a ride, and "at" for an event. It would also try to spot an address typed directly. When it finds a place, it would look that place up on the map automatically. It would track where you are typing, so a suggestion would not replace the wrong text. The at sign would still work, as a fallback and for experienced users.

Why it matters: you could describe what you need in an ordinary sentence, with no special rules to learn. The record also names costs, including these two. Common words such as "from", "to" and "at" might trigger by mistake. The parser would run on every key you press.

What it means for you: if you are a member, under this decision you would type places in plain words.

Does it still hold? No. The record is marked Superseded by [ADR-032](ADR-032-server-driven-ui-dynamic-schemas.md). Since Sprint 35 you create a request in a step-by-step wizard, and the code that read places from your words is no longer used. [ADR-080](ADR-080-geocoding-cache-policy-boundary.md), Implemented, kept the geocoding service, a small program on our servers that turns an address into a place on the map. It is about looking places up, and it leaves the reading of your words alone.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-001 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-001-natural-language-location-parsing.md)

### Context

Users need to input location information when creating ride requests and event requests. We needed to decide how users would specify locations (origin/destination for rides, venue for events).

#### Initial Approach

The initial implementation used `@` symbols as triggers for autocomplete:
- Users would type `@` to trigger location autocomplete
- This required users to learn a special syntax
- Not intuitive for new users

#### Problem

- Users don't naturally type `@` when expressing locations
- Extra training required to teach users the syntax
- Breaks the natural flow of describing what they need
- More common in developer tools than consumer apps

### Decision

**We will use natural language parsing to detect location inputs** instead of requiring special symbols.

The system detects patterns like:
- `"from X"` and `"to Y"` for ride requests
- `"at X"` for event locations
- Direct address typing with smart detection

Implementation:
- Parser detects location patterns in natural text (apps/frontend/src/lib/requestParser.ts)
- Triggers geocoding service automatically
- Position tracking prevents unwanted text replacement
- `@` symbols still work as a fallback/power-user feature

### Consequences

#### Positive Consequences

- **Better UX**: Users can type naturally: "Need a ride from SFO to SJC tomorrow"
- **No training required**: Intuitive interface works how users expect
- **Faster input**: No need to remember special syntax
- **More accessible**: Lower barrier to entry for non-technical users
- **Natural language friendly**: Aligns with conversational interface patterns

#### Negative Consequences

- **Parser complexity**: Need to maintain regex patterns for location detection
- **False positives possible**: Common words ("from", "to", "at") might trigger in wrong contexts
- **Debugging harder**: Natural language is less predictable than explicit syntax
- **Performance overhead**: Parser runs on every keystroke

#### Neutral Consequences

- **Dual interface**: Both natural language and `@` symbols supported
- **Parser maintenance**: Patterns need periodic review and improvement

### Alternatives Considered

#### Alternative 1: `@` Symbol Triggers Only

- **Description**: Require users to type `@location` to trigger geocoding
- **Pros**:
  - Explicit and unambiguous
  - No false positives
  - Simpler to implement
- **Cons**:
  - Not intuitive for average users
  - Requires training/documentation
  - Breaks natural flow
- **Why rejected**: Poor UX for non-technical users

#### Alternative 2: Separate Location Fields

- **Description**: Dedicated form fields for origin/destination instead of natural language input
- **Pros**:
  - Very explicit
  - No parsing needed
  - Clear structure
- **Cons**:
  - More UI clutter
  - Requires more clicks
  - Less conversational
  - Harder on mobile
- **Why rejected**: We wanted a conversational, mobile-friendly interface

#### Alternative 3: AI/LLM-Based Parsing

- **Description**: Use GPT or similar LLM to extract location information
- **Pros**:
  - Most accurate parsing
  - Handles edge cases better
  - Natural language understanding
- **Cons**:
  - Expensive (API costs)
  - Latency (200-500ms per request)
  - Requires internet connection
  - Overkill for structured data
- **Why rejected**: Too expensive and slow for real-time autocomplete

### Implementation Notes

#### Files Affected

- `apps/frontend/src/lib/requestParser.ts` - Parser implementation
- `apps/frontend/src/pages/dashboard.tsx:328-365` - Integration in dashboard
- `apps/frontend/src/lib/geocoding.ts` - Geocoding service integration

#### Key Patterns Detected

```typescript
// Ride requests
/from\s+([^,]+?)(?:\s+to\s+([^,]+))?/i
/to\s+([^,]+)/i

// Event locations
/at\s+([^,]+)/i
```

#### Position Tracking

The parser tracks cursor position to prevent unwanted text replacement:
```typescript
setAutocompleteTriggerPosition(index)
// Ensures replacements happen at the right location
```

### References

- Initial implementation: T-005 (Natural language parser debugging)
- Geocoding integration: T-006 (LocationPicker geocoding integration)
- User feedback: "More intuitive than @ symbols" (Session 2025-12-29)
- Related: ADR-002 (3-Tier Geocoding Cache Architecture)
