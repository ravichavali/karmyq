/**
 * Sprint 153 (R4, Codex PR round 2): the response half of the disclosure gate. Each people-data read in the
 * disclosure inventory has a service test titled `R4 response: GET <path>` (with ` (<case>)` for each entry in
 * its `response_cases`) that calls the real route and checks the body it sent with `responseOutsideAllowlists`.
 * The root gate checks those titles exist; this helper keeps each test's allowlists the inventory's own, ties
 * each check to the test titled for its read, and fails a titled test that checks no response.
 */
import * as fs from 'fs';
import * as path from 'path';
import { keysOutsideAllowlists, type PersonRowType, type ResponseViewer } from '../../../packages/shared/src/privacy/personFields';
import type { PersonBinding } from './person-binding';

interface InventoryEntry { service: string; method: string; path: string; allowlist?: PersonRowType[]; binding?: PersonBinding }

/** Every response test's title starts with this, then the inventoried path (and ` (<case>)`). */
export const R4_TITLE_PREFIX = 'R4 response: GET ';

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
  options: { viewer: ResponseViewer; envelope?: readonly string[]; opaque?: readonly string[] },
): string[] {
  assertTitledFor(routePath);
  return keysOutsideAllowlists(body, inventoryAllowlists(service, routePath), options);
}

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

const currentTestName = (): string | undefined =>
  (globalThis as { expect?: { getState?: () => { currentTestName?: string } } }).expect?.getState?.().currentTestName;

/** Tests in which a response check ran; a test titled as a response test must be one of them. */
const checkedIn = new Set<string>();
afterEach(() => {
  const name = currentTestName();
  if (name?.includes(R4_TITLE_PREFIX) && !checkedIn.has(name)) {
    throw new Error(`"${name}" is a response test but checked no response with responseOutsideAllowlists`);
  }
});

/** The inventory's routes for one file that registers its routes in a loop (the path-context routes). */
export function inventoryRoutesBoundTo(file: string): string[] {
  return inventory.endpoints
    .filter((e) => e.binding?.file === file)
    .map((e) => e.path);
}
