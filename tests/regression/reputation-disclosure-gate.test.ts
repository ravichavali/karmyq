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
 * list, community detail and lists, norms, links, fusion detail, trust graph, relationship context,
 * invitations, the context path routes, the feeds, conversations) must be in the inventory; every
 * non-internal entry under those roots names the shared person-fields allowlists its response is
 * projected through and a binding that proves its own handler applies each one; and every other GET in
 * a bound handler file is inventoried or exempted with a reason.
 *
 * Codex PR round 2: a binding proves only that the projection is called. Each bound entry's contract test
 * also has an `R4 response: GET <path>` test (one per `response_cases` entry for a handler with branches)
 * that calls the real route over rows carrying extra columns and checks every key of the body it sent
 * against the entry's allowlists (tests/regression/helpers/r4-response.ts). A handler that calls the
 * projection and sends the original row fails there. Routes registered in a loop are compared with the
 * inventory at runtime in their contract test (`inventoryRoutesBoundTo`).
 */
import * as fs from 'fs';
import * as path from 'path';
import * as Disclosure from '../../packages/shared/src/schemas/reputationDisclosure';
import * as RelationshipContext from '../../packages/shared/src/schemas/relationshipContext';
import { PERSON_FIELD_ALLOWLISTS, PERSON_NESTED_TYPES } from '../../packages/shared/src/privacy/personFields';
import {
  checkBinding,
  escape,
  registeredRoutes,
  type PersonBinding,
  type ReadSource,
} from './helpers/person-binding';
import { assertRequiredResponseTestsRan, assertResponseTestChecked, responseOutsideAllowlists, responseTitlesOf } from './helpers/r4-response';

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
  /** Sprint 153 (R4): the handler that serves the read and the path each allowlist takes to it. */
  binding?: PersonBinding;
  /** Codex PR round 2: the handler's branches, each with its own `R4 response` test. */
  response_cases?: string[];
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
  /^\/communities\/my\/communities$/, // the caller's own communities
  /^\/communities\/:[^/]+$/, // community detail
  /^\/communities\/:[^/]+\/members(\/|$)/, // member list
  /^\/communities\/:[^/]+\/norms(\/|$)/, // norms and their approvals
  /^\/communities\/:[^/]+\/links$/, // community links
  /^\/communities\/:[^/]+\/fusions\/:[^/]+$/, // fusion detail
  /^\/communities\/:[^/]+\/emergency(\/|$)/, // emergency radio mode (Sprint 158)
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
  /^\/requests\/curated$/, // the curated feeds (every view)
  /^\/requests\/community\/:[^/]+\/(pulse|open-asks)$/,
  /^\/requests\/offered-awaiting$/,
  /\/dibs-candidate$/,
  /^\/conversations(\/|$)/, // conversations and their messages
  /^\/match\/:[^/]+$/, // a match's conversation
];
const underPeopleRoot = (p: string) => PEOPLE_DATA_ROOTS.some((re) => re.test(p));

const inScopeOf = (list: Entry[]) => list.filter((e) => underPeopleRoot(e.path) && e.class !== 'internal');

/** In-scope entries (under a people-data root, not internal) with no allowlist, an empty one, or no binding. */
function findUnboundEntries(list: Entry[]): string[] {
  return inScopeOf(list).filter((e) => !e.allowlist?.length || !e.binding).map(key);
}

/** GET reads registered under a people-data root that have no inventory entry for that service. */
function findUnclassifiedPeopleReads(reg: any, list: Entry[]): string[] {
  const inventoryKeys = new Set(list.map(key));
  const out: string[] = [];
  for (const [service, cfg] of Object.entries<any>(reg.services)) {
    for (const p of (cfg.apis && cfg.apis.provides) || []) {
      const raw: string = typeof p === 'string' ? p : `${p.method || ''} ${p.path || ''}`;
      // A registry entry with no method may be a read, so it counts as one (fail closed).
      // A path written without its leading slash still counts (fail closed).
      const m = raw.trim().match(/^(?:(GET|POST|PUT|DELETE|PATCH)\s+)?(\S+)/i);
      if (!m || (m[1] && m[1].toUpperCase() !== 'GET')) continue;
      const route = m[2].startsWith('/') ? m[2] : `/${m[2]}`;
      const k = key({ service, method: 'GET', path: route });
      if (underPeopleRoot(route) && !inventoryKeys.has(k)) out.push(k);
    }
  }
  return out;
}

const sourceCache = new Map<string, string | null>();
const readRepo: ReadSource = (rel) => {
  if (!sourceCache.has(rel)) {
    const full = path.join(ROOT, rel);
    sourceCache.set(rel, fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null);
  }
  return sourceCache.get(rel)!;
};
const nestedOf = (name: string): string[] =>
  Object.values((PERSON_NESTED_TYPES as Record<string, Record<string, string> | undefined>)[name] ?? {});

type Exemption = { file: string; route: string; reason: string };
const exemptions: Exemption[] = inventory.people_read_exemptions ?? [];

/** GETs registered in a bound handler file that no binding and no exemption accounts for. */
function findUnboundHandlerReads(list: Entry[], exempt: Exemption[], read: ReadSource): string[] {
  const accounted = new Map<string, Set<string>>();
  const note = (file: string, route: string) => {
    if (!accounted.has(file)) accounted.set(file, new Set());
    accounted.get(file)!.add(route);
  };
  for (const e of list) {
    if (!e.binding || (e.binding.method ?? 'get').toLowerCase() !== 'get') continue;
    note(e.binding.file, e.binding.route);
  }
  for (const x of exempt) note(x.file, x.route);
  const out: string[] = [];
  for (const [file, routes] of accounted) {
    const source = read(file) ?? '';
    // A file that registers routes in a loop (pathContext.ts) has no literal `.get('…'` to check; its contract
    // test compares the registered routes with the inventory at runtime (findUnderivedLoopRoutes).
    for (const route of registeredRoutes(source)) if (!routes.has(route)) out.push(`${file} GET ${route}`);
  }
  return out;
}

/**
 * Whether `source` has a test titled `title`: the title, then a closing quote or ` (` (a case). A title with a
 * longer path (`/communities/:id` for `/communities`) does not count. At runtime, responseOutsideAllowlists
 * checks it runs inside the test titled for the read it checks.
 */
const hasTitle = (source: string, title: string) => ["'", '"', '`', ' ('].some((end) => source.includes(title + end));

/** Source with its comments removed, so a title or call that is only commented out does not count. */
const withoutComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');

/**
 * Codex PR round 3: a skipped, focused or todo test keeps its title and call in the source. A contract test may
 * use none of these forms; at runtime, r4-response.ts also fails a file whose required response tests did not run.
 */
const NARROWING_FORM = /\b(?:it|test|describe)(?:\.\w+|\([^)]*\))*\.(skip|only|todo|failing)\b|(?:^|[^.\w'"`])(xit|xtest|xdescribe|fit|fdescribe)\s*\(/m;
/** The narrowing form a source uses (`.skip`, `xit`), or undefined. */
const narrowingForm = (source: string): string | undefined => {
  const m = source.match(NARROWING_FORM);
  return m ? (m[1] ? `.${m[1]}` : m[2]) : undefined;
};

/** Bound entries whose contract test lacks an `R4 response` title, or never checks a body against the inventory. */
function findMissingResponseTests(list: Entry[], read: ReadSource): string[] {
  const out: string[] = [];
  const sources = new Map<string, string>();
  for (const e of inScopeOf(list).filter((x) => x.binding)) {
    let source = sources.get(e.contract_test);
    if (source === undefined) {
      // File-level checks run once per contract test.
      source = withoutComments(read(e.contract_test) ?? '');
      sources.set(e.contract_test, source);
      const narrowing = narrowingForm(source);
      if (narrowing) out.push(`${e.contract_test}: uses ${narrowing}, which can keep a required response test from running`);
    }
    if (!/\bresponseOutsideAllowlists\(/.test(source)) out.push(`${key(e)}: ${e.contract_test} checks no response`);
    for (const title of responseTitlesOf(e)) {
      if (!hasTitle(source, title)) out.push(`${key(e)}: no test titled "${title}"`);
    }
  }
  return out;
}

/** Files that register bound routes in a loop whose contract tests do not compare them with the inventory. */
function findUnderivedLoopRoutes(list: Entry[], read: ReadSource): string[] {
  const out = new Set<string>();
  for (const e of list.filter((x) => x.binding?.start)) {
    const call = new RegExp(`inventoryRoutesBoundTo\\(\\s*['"\`]${escape(e.binding!.file)}['"\`]`);
    if (!call.test(read(e.contract_test) ?? '')) out.add(`${e.binding!.file} (${e.contract_test})`);
  }
  return [...out];
}

describe('reputation disclosure gate — people data is bound to a shared allowlist (Sprint 153, AC6)', () => {
  const ALLOWLIST_NAMES = new Set(Object.keys(PERSON_FIELD_ALLOWLISTS));
  const bound = entries.filter((e) => Array.isArray(e.allowlist));

  it('covers the people-data endpoints this sprint changes or adds', () => {
    const inScope = inScopeOf(entries);
    // member list, community detail and list, trust graph, memory, invitations, context paths,
    // relationship context, the feed and the dibs candidate
    expect(inScope.length).toBeGreaterThanOrEqual(37);
  });

  it.each(bound.map((e) => [key(e), e] as const))('%s names allowlists that exist', (_k, entry) => {
    for (const name of entry.allowlist!) expect(ALLOWLIST_NAMES.has(name)).toBe(true);
  });

  it('every in-scope entry names at least one allowlist and binds it to its handler', () => {
    expect(findUnboundEntries(entries)).toEqual([]);
  });

  it.each(bound.filter((e) => e.binding).map((e) => [key(e), e] as const))(
    '%s: its handler projects through each named allowlist',
    (_k, entry) => {
      expect(checkBinding(entry.binding!, entry.allowlist!, nestedOf, readRepo)).toEqual([]);
    },
  );

  it('every bound entry has an R4 response test per branch that checks the body it sends (Codex PR round 2)', () => {
    expect(findMissingResponseTests(entries, readRepo)).toEqual([]);
  });

  it('routes registered in a loop are compared with the inventory at runtime (Codex PR round 2)', () => {
    expect(entries.some((e) => e.binding?.start)).toBe(true);
    expect(findUnderivedLoopRoutes(entries, readRepo)).toEqual([]);
  });

  it('every GET in a bound handler file is inventoried or exempted with a reason', () => {
    expect(findUnboundHandlerReads(entries, exemptions, readRepo)).toEqual([]);
  });

  it('every exemption names a read that exists and gives a reason', () => {
    for (const x of exemptions) {
      expect(x.reason.length).toBeGreaterThan(10);
      expect(registeredRoutes(readRepo(x.file) ?? '')).toContain(x.route);
    }
  });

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
    it('a response check run outside the test titled for its read throws', () => {
      expect(() => responseOutsideAllowlists('community-service', '/communities', {}, { viewer: { id: 'u', audiences: ['member'] } }))
        .toThrow(/must run inside a test titled "R4 response: GET \/communities"/);
    });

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

    it('fails when an in-scope entry loses its binding or names an empty allowlist in a fixture copy', () => {
      const copy = clone(entries);
      const unbound = copy.find((e) => e.service === 'request-service' && e.path === '/requests/feed')!;
      const empty = copy.find((e) => e.service === 'social-graph-service' && e.path === '/invitations/stats')!;
      delete unbound.binding;
      empty.allowlist = [];
      expect(findUnboundEntries(copy).sort()).toEqual([key(unbound), key(empty)].sort());
    });

    it('fails when a registry copy adds an unclassified read under a people-data root', () => {
      const reg = clone(registry);
      reg.services['community-service'].apis.provides.push('GET /communities/:communityId/members/recent');
      expect(findUnclassifiedPeopleReads(reg, entries)).toEqual([
        'community-service GET /communities/:communityId/members/recent',
      ]);
    });

    it('fails when a registry copy adds a read under a people-data root without its leading slash', () => {
      const reg = clone(registry);
      reg.services['community-service'].apis.provides.push('GET communities/:communityId/members/recent');
      expect(findUnclassifiedPeopleReads(reg, entries)).toEqual(['community-service GET /communities/:communityId/members/recent']);
    });

    it('fails when a handler stops projecting, though the allowlist name stays in the same file', () => {
      const entry = entries.find((e) => e.service === 'community-service' && e.path === '/communities/:id/norms/:normId')!;
      const file = entry.binding!.file;
      const original = readRepo(file)!;
      expect(checkBinding(entry.binding!, entry.allowlist!, nestedOf, readRepo)).toEqual([]);
      // the detail handler returns the raw norm; the list handler above still names 'norm'
      const edited = original.replace('data: projectPersonRow(\'norm\', audiences, norm),', 'data: norm,');
      expect(edited).not.toBe(original);
      expect(edited).toContain("projectPersonRow('norm'");
      const read: ReadSource = (rel) => (rel === file ? edited : readRepo(rel));
      expect(checkBinding(entry.binding!, entry.allowlist!, nestedOf, read)).toEqual([
        `${file} /:communityId/norms/:normId -> norm via []: the last block does not project through norm`,
      ]);
    });

    it('fails when a shared producer swaps its allowlist, though the name stays elsewhere in the file', () => {
      const entry = entries.find((e) => e.service === 'community-service' && e.path === '/communities/:communityId/members')!;
      const producer = 'services/community-service/src/utils/memberVisibility.ts';
      const original = readRepo(producer)!;
      const edited = original.replace(".map((row) => projectPersonRow('member',", ".map((row) => projectPersonRow('community',")
        + "\n// 'member' still appears here\n";
      expect(edited).not.toBe(original);
      const read: ReadSource = (rel) => (rel === producer ? edited : readRepo(rel));
      expect(checkBinding(entry.binding!, entry.allowlist!, nestedOf, read).join('\n'))
        .toMatch(/the last block does not project through member/);
    });

    it('fails when a hop in the chain is no longer called by the handler', () => {
      const entry = entries.find((e) => e.service === 'request-service' && e.path === '/requests/offered-awaiting')!;
      const file = entry.binding!.file;
      const original = readRepo(file)!;
      const edited = original.replace(
        'const offeredAwaiting = await fetchOfferedAwaiting(userId, 50);',
        'const offeredAwaiting = await rawOfferedAwaiting(userId, 50);',
      );
      expect(edited).not.toBe(original);
      const read: ReadSource = (rel) => (rel === file ? edited : readRepo(rel));
      expect(checkBinding(entry.binding!, entry.allowlist!, nestedOf, read).join('\n'))
        .toMatch(/fetchOfferedAwaiting is not reached/);
    });

    it('fails when a hop or a projection survives only in a comment', () => {
      const entry = entries.find((e) => e.service === 'request-service' && e.path === '/requests/curated')!;
      const file = entry.binding!.file;
      const original = readRepo(file)!;
      // The community feed stops calling the pulse producer; a comment still names it and its projection.
      const edited = original.replace(
        'const pulse = await fetchCommunityPulse(communityId);\n',
        "const pulse = null as any; // fetchCommunityPulse(communityId) projectPersonRows('community_helper'\n",
      );
      expect(edited).not.toBe(original);
      const read: ReadSource = (rel) => (rel === file ? edited : readRepo(rel));
      expect(checkBinding(entry.binding!, entry.allowlist!, nestedOf, read).join('\n'))
        .toMatch(/fetchCommunityPulse is not reached/);
    });

    it('fails when a wrapper is handed another allowlist name', () => {
      const entry = entries.find((e) => e.service === 'community-service' && e.path === '/communities/:id/fusions/:fusionId')!;
      const file = entry.binding!.file;
      const original = readRepo(file)!;
      // the detail handler's call (the writes above it keep 'fusion_proposal')
      const call = "getFusionMemberCount(proposal.community_b_id),\n      shapePartyRow('fusion_proposal', proposal, userId),";
      expect(original.split(call).length).toBe(2);
      const edited = original.replace(call, call.replace("'fusion_proposal'", "'community_link'"));
      expect(edited).toContain("shapePartyRow('fusion_proposal'");
      const read: ReadSource = (rel) => (rel === file ? edited : readRepo(rel));
      expect(checkBinding(entry.binding!, entry.allowlist!, nestedOf, read).join('\n'))
        .toMatch(/the last block does not project through fusion_proposal/);
    });

    it('fails when an allowlist is named but neither bound nor nested in a bound one', () => {
      const entry = clone(entries.find((e) => e.service === 'messaging-service' && e.path === '/conversations')!);
      entry.allowlist!.push('member');
      expect(checkBinding(entry.binding!, entry.allowlist!, nestedOf, readRepo)).toEqual([
        '/conversations: member is neither bound nor nested in a bound allowlist',
      ]);
    });

    it('fails when a bound handler file gains a GET that is neither inventoried nor exempted', () => {
      const file = 'services/community-service/src/routes/norms.ts';
      const read: ReadSource = (rel) =>
        rel === file ? `${readRepo(file)}\nrouter.get('/:communityId/norms/:normId/history', handler);\n` : readRepo(rel);
      expect(findUnboundHandlerReads(entries, exemptions, read)).toEqual([
        `${file} GET /:communityId/norms/:normId/history`,
      ]);
    });

    it('fails when a contract test loses an R4 response title, or has only a longer path\'s', () => {
      const entry = entries.find((e) => e.service === 'community-service' && e.path === '/communities')!;
      const file = entry.contract_test;
      const original = readRepo(file)!;
      const edited = original.replace("'R4 response: GET /communities'", "'R4 response: GET /communities/:x'");
      expect(edited).not.toBe(original);
      const read: ReadSource = (rel) => (rel === file ? edited : readRepo(rel));
      expect(findMissingResponseTests(entries, read)).toEqual([
        'community-service GET /communities: no test titled "R4 response: GET /communities"',
      ]);
    });

    it('fails when a branch of a handler with response cases has no R4 response test', () => {
      const entry = entries.find((e) => e.service === 'request-service' && e.path === '/requests/curated')!;
      const file = entry.contract_test;
      const original = readRepo(file)!;
      const edited = original.replace("'R4 response: GET /requests/curated (view=home)'", "'curated home'");
      expect(edited).not.toBe(original);
      const read: ReadSource = (rel) => (rel === file ? edited : readRepo(rel));
      expect(findMissingResponseTests(entries, read)).toEqual([
        'request-service GET /requests/curated: no test titled "R4 response: GET /requests/curated (view=home)"',
      ]);
    });

    it('fails when a contract test names the read but checks no response body', () => {
      const entry = entries.find((e) => e.service === 'messaging-service' && e.path === '/match/:matchId')!;
      const file = entry.contract_test;
      const edited = readRepo(file)!.replace(/responseOutsideAllowlists\(/g, 'keysOf(');
      const read: ReadSource = (rel) => (rel === file ? edited : readRepo(rel));
      expect(findMissingResponseTests(entries, read)).toContain(`messaging-service GET /match/:matchId: ${file} checks no response`);
    });

    it('fails when the title and the check are only commented out', () => {
      const entry = entries.find((e) => e.service === 'messaging-service' && e.path === '/match/:matchId')!;
      const file = entry.contract_test;
      const edited = '// it(\'R4 response: GET /match/:matchId\', () => responseOutsideAllowlists(...));\n'
        + '/* responseOutsideAllowlists( */\n';
      const read: ReadSource = (rel) => (rel === file ? edited : readRepo(rel));
      expect(findMissingResponseTests(entries, read)).toEqual(expect.arrayContaining([
        `messaging-service GET /match/:matchId: ${file} checks no response`,
        'messaging-service GET /match/:matchId: no test titled "R4 response: GET /match/:matchId"',
      ]));
    });

    it('R4 response: GET /requests/feed (an empty list fails the check, Codex PR round 3)', () => {
      const viewer = { id: 'viewer', audiences: ['member'] as const };
      const body = { success: true, data: { items: [], count: 0 } };
      expect(responseOutsideAllowlists('request-service', '/requests/feed', body, { viewer }))
        .toEqual(['empty list: body.data.items']);
      expect(responseOutsideAllowlists('request-service', '/requests/feed', body, { viewer, allowEmpty: ['data.items'] }))
        .toEqual([]);
      // A key alone does not excuse a list of that name elsewhere in the body.
      const nested = { success: true, data: { items: [], more: { items: [] } } };
      expect(responseOutsideAllowlists('request-service', '/requests/feed', nested, { viewer, envelope: ['success', 'data', 'items', 'more'], allowEmpty: ['data.items'] }))
        .toEqual(['empty list: body.data.more.items']);
    });

    it('does not take a property or a word for a narrowing form (Codex PR round 3)', () => {
      const entry = entries.find((e) => e.service === 'messaging-service' && e.path === '/match/:matchId')!;
      const file = entry.contract_test;
      const edited = `${readRepo(file)!}\nconst a = { description: 'a good fit', only: req.query.only, skip: options.skip };\n`;
      const read: ReadSource = (rel) => (rel === file ? edited : readRepo(rel));
      expect(findMissingResponseTests(entries, read)).toEqual([]);
    });

    it('fails closed when Jest gives no test file path, unless the run is narrowed by name (Codex narrow check)', () => {
      expect(() => assertRequiredResponseTestsRan({ testPath: undefined, narrowed: false, ran: new Set() }))
        .toThrow('Jest gave no test file path');
      expect(() => assertRequiredResponseTestsRan({ testPath: undefined, narrowed: true, ran: new Set() })).not.toThrow();
      expect(() => assertRequiredResponseTestsRan({ testPath: path.join(ROOT, '..', 'elsewhere.test.ts'), narrowed: false, ran: new Set() }))
        .toThrow('outside the repo root');
    });

    it('fails a response test with no name, or one that checked no response (Codex narrow check)', () => {
      expect(() => assertResponseTestChecked(undefined, new Set())).toThrow('Jest gave no test name');
      expect(() => assertResponseTestChecked('R4 response: GET /match/:matchId', new Set())).toThrow('checked no response');
      expect(() => assertResponseTestChecked('R4 response: GET /match/:matchId', new Set(['R4 response: GET /match/:matchId']))).not.toThrow();
      expect(() => assertResponseTestChecked('an ordinary test', new Set())).not.toThrow();
    });

    it('fails a contract file whose required response tests did not run (Codex PR round 3)', () => {
      const testPath = path.join(ROOT, 'services/messaging-service/tests/regression/sprint-153-participant-allowlist.test.ts');
      const owed = ['/conversations', '/conversations/:conversationId', '/conversations/:conversationId/messages', '/match/:matchId']
        .map((p) => `R4 response: GET ${p}`);
      expect(() => assertRequiredResponseTestsRan({ testPath, narrowed: false, ran: new Set(owed.slice(1)) }))
        .toThrow('required response tests did not run a check: R4 response: GET /conversations');
      expect(() => assertRequiredResponseTestsRan({ testPath, narrowed: false, ran: new Set(owed.map((t) => `a describe block ${t}`)) })).not.toThrow();
    });

    it.each([
      ['.skip', "it.skip('R4 response: GET /match/:matchId'"],
      ['xit', "xit('R4 response: GET /match/:matchId'"],
      ['.only', "describe.only('R4 response'"],
      ['.todo', "it.todo('R4 response: GET /match/:matchId'"],
      ['.skip', "it.each(cases).skip('R4 response: GET /match/:matchId'"],
      ['fit', "fit('R4 response: GET /match/:matchId'"],
    ])('fails when a contract test uses %s (Codex PR round 3)', (shown, form) => {
      const entry = entries.find((e) => e.service === 'messaging-service' && e.path === '/match/:matchId')!;
      const file = entry.contract_test;
      const edited = `${readRepo(file)!}\n${form}, () => {});\n`;
      const read: ReadSource = (rel) => (rel === file ? edited : readRepo(rel));
      expect(findMissingResponseTests(entries, read)).toEqual([
        `${file}: uses ${shown}, which can keep a required response test from running`,
      ]);
    });

    it('fails when the loop-registered routes are no longer compared with the inventory', () => {
      const entry = entries.find((e) => e.binding?.start)!;
      const file = entry.contract_test;
      const edited = readRepo(file)!.replace(/inventoryRoutesBoundTo\(/g, 'routesOf(');
      const read: ReadSource = (rel) => (rel === file ? edited : readRepo(rel));
      expect(findUnderivedLoopRoutes(entries, read)).toEqual([`${entry.binding!.file} (${file})`]);
    });

    it('counts a registry entry with no method as a read', () => {
      const reg = clone(registry);
      reg.services['community-service'].apis.provides.push('/communities/:id/norms/:normId/history');
      expect(findUnclassifiedPeopleReads(reg, entries)).toEqual([
        'community-service GET /communities/:id/norms/:normId/history',
      ]);
    });

    it('does not flag a write under a people-data root', () => {
      const reg = clone(registry);
      reg.services['social-graph-service'].apis.provides.push('POST /invitations/resend');
      expect(findUnclassifiedPeopleReads(reg, entries)).toEqual([]);
    });
  });
});
