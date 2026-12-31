# ADR-030: Community Configuration System (Phase 1)
**Nav group**: infrastructure
**Nav order**: 160

**Status**: Implemented (Phase 1, `35b0ff63`, 2026-02-02)
**Amended**: 2026-12-11 (Sprint 152): status reconciled with the code; evidence in the status line and in `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`
**Amended**: 2026-12-31 (Sprint 163): the community itself holds the join rule and the member cap; only members read the settings; see the amendment at the end
**Amended**: 2026-12-16 (Sprint 155): ADR-112 treats an empty request-type list as unrestricted and stores both decay values as non-null days.
**Date**: 2026-02-02
**Context**: Community Service
**Impact**: Critical - Defines foundation for trust, karma, and coordination mechanics

---

## In plain words

The record decided that each community would choose its own settings, such as:
- a member cap (default 150);
- its own kinds of request;
- how karma, points for giving and getting help, splits between helper and requester (default 60 and 40);
- how much repeat help and help to many people count toward trust (default 0.6 and 0.4, adding up to 1);
- the most steps a trust path, a chain of people, may take (default 3, from 1 to 5).

Communities could start from a template or copy a thriving one's settings.

Why it matters: the record says all communities shared fixed rules, so none could experiment or learn from another.

What it means for you: in this first phase, only a community's founder changes its settings, and only its members read them. When the founder chooses who can join and how many, every way in follows that choice.

Does it still hold? Partly. Phase one shipped. [ADR-112](ADR-112-community-decay-settings.md) allows unrestricted request types and stores both decay settings in days. See [IDEAS.md](../IDEAS.md) for unresolved gaps. Sprint 163 made the join rule and the cap work, from 1 to 150, and withdrew six settings that nothing applied.
- [ADR-037](ADR-037-multi-signal-trust-score.md), Implemented, uses those weights without requiring them to add up to 1.
- [ADR-047](ADR-047-community-evolution-engine.md), Implemented: the helper's karma share and, after three consecutive same-direction cycles, the step limit adjust by themselves, following members' own changes, on by default.
- [ADR-035](ADR-035-karma-allocation-trust-score-strategy.md), Implemented: each finished exchange shares out a fixed pool of 15 karma by default; communities keep their split. [ADR-096](ADR-096-canonical-completed-match-standing-projection.md), Implemented, notes that this record's pool-size setting is ignored.
- [ADR-055](ADR-055-trust-governance-architecture.md), Implemented, keeps settings read-only until a community's trust reaches a set level. Then members in roles earned through trust change them; founders lose special rights.
- [ADR-105](ADR-105-platform-admin-role.md), Implemented: one list of request kinds still serves all communities; each community's admin picks from it.
- [ADR-102](ADR-102-live-membership-authorization.md), Implemented: access checks read your current role; who may do what is unchanged.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-030 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-030-community-configuration-system.md)

### Context

Karmyq communities are "digital villages" (max 150 members) that coordinate non-monetary exchanges. Different communities have different values, trust models, and coordination patterns. We need a system where communities can define their own rules and discover what works through observable patterns.

**Core Philosophy**: Communities are sovereign entities that define their own values through configuration. Successful configurations should be observable and copyable, enabling evolutionary discovery.

#### Current Limitations

Before this ADR:
- Communities had fixed trust and karma mechanics (hardcoded)
- No way for communities to express different values or coordination patterns
- No mechanism for communities to learn from each other's configurations
- All communities forced into same trust/karma model regardless of context

#### Requirements

1. **Community Sovereignty**: Each community defines its own:
   - Trust mechanics (depth vs breadth, decay rates, path lengths)
   - Karma distribution (helper/requestor splits, decay, request type multipliers)
   - Coordination rules (visibility, approval workflows, onboarding)

2. **Evolutionary Discovery**: Communities can:
   - Browse configurations from thriving communities
   - Copy successful patterns
   - Use pre-made templates as starting points
   - See which configs are most popular

3. **Phase 1 Scope**:
   - Founder-only configuration updates (no governance yet)
   - Configuration templates for common patterns
   - Public browsing of successful configs
   - No user preference layer (Phase 2)
   - No trust/karma computation yet (Phase 3/4 - this is the config they'll use)

### Decision

#### 1. Database Schema

Create two new tables in `communities` schema:

##### `community_configs`
Stores comprehensive configuration for each community:

```sql
CREATE TABLE communities.community_configs (
    id UUID PRIMARY KEY,
    community_id UUID NOT NULL UNIQUE REFERENCES communities.communities(id),

    -- Identity & Boundaries
    member_cap INTEGER DEFAULT 150 CHECK (10-150),
    visibility_mode VARCHAR(50) DEFAULT 'public',  -- public/members_only/hybrid
    outsider_response_allowed BOOLEAN DEFAULT FALSE,

    -- Request Types (community-defined)
    enabled_request_types JSONB NOT NULL DEFAULT '[]'::jsonb,

    -- Karma Mechanics
    karma_split_helper INTEGER DEFAULT 60 CHECK (0-100),
    karma_split_requestor INTEGER DEFAULT 40 CHECK (-50 to 100),
    base_karma_pool_per_request INTEGER DEFAULT 100 CHECK (10-1000),
    karma_decay_half_life_days INTEGER NOT NULL DEFAULT 180 CHECK (0-365),

    -- Trust Mechanics
    trust_depth_weight DECIMAL(3,2) DEFAULT 0.60,
    trust_breadth_weight DECIMAL(3,2) DEFAULT 0.40,
    trust_decay_half_life_days INTEGER NOT NULL DEFAULT 30 CHECK (30-365),
    trust_path_max_hops INTEGER DEFAULT 3 CHECK (1-5),
    min_interactions_for_trust INTEGER DEFAULT 1 CHECK (1-10),

    -- Community Onboarding
    request_approval_required BOOLEAN DEFAULT FALSE,
    new_member_karma_lockout_days INTEGER DEFAULT 0 CHECK (0-30),
    join_approval_required BOOLEAN DEFAULT TRUE,
    joining_counts_as_interaction BOOLEAN DEFAULT TRUE,

    -- Metadata
    template_source VARCHAR(255),
    created_at TIMESTAMP,
    updated_at TIMESTAMP,

    CONSTRAINT trust_weights_sum CHECK (
        ABS((trust_depth_weight + trust_breadth_weight) - 1.0) < 0.01
    )
);
```

##### `config_templates`
Pre-made templates for browsing and copying:

```sql
CREATE TABLE communities.config_templates (
    id UUID PRIMARY KEY,
    name VARCHAR(255) NOT NULL UNIQUE,
    description TEXT NOT NULL,
    config_json JSONB NOT NULL,  -- full config as JSON
    is_public BOOLEAN DEFAULT TRUE,
    usage_count INTEGER DEFAULT 0,
    created_at TIMESTAMP,
    updated_at TIMESTAMP
);
```

#### 2. Starter Templates

Three templates seeded on initialization:

1. **Cohousing Default**: High-trust, balanced (60/40 karma), public, relationship-focused
2. **Neighborhood Cautious**: Helper-focused (80/20 karma), members-only, gradual trust
3. **Experimental Reciprocal**: Equal split (50/50 karma), hybrid visibility, rapid evolution

#### 3. API Endpoints

- `POST /communities` - Now accepts optional `config` parameter (template_id or custom_config)
- `GET /communities/:id/config` - View community configuration
- `PUT /communities/:id/config` - Update config (founder only, Phase 1)
- `GET /communities/config-templates` - Browse available templates
- `POST /communities/:id/config/copy-from/:source_id` - Copy from another community
- `GET /communities/configs/public` - Browse configs from thriving communities

#### 4. Validation Rules

Comprehensive validation enforces:
- Trust weights must sum to 1.0 (±0.001 tolerance)
- Karma splits can sum to >100 or <100 (explicitly allowed)
- Request type names must be `lowercase_underscore` format
- An empty list means no community request-type restriction; nonempty entries still validate.
- Karma multipliers between 0.5 and 2.0
- All numeric fields within safe ranges

#### 5. Event Publishing

New events for future service consumption:
- `community.config.created` - When config is created
- `community.config.updated` - When config is updated

#### 6. Configuration Hierarchy

Phase 1 establishes the "floor":
```
Community Config (this ADR)
   ↓ sets what's allowed
User Preferences (Phase 2)
   ↓ filters within bounds
Feed Service (Phase 2+)
   ↓ respects both hierarchies
Trust/Karma Computation (Phase 3/4)
   ↓ consumes config values
```

### Implementation

#### Migration 011

Created `infrastructure/postgres/migrations/011_community_configuration_system.sql`:
- Creates `community_configs` table with all constraints
- Creates `config_templates` table
- Seeds 3 starter templates
- Adds indexes for performance
- Includes rollback script

#### Validation Service

Created `services/community-service/src/services/config-validator.ts`:
- `validateCommunityConfig()` - Comprehensive validation
- `mergeAndValidateConfig()` - For partial updates
- `getDefaultConfig()` - Returns Cohousing Default

#### Routes

Created `services/community-service/src/routes/config.ts`:
- All 5 configuration endpoints
- Authorization checks (founder-only for updates)
- Event publishing integration

#### Updated POST /communities

Modified `services/community-service/src/routes/communities.ts`:
- Now creates `community_configs` record on community creation
- Accepts optional `config: {template_id, custom_config}`
- Defaults to "Cohousing Default" template if not specified
- Increments template `usage_count` when used

### Frontend Implementation

#### UI Components

##### Core Components

**`apps/frontend/src/components/CommunityConfigEditor.tsx`** (Created)
- Reusable configuration editor with read-only and edit modes
- 5 collapsible accordion sections:
  1. **Identity & Boundaries**: member_cap, visibility_mode, outsider_response_allowed
  2. **Request Types**: CRUD interface for enabled_request_types with validation
  3. **Karma Mechanics**: karma splits, base pool, decay settings
  4. **Trust Mechanics**: depth/breadth weights (auto-adjusting to sum to 1.0), decay, path settings
  5. **Onboarding Rules**: approval requirements, lockout periods
- Real-time validation with error display
- Help text for complex fields
- Auto-adjusts trust weights when one changes (ensures sum = 1.0)

**Type Definitions** (`apps/frontend/src/types/community-config.ts`)
```typescript
export interface RequestType {
  name: string
  description: string
  karma_multiplier: number
}
```

##### Pages

**1. Template Browser**
- Browse pre-made configuration templates
- Card grid display with sort options (usage/name/date)
- Template preview with key settings highlighted
- "Use This Template" button navigates to community creation

**2. Community Creation** (Modified)
- Multi-step flow: basic info → configuration (optional)
- Template-based initialization via URL query param `?template={id}`
- Custom configuration editing with CommunityConfigEditor
- Validation before submit
- Sends `config: {template_id, custom_config}` on creation

**3. Admin Configuration Panel** (Modified)
- New "Configuration" tab for founders
- Comprehensive validation (trust weights, request type uniqueness, ranges)
- Save with optimistic updates
- Founder-only access control

**4. Public Configuration View** (Modified)
- New "Configuration" tab on community profile
- Read-only CommunityConfigEditor display
- "Edit Configuration" link for founders → redirects to admin panel
- Visible to all community members

**5. Thriving Communities Browser**
- Browse configurations from successful communities (with member filters)
- Filter by minimum members: 5/10/25/50/100+
- Community cards showing config previews
- Expandable config details
- **Copy Configuration Modal**:
  - Founder-only feature
  - Select source community and target community (from user's founded communities)
  - Option to include/exclude request types
  - Warning about overwriting current configuration

#### API Integration

Modified `apps/frontend/src/lib/api.ts` to add configuration endpoints: `getConfig`, `updateConfig`,
`getConfigTemplates` (optional `sort_by`, `public_only`), `copyConfigFrom` (`include_request_types`, default `true`)
and `getThrivingCommunities` (`min_members`, default 5).

#### Validation Rules (Client-Side)

Frontend enforces same validation as backend:
- Trust weights must sum to 1.0 (±0.001 tolerance)
- Request type names must be unique and `lowercase_underscore` format
- Karma multipliers: 0.5-2.0
- Member cap: 10-150
- Karma splits: helper (0-100), requestor (-50 to 100)
- All numeric fields within documented ranges

#### Access Control (Frontend)

- **Template browsing**: Public (anyone can view)
- **Configuration viewing**: Community members only
- **Configuration editing**: Founders only (Phase 1)
- **Configuration copying**: Founders only (can only copy to communities they founded)

#### Future Frontend Work (Phase 2+)

- [ ] User preference overlay UI (filter request types, adjust personal karma weights)
- [ ] Configuration history/versioning view
- [ ] A/B testing configuration selector
- [ ] Democratic governance interface (vote on config changes)
- [ ] Configuration analytics dashboard
- [ ] Mobile app implementation (React Native)

### Consequences

#### Positive

✅ **Community Sovereignty**: Each community can define its own values and rules

✅ **Evolutionary Discovery**: Communities can observe and copy successful patterns

✅ **Gradual Rollout**: Phase 1 is simple (founder-only), can add governance later

✅ **Future-Proof Foundation**: Sets up Phase 2 (user preferences) and Phase 3/4 (trust/karma computation)

✅ **Prevents Lock-In**: Communities not forced into one-size-fits-all model

✅ **Observable Patterns**: Public config browsing enables learning across communities

✅ **Template System**: Pre-made configs make onboarding easier for new communities

#### Negative

⚠️ **Complexity**: More configuration surface area to maintain

⚠️ **Founder Power**: Phase 1 is founder-only (no democratic governance yet)

⚠️ **Migration Required**: Existing communities need default configs created

⚠️ **Validation Overhead**: Complex validation rules to maintain

#### Neutral

🔶 **Config Versioning Not Included**: Can add later if needed (config history, rollback)

🔶 **A/B Testing Not Included**: Phase 1 doesn't include experiment framework

🔶 **No UI Yet**: Frontend needs to be built to expose these configs

### Alternatives Considered

#### 1. Hardcoded Configurations

**Rejected**: Forces all communities into same model, prevents experimentation

#### 2. Full Governance System (Phase 1)

**Deferred to Phase 2+**: Too complex for initial rollout. Start with founder-only, add democratic governance later.

#### 3. User Preferences First (No Community Config)

**Rejected**: User preferences need community config as "floor" to work within

#### 4. Config as Code (YAML/JSON files)

**Rejected**: Want configs in database for:
- Querying (find communities with similar configs)
- Real-time updates (no redeployment needed)
- Template browsing (usage counts, popularity)

### Related

- **Future**: ADR-031 (User Preference Layer - Phase 2)
- **Future**: ADR-032 (Trust Computation Using Configs - Phase 3)
- **Future**: ADR-033 (Karma Computation Using Configs - Phase 4)
- **Related**: [ADR-011](ADR-011-reputation-decay.md) - Reputation Decay (now configurable per community)
- **Related**: [ADR-007](ADR-007-polymorphic-request-system.md) - Polymorphic Request System (community configs enable simpler taxonomy approach)
- **Related**: Migration 011 - Database schema for configs
- **Tangential**: [Gemini Review Roadmap](../archive/gemini-review/roadmap.md) - Discusses request type polymorphism; community configs take a simpler "community-defined taxonomy" approach instead

### Notes

#### Request Type Philosophy

Communities define their own request type taxonomy (no platform-wide categories). Examples:
- Cohousing: meal_share, tool_borrow, ride_share, childcare
- Tech Community: code_review, mentorship, pair_programming
- Neighborhood: errand_help, pet_sitting, skill_share

Each type has a `karma_multiplier` (0.5-2.0) to adjust karma pool for that request type.

#### Karma Split Philosophy

Helper/requestor splits can sum to:
- **>100**: Generous system (both benefit more than base pool)
- **=100**: Balanced system (splits base pool)
- **<100**: Conservative system (some karma "destroyed")

Requestor split can be **negative** to discourage asking (helper gets >100% of pool).

#### Trust Weights Philosophy

- **Depth-focused** (0.7/0.3): Values repeated interactions with same people
- **Balanced** (0.6/0.4): Default, moderate on both
- **Breadth-focused** (0.4/0.6): Values network diversity over depth

#### Visibility Modes

- **public**: Anyone can see requests, responses visible
- **members_only**: Only members see anything
- **hybrid**: Public listings exist but details require membership

---

**Decision Made By**: Development Team
**Approved By**: Project Lead
**Implementation PR**: #[TBD]
**Migration**: 011_community_configuration_system.sql

### Amendment: Sprint 163 (2026-12-31)

This amendment replaces what the sections above say about `member_cap`, `join_approval_required` and who may read a
configuration. The rest of the record stands.

1. **The community row is the one authority for joining.** `communities.communities.access_type` says how joining works
   (`public`: right away; anything else: approval) and `max_members` says how many fit. Every admission reads them under
   the community's row lock ([ADR-106](ADR-106-database-owned-member-count.md)). `join_approval_required` and `member_cap`
   in `community_configs` are copies for older readers. Every writer derives them, and nothing reads them to decide or to
   show the rule. Before this, a founder's choice was saved in the copies and no join looked at it (BUG-152).
2. **The founder's save writes the rule.** `PUT /communities/:id/config` updates the community and its copies in one
   transaction, with or without a config row. The cap is a whole number from 1 to 150. An older value outside that range
   stays until the founder changes it. Lowering the cap removes nobody. No other route changes either value, and copying
   a configuration leaves both alone.
3. **A new community asks one question about joining.** The values the founder sees last win over a template or a
   setup answer. Without a choice the community is open and takes 150.
4. **Only active members read a configuration.** `GET /communities/:id/config` was open to anyone (BUG-149). The listing
   of public and hybrid communities stays open and shows the true join rule and cap.
5. **Six settings are withdrawn:** `outsider_response_allowed`, `base_karma_pool_per_request`, `trust_path_max_hops`,
   `request_approval_required`, `new_member_karma_lockout_days` and `joining_counts_as_interaction`. No service applies
   them. Templates, setup answers and screens no longer offer them, and saves ignore them. Their columns stay.
