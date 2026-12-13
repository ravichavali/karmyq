/**
 * Sprint 153 (R4, Codex PR round 2): the response half of the disclosure gate. Each people-data read in the
 * disclosure inventory has a service test titled `R4 response: GET <path>` (with ` (<case>)` for each entry in
 * its `response_cases`) that calls the real route and checks the body it sent with `responseOutsideAllowlists`.
 * The root gate checks those titles exist; this helper keeps each test's allowlists the inventory's own, ties
 * each check to the test titled for its read, and fails a titled test that checks no response.
 */
import * as fs from 'fs';
import * as path from 'path';
import { keysOutsideAllowlists, RESPONSE_OPAQUE_KEYS, type PersonRowType, type ResponseViewer } from '../../../packages/shared/src/privacy/personFields';
import { ROOT } from './workspaces';
import type { PersonBinding } from './person-binding';

interface InventoryEntry {
  service: string; method: string; path: string; contract_test: string;
  allowlist?: PersonRowType[]; binding?: PersonBinding; response_cases?: string[];
}

/** Every response test's title starts with this, then the inventoried path (and ` (<case>)`). */
export const R4_TITLE_PREFIX = 'R4 response: GET ';

/** The `R4 response` test titles a bound entry's contract test must have: one per case, or one for the read. */
export function responseTitlesOf(entry: Pick<InventoryEntry, 'path' | 'response_cases'>): string[] {
  const base = `${R4_TITLE_PREFIX}${entry.path}`;
  return entry.response_cases?.length ? entry.response_cases.map((c) => `${base} (${c})`) : [base];
}

/** The inventoried path a response test's title names (`R4 response: GET <path> (<case>)` → `<path>`). */
export function routeOfTitle(title: string): string {
  if (!title.startsWith(R4_TITLE_PREFIX)) throw new Error(`not a response test title: ${title}`);
  return title.slice(R4_TITLE_PREFIX.length).replace(/ \(.*\)$/, '');
}

const inventory: { endpoints: InventoryEntry[] } = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../../fixtures/reputation-disclosure-inventory.json'), 'utf8'),
);

/** A key a people-data test plants on every row it mocks; it must never reach a response. */
export const R4_PROBE_KEY = 'r4_probe_column';

/** The allowlists the inventory names for one read; throws if the read is not inventoried. */
export function inventoryAllowlists(service: string, routePath: string): PersonRowType[] {
  const entry = inventory.endpoints.find((e) => e.service === service && e.method === 'GET' && e.path === routePath);
  if (!entry?.allowlist?.length) throw new Error(`no inventoried allowlists for ${service} GET ${routePath}`);
  return entry.allowlist;
}

/** Every key in `body` outside the read's inventoried allowlists (see keysOutsideAllowlists); [] passes. */
export function responseOutsideAllowlists(
  service: string,
  routePath: string,
  body: unknown,
  options: { viewer: ResponseViewer; envelope?: readonly string[]; opaque?: readonly string[]; allowEmpty?: readonly string[] },
): string[] {
  assertTitledFor(routePath);
  const { allowEmpty = [], ...check } = options;
  return [
    ...keysOutsideAllowlists(body, inventoryAllowlists(service, routePath), check),
    ...emptyListsIn(body, allowEmpty, new Set([...RESPONSE_OPAQUE_KEYS, ...(check.opaque ?? [])])),
  ];
}

/**
 * Codex PR round 3: an empty list proves nothing about what the route sends there, so a response check fails on
 * every empty array in the body unless the test names its full path in `allowEmpty` (`data.suggestedAsHelper.items`,
 * array indices left out): a list that holds no people data, or one the case cannot fill. A test therefore seeds each
 * people-data output its read builds. A people-data object that may be null or absent is not caught here: the test
 * asserts it is present.
 */
function emptyListsIn(body: unknown, allowEmpty: readonly string[], opaque: ReadonlySet<string>, at = 'body'): string[] {
  if (Array.isArray(body)) {
    if (body.length === 0) return allowEmpty.includes(withoutIndices(at)) ? [] : [`empty list: ${at}`];
    return body.flatMap((item, i) => emptyListsIn(item, allowEmpty, opaque, `${at}[${i}]`));
  }
  if (body && typeof body === 'object') {
    return Object.entries(body)
      .filter(([key, value]) => !opaque.has(key) && value !== null && typeof value === 'object')
      .flatMap(([key, value]) => emptyListsIn(value, allowEmpty, opaque, `${at}.${key}`));
  }
  return [];
}

/** `body.data.items[0].tags` → `data.items.tags`: the list's path, as `allowEmpty` names it. */
const withoutIndices = (at: string): string => at.replace(/\[\d+\]/g, '').replace(/^body\./, '');

/**
 * The root gate finds each response test by its title; this ties the title to the call, so a test titled for one
 * read cannot pass by checking another read's response, and the check runs only inside a test with that title.
 */
function assertTitledFor(routePath: string): void {
  const name = currentTestName();
  const title = `${R4_TITLE_PREFIX}${routePath}`;
  if (!name || !(name.endsWith(title) || name.includes(`${title} (`))) {
    throw new Error(`responseOutsideAllowlists(${routePath}) must run inside a test titled "${title}"; ran in "${name}"`);
  }
  checkedIn.add(name);
}

type JestState = { currentTestName?: string; testPath?: string };
const jestState = (): JestState | undefined =>
  (globalThis as { expect?: { getState?: () => JestState } }).expect?.getState?.();
const currentTestName = (): string | undefined => jestState()?.currentTestName;

/** Tests in which a response check ran; a test titled as a response test must be one of them. */
const checkedIn = new Set<string>();
afterEach(() => assertResponseTestChecked(currentTestName(), checkedIn));

/**
 * The per-test check: a test titled as a response test must have checked a response. It fails closed (Codex narrow
 * check): with no test name it can't tell, so it throws.
 */
export function assertResponseTestChecked(name: string | undefined, checked: ReadonlySet<string>): void {
  if (!name) throw new Error('r4-response: Jest gave no test name; cannot tell whether this was a response test');
  if (name.includes(R4_TITLE_PREFIX) && !checked.has(name)) {
    throw new Error(`"${name}" is a response test but checked no response with responseOutsideAllowlists`);
  }
}

/**
 * Codex PR round 3: the root gate reads titles from source, so a skipped case would keep its title and call there.
 * At the end of a contract test file, every response test the inventory requires of it must have run its check.
 * A run narrowed to some tests by name (`-t`) is not a full run, so it is not held to this.
 */
afterAll(() => assertRequiredResponseTestsRan({ testPath: jestState()?.testPath, narrowed: narrowedByName(), ran: checkedIn }));

/**
 * The end-of-file run check. It fails closed (Codex narrow check): when Jest gives no test file path, it can't tell
 * which tests the file owes, so it throws. Only a run Jest confirms as narrowed by name (`-t`) is exempt.
 */
export function assertRequiredResponseTestsRan({ testPath, narrowed, ran }: { testPath?: string; narrowed: boolean; ran: ReadonlySet<string> }): void {
  if (narrowed) return;
  if (!testPath) throw new Error('r4-response: Jest gave no test file path; cannot tell which response tests this file owes');
  // Both sides resolved through symlinks, so a symlinked checkout compares like for like.
  const relative = path.relative(realPath(ROOT), realPath(testPath));
  // A path outside the repo would match no inventory entry and so owe nothing; fail rather than pass.
  if (relative.split(path.sep)[0] === '..' || path.isAbsolute(relative)) {
    throw new Error(`r4-response: test file ${testPath} is outside the repo root ${ROOT}`);
  }
  const file = relative.split(path.sep).join('/');
  const missing = inventory.endpoints
    .filter((e) => e.binding && e.contract_test === file)
    .flatMap(responseTitlesOf)
    .filter((title) => ![...ran].some((name) => name === title || name.endsWith(` ${title}`)));
  if (missing.length) throw new Error(`${file}: required response tests did not run a check: ${missing.join('; ')}`);
}

/**
 * A path with symlinks resolved (native, as Jest resolves its rootDir; see workspaces.ts on Windows short paths), or
 * as given when it does not exist.
 */
const realPath = (p: string): string => {
  try { return fs.realpathSync.native(p); } catch { return path.resolve(p); }
};

/** Whether Jest's runner holds a test-name pattern (`-t`, in any form, in any worker, or set in watch mode). */
const narrowedByName = (): boolean => {
  const stateKey = Object.getOwnPropertySymbols(globalThis).find((sym) => sym.description === 'JEST_STATE_SYMBOL');
  if (!stateKey) throw new Error('r4-response: Jest runner state not found; cannot tell a full run from a narrowed one');
  return Boolean((globalThis as unknown as Record<symbol, { testNamePattern?: RegExp | null }>)[stateKey]?.testNamePattern);
};

/** The inventory's routes for one file that registers its routes in a loop (the path-context routes). */
export function inventoryRoutesBoundTo(file: string): string[] {
  return inventory.endpoints
    .filter((e) => e.binding?.file === file)
    .map((e) => e.path);
}
