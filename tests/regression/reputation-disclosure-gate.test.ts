/**
 * Sprint 112 — Reputation Disclosure CI Gate (ADR-082).
 *
 * Contract-based regression gate (NOT a naive repository-wide word ban). It asserts that every
 * reputation-bearing outward endpoint is classified, schema-bound, test-owned, and — for the
 * privacy-critical self/ordinary_member classes — that its representative response fixture carries
 * no forbidden reputation key at any nesting depth.
 *
 * Bidirectional drift protection:
 *   - every registry `reputation_disclosure` classification has a matching inventory entry;
 *   - every inventory entry has a matching registry classification;
 *   - every sensitive READ root that appears in any service's `apis.provides` is in the inventory,
 *     so a newly registered reputation-bearing endpoint cannot ship unclassified.
 *
 * Sprint 153 (ADR-111) adds people data: every GET registered under a people-data root (member
 * list, community detail and list, trust graph, relationship context, invitations, the context path
 * routes, the feed) must be in the inventory, and every non-internal entry under those roots names
 * the shared person-fields allowlist its response is projected through.
 */
import * as fs from 'fs';
import * as path from 'path';
import * as Disclosure from '../../packages/shared/src/schemas/reputationDisclosure';
import * as RelationshipContext from '../../packages/shared/src/schemas/relationshipContext';
import { PERSON_FIELD_ALLOWLISTS } from '../../packages/shared/src/privacy/personFields';

const ROOT = path.resolve(__dirname, '..', '..');
const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'services/registry.json'), 'utf8'));
const inventory = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'tests/fixtures/reputation-disclosure-inventory.json'), 'utf8'),
);

type Entry = {
  service: string;
  method: string;
  path: string;
  class: string;
  schema: string;
  contract_test: string;
  sample_response?: unknown;
  /** Sprint 153 (ADR-111, R4): the shared person-fields allowlists the response is projected through. */
  allowlist?: string[];
  /** The service whose source applies the projection, when it is not `service` (a relayed read). */
  projected_by?: string;
  denial_fixture?: { success?: unknown; message?: unknown; error?: unknown };
};

const entries: Entry[] = inventory.endpoints;
const SCHEMA_EXPORTS: Record<string, unknown> = { ...Disclosure, ...RelationshipContext };
const key = (e: { service: string; method: string; path: string }) =>
  `${e.service} ${e.method.toUpperCase()} ${e.path}`;

describe('reputation disclosure gate — inventory shape', () => {
  it('has a non-empty endpoint inventory', () => {
    expect(Array.isArray(entries)).toBe(true);
    expect(entries.length).toBeGreaterThan(20);
  });

  it.each(entries.map((e) => [key(e), e] as const))('%s is well-formed', (_k, entry) => {
    expect(entry).toEqual(
      expect.objectContaining({
        service: expect.any(String),
        method: expect.stringMatching(/^(GET|POST|PUT|DELETE|PATCH)$/),
        path: expect.stringMatching(/^\//),
        class: expect.stringMatching(/^(self|ordinary_member|provider|community_aggregate|internal)$/),
        schema: expect.any(String),
        contract_test: expect.any(String),
      }),
    );
    expect(fs.existsSync(path.join(ROOT, entry.contract_test))).toBe(true);
  });

  it('has no duplicate endpoint keys', () => {
    const keys = entries.map(key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('reputation disclosure gate — schema binding', () => {
  const SENTINEL_SCHEMAS = new Set([
    'self_only',
    'provider_public',
    'community_aggregate',
    'community_policy',
    'internal_admin_policy',
    'internal_identity_projection',
    'retired_410',
    // Sprint 153 (R3, R4): request-service context paths and trust cards, projected through a shared
    // person-fields allowlist; the contract test owns the projection and no-path assertions.
    'person_fields_allowlist',
  ]);

  it.each(entries.map((e) => [key(e), e] as const))(
    '%s names a real shared schema or an approved sentinel',
    (_k, entry) => {
      const isRealExport = Object.prototype.hasOwnProperty.call(SCHEMA_EXPORTS, entry.schema);
      const isSentinel = SENTINEL_SCHEMAS.has(entry.schema);
      expect(isRealExport || isSentinel).toBe(true);
    },
  );

  it('binds ordinary_member graph/path/governance endpoints to a strict shared schema', () => {
    const ordinaryWithRealSchema = entries.filter(
      (e) => e.class === 'ordinary_member' && Object.prototype.hasOwnProperty.call(SCHEMA_EXPORTS, e.schema),
    );
    // At least the graph, path, and governance contracts must use a real strict schema.
    expect(ordinaryWithRealSchema.length).toBeGreaterThanOrEqual(3);
  });
});

describe('reputation disclosure gate — protected fixtures carry no forbidden keys', () => {
  const ordinaryProtected = entries.filter(
    (e) => e.class === 'ordinary_member' && e.sample_response !== undefined,
  );
  const selfProtected = entries.filter(
    (e) => e.class === 'self' && e.sample_response !== undefined,
  );

  // A self response may legitimately carry the CALLER's own karma/trust_score, but it must never
  // embed another member's edge weight or a peer-derived aggregate.
  const FORBIDDEN_PEER_KEYS = new Set([
    'raw_weight',
    'effective_weight',
    'currentWeight',
    'current_weight',
    'avg_invitee_karma',
    'avg_invitee_trust_score',
  ]);
  const findPeerKeys = (value: unknown, trail = '$'): string[] => {
    const out: string[] = [];
    if (Array.isArray(value)) {
      value.forEach((v, i) => out.push(...findPeerKeys(v, `${trail}[${i}]`)));
    } else if (value !== null && typeof value === 'object') {
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (FORBIDDEN_PEER_KEYS.has(k)) out.push(`${trail}.${k}`);
        out.push(...findPeerKeys(v, `${trail}.${k}`));
      }
    }
    return out;
  };

  it('every ordinary_member entry that is not retired/denial-only ships a sample_response', () => {
    // ordinary_member responses must be key-clean and are proven so via their fixture. (self
    // responses legitimately contain the caller's own metrics; they are guarded by self-only auth,
    // verified in each endpoint's contract_test, not by a key scan.)
    const needsSample = entries.filter(
      (e) =>
        e.class === 'ordinary_member' &&
        e.schema !== 'retired_410' &&
        e.denial_fixture === undefined,
    );
    for (const e of needsSample) {
      expect(e.sample_response).toBeDefined();
    }
  });

  it.each(ordinaryProtected.map((e) => [key(e), e] as const))(
    'ordinary_member %s sample_response has no forbidden reputation key (full set)',
    (_k, entry) => {
      expect(() => Disclosure.assertNoForbiddenReputationKeys(entry.sample_response)).not.toThrow();
    },
  );

  it.each(selfProtected.map((e) => [key(e), e] as const))(
    'self %s sample_response embeds no peer metric (peer-only set)',
    (_k, entry) => {
      expect(findPeerKeys(entry.sample_response)).toEqual([]);
    },
  );

  it('sample_response conforms to its named strict schema when one is bound', () => {
    for (const entry of [...ordinaryProtected, ...selfProtected]) {
      const schema = SCHEMA_EXPORTS[entry.schema];
      if (schema && typeof (schema as { parse?: unknown }).parse === 'function') {
        expect(() => (schema as { parse: (v: unknown) => unknown }).parse(entry.sample_response)).not.toThrow();
      }
    }
  });
});

describe('reputation disclosure gate — ADR-074 denial envelopes', () => {
  const denials = entries.filter((e) => e.denial_fixture !== undefined);

  it('has denial fixtures for retired endpoints and cross-user config routes', () => {
    expect(denials.length).toBeGreaterThanOrEqual(3);
  });

  it.each(denials.map((e) => [key(e), e] as const))(
    '%s denial_fixture is an ADR-074 string-code envelope',
    (_k, entry) => {
      const d = entry.denial_fixture!;
      expect(d.success).toBe(false);
      expect(typeof d.message).toBe('string');
      expect(typeof d.error).toBe('string');
      expect((d.error as string).length).toBeGreaterThan(0);
    },
  );

  it('every :userId reputation/config route has an explicit cross-user denial fixture', () => {
    const userIdRoutes = entries.filter(
      (e) => /:userId/.test(e.path) && (e.class === 'self') && e.service === 'reputation-service',
    );
    expect(userIdRoutes.length).toBeGreaterThan(0);
    for (const e of userIdRoutes) {
      expect(e.denial_fixture).toBeDefined();
    }
  });
});

describe('reputation disclosure gate — registry <-> inventory drift (both directions)', () => {
  const registryClassified: Array<{ service: string; method: string; path: string; class: string }> =
    (registry.reputation_disclosure && registry.reputation_disclosure.endpoints) || [];

  it('the registry declares a reputation_disclosure classification block', () => {
    expect(Array.isArray(registryClassified)).toBe(true);
    expect(registryClassified.length).toBeGreaterThan(20);
  });

  it('every registry classification has a matching inventory entry with the same class', () => {
    const invByKey = new Map(entries.map((e) => [key(e), e.class]));
    for (const r of registryClassified) {
      const k = key(r);
      expect(invByKey.has(k)).toBe(true);
      expect(invByKey.get(k)).toBe(r.class);
    }
  });

  it('every inventory entry has a matching registry classification with the same class', () => {
    const regByKey = new Map(registryClassified.map((r) => [key(r), r.class]));
    for (const e of entries) {
      const k = key(e);
      expect(regByKey.has(k)).toBe(true);
      expect(regByKey.get(k)).toBe(e.class);
    }
  });
});

describe('reputation disclosure gate — newly registered endpoints cannot ship unclassified', () => {
  // Sensitive READ roots whose appearance in apis.provides demands an inventory classification.
  // This is a curated reputation-bearing surface, not a blanket word ban.
  const SENSITIVE_READ_PATTERNS = [
    /leaderboard/i,
    /community-trust/i,
    /community-health/i,
    /network-metrics/i,
    /milestones/i,
    /trust-config/i,
    /effective-params/i,
    /evolution-global/i,
    /\/trust\/graph/i,
    /\/trust\/neighborhood/i,
    /trust-card/i,
    /\/trust\/me\/memory/i,
    /\/trust\/relationships/i,
    /\/trust\/edge/i,
    /decay-config/i,
    // Sprint 112 cross-agent review: feed + dibs read surfaces that disclose requester/candidate
    // reputation must be classified. (Specific paths, not a broad `dibs`/`stats` match, so the dibs
    // WRITE routes and provider-collective stats aren't false-flagged.)
    /\/requests\/curated/i,
    /dibs-candidate/i,
  ];
  // Known paths that match a sensitive pattern but are accounted for elsewhere:
  //  - the first two are abbreviated registry aliases of canonical `/reputation/...` inventory
  //    entries (the registry lists them without the `/reputation` mount prefix);
  //  - the feed pulse is request-service's non-identifying weekly community aggregate, outside the
  //    reputation-disclosure boundary (no member-level reputation).
  const ALLOWLIST = new Set<string>([
    '/karma/leaderboard',
    '/community-trust/:communityId',
    '/requests/feed/community-health',
  ]);

  const inventoryPaths = new Set(entries.map((e) => e.path));

  const flagged: string[] = [];
  for (const [, cfg] of Object.entries<any>(registry.services)) {
    const provides = (cfg.apis && cfg.apis.provides) || [];
    for (const p of provides) {
      const pathStr: string = typeof p === 'string' ? p.replace(/^(GET|POST|PUT|DELETE|PATCH)\s+/i, '') : p.path;
      if (!pathStr) continue;
      const sensitive = SENSITIVE_READ_PATTERNS.some((re) => re.test(pathStr));
      if (sensitive && !ALLOWLIST.has(pathStr) && !inventoryPaths.has(pathStr)) {
        flagged.push(pathStr);
      }
    }
  }

  it('all sensitive READ roots in apis.provides are classified in the inventory', () => {
    expect(flagged).toEqual([]);
  });
});

// Sprint 153 (ADR-111, spec item 5): reads that return people-level community data. A GET registered
// under one of these roots fails the gate until it is in the inventory with an allowlist binding.
// Only GETs are checked: the writes under the same roots answer with the caller's own action.
const PEOPLE_DATA_ROOTS: RegExp[] = [
  /^\/communities$/, // community list
  /^\/communities\/:[^/]+$/, // community detail
  /^\/communities\/:[^/]+\/members(\/|$)/, // member list
  /^\/trust\/graph(\/|$)/,
  /^\/trust\/neighborhood(\/|$)/,
  /^\/trust\/me\/memory$/,
  /^\/trust\/relationships\//,
  /\/relationship-context$/,
  /^\/invitations(\/|$)/,
  /\/path$/, // context path routes
  /\/paths(\/|$)/, // the internal path routes
  /\/trust-card(\/|$)/,
  /^\/requests\/feed$/,
  /\/dibs-candidate$/,
];
const underPeopleRoot = (p: string) => PEOPLE_DATA_ROOTS.some((re) => re.test(p));

// Keys that mark a person row. An entry that declares an empty allowlist (no person rows) must ship
// a sample_response without any of them.
const PERSON_KEYS = new Set([
  'user_id', 'userId', 'name', 'user_name', 'displayName', 'email', 'user_email',
  'invited_by', 'invited_by_name', 'creator_id', 'creator_name', 'members', 'nodes', 'path',
]);
const personKeysIn = (value: unknown, trail = '$'): string[] => {
  const out: string[] = [];
  if (Array.isArray(value)) value.forEach((v, i) => out.push(...personKeysIn(v, `${trail}[${i}]`)));
  else if (value !== null && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (PERSON_KEYS.has(k)) out.push(`${trail}.${k}`);
      out.push(...personKeysIn(v, `${trail}.${k}`));
    }
  }
  return out;
};

/** In-scope entries (under a people-data root, not internal) that name no allowlist. */
function findUnboundEntries(list: Entry[]): string[] {
  return list
    .filter((e) => underPeopleRoot(e.path) && e.class !== 'internal' && !Array.isArray(e.allowlist))
    .map(key);
}

/** GET reads registered under a people-data root that have no inventory entry for that service. */
function findUnclassifiedPeopleReads(reg: any, list: Entry[]): string[] {
  const inventoryKeys = new Set(list.map(key));
  const out: string[] = [];
  for (const [service, cfg] of Object.entries<any>(reg.services)) {
    for (const p of (cfg.apis && cfg.apis.provides) || []) {
      const raw: string = typeof p === 'string' ? p : `${p.method || ''} ${p.path || ''}`;
      const m = raw.trim().match(/^(GET|POST|PUT|DELETE|PATCH)\s+(\S+)/i);
      if (!m || m[1].toUpperCase() !== 'GET') continue;
      const k = key({ service, method: 'GET', path: m[2] });
      if (underPeopleRoot(m[2]) && !inventoryKeys.has(k)) out.push(k);
    }
  }
  return out;
}

describe('reputation disclosure gate — people data is bound to a shared allowlist (Sprint 153, AC6)', () => {
  const ALLOWLIST_NAMES = new Set(Object.keys(PERSON_FIELD_ALLOWLISTS));
  const bound = entries.filter((e) => Array.isArray(e.allowlist));

  it('covers the people-data endpoints this sprint changes or adds', () => {
    const inScope = entries.filter((e) => underPeopleRoot(e.path) && e.class !== 'internal');
    // member list, community detail and list, trust graph, memory, invitations, context paths,
    // relationship context, the feed and the dibs candidate
    expect(inScope.length).toBeGreaterThanOrEqual(24);
  });

  it('every in-scope entry names its allowlist', () => {
    expect(findUnboundEntries(entries)).toEqual([]);
  });

  it.each(bound.map((e) => [key(e), e] as const))('%s names allowlists that exist', (_k, entry) => {
    for (const name of entry.allowlist!) expect(ALLOWLIST_NAMES.has(name)).toBe(true);
  });

  it.each(bound.filter((e) => e.allowlist!.length > 0).map((e) => [key(e), e] as const))(
    '%s: the projecting service uses each named allowlist',
    (_k, entry) => {
      const service = entry.projected_by ?? entry.service;
      const src = path.join(ROOT, 'services', service, 'src');
      expect(fs.existsSync(src)).toBe(true);
      const sources: string[] = [];
      const walk = (dir: string) => {
        for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, f.name);
          if (f.isDirectory()) walk(full);
          else if (/\.ts$/.test(f.name)) sources.push(fs.readFileSync(full, 'utf8'));
        }
      };
      walk(src);
      const all = sources.join('\n');
      for (const name of entry.allowlist!) {
        expect(new RegExp(`['"]${name}['"]`).test(all)).toBe(true);
      }
    },
  );

  it.each(bound.filter((e) => e.allowlist!.length === 0).map((e) => [key(e), e] as const))(
    '%s declares no person rows, and its sample_response carries none',
    (_k, entry) => {
      expect(entry.sample_response).toBeDefined();
      expect(personKeysIn(entry.sample_response)).toEqual([]);
    },
  );

  it('every GET registered under a people-data root is in the inventory', () => {
    expect(findUnclassifiedPeopleReads(registry, entries)).toEqual([]);
  });

  it('the social-graph path and trust-card routes are internal, and /network is gone', () => {
    const sgPaths = entries.filter(
      (e) => e.service === 'social-graph-service' && /\/paths(\/|$)|\/trust-card(\/|$)/.test(e.path),
    );
    expect(sgPaths.length).toBe(3);
    for (const e of sgPaths) {
      expect(e.class).toBe('internal');
      expect(e.path.startsWith('/internal/')).toBe(true);
    }
    expect(entries.some((e) => e.path === '/network')).toBe(false);
    const sgProvides: unknown[] = registry.services['social-graph-service'].apis.provides;
    expect(sgProvides.some((p) => typeof p === 'string' && /\s\/network$/.test(p))).toBe(false);
  });

  describe('red cases', () => {
    const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

    it('fails when an in-scope entry is removed from a fixture copy', () => {
      const target = entries.find(
        (e) => e.service === 'community-service' && e.path === '/communities/:communityId/members',
      );
      expect(target).toBeDefined();
      const copy = clone(entries).filter((e) => key(e) !== key(target!));
      expect(findUnclassifiedPeopleReads(registry, copy)).toEqual([key(target!)]);
    });

    it('fails when an in-scope entry loses its allowlist in a fixture copy', () => {
      const copy = clone(entries);
      const target = copy.find((e) => e.service === 'request-service' && e.path === '/requests/feed')!;
      delete target.allowlist;
      expect(findUnboundEntries(copy)).toEqual([key(target)]);
    });

    it('fails when a registry copy adds an unclassified read under a people-data root', () => {
      const reg = clone(registry);
      reg.services['community-service'].apis.provides.push('GET /communities/:communityId/members/recent');
      expect(findUnclassifiedPeopleReads(reg, entries)).toEqual([
        'community-service GET /communities/:communityId/members/recent',
      ]);
    });

    it('does not flag a write under a people-data root', () => {
      const reg = clone(registry);
      reg.services['social-graph-service'].apis.provides.push('POST /invitations/resend');
      expect(findUnclassifiedPeopleReads(reg, entries)).toEqual([]);
    });
  });
});
