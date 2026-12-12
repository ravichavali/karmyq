// Sprint 152 PR B, Task B4 (spec B1 contract, proposal P1; AC3, AC3a; Codex R1-7, R2-2 to R2-5, R3-2, R3-3): the symbol
// scanner behind ADR_SYMBOL_MISSING and ADR_SYMBOL_UNREFERENCED. These cases call the scanner on in-memory files; the
// graph and CLI wiring are in sprint-152-realizes, sprint-152-inputs and sprint-152-integration.
export {}; // a module, so its top-level names do not collide with other suites'

type Diagnostic = { code: string; severity: string; message: string; evidence: { path: string; line: number }[] };
type Scan = { diagnostics: Diagnostic[]; notes: { path: string; kind: string }[]; stats: { files: number; ms: number } };
const { scanSymbols } = require('../knowledge-graph/symbols') as {
  scanSymbols(options: Record<string, unknown>): Scan;
};

const LINK = 'docs/adr/ADR-001-request-parser.realizes.json';
// The live resolution config's shapes (apps/*/tsconfig.json, packages/shared/package.json), trimmed.
const CONFIG = [
  { path: 'apps/frontend/tsconfig.json', text: JSON.stringify({ compilerOptions: { paths: { '@/*': ['./src/*'] } } }) },
  { path: 'apps/landing/tsconfig.json', text: JSON.stringify({ compilerOptions: { paths: { '@/*': ['./src/*'] } } }) },
  {
    path: 'apps/mobile/tsconfig.json',
    // Comments and a trailing comma, as tsconfig allows.
    text: `{\n  // mobile\n  "compilerOptions": { "paths": { "@/*": ["./*"], "@/services/*": ["./services/*"], "@/shared/*": ["../../packages/shared/*"], } }\n}\n`,
  },
  {
    path: 'packages/shared/package.json',
    text: JSON.stringify({
      main: './dist/index.js',
      typesVersions: { '*': {
        'utils/logger': ['utils/logger.ts'],
        'schemas/ui': ['src/schemas/ui/index.ts'],
        'schemas/requests': ['src/schemas/requests/index.ts'],
      } },
    }),
  },
];

const DECLARING = 'apps/frontend/src/lib/requestParser.ts';

function scan(files: Record<string, string>, symbols: [string, string][], { tracked = [] as string[] } = {}): Scan {
  return scanSymbols({
    symbols: symbols.map(([path, name], index) => ({ adr: 'ADR-001', path, name, evidence: { path: LINK, line: 5 + index } })),
    productFiles: Object.entries(files).map(([path, text]) => ({ path, text })),
    configFiles: CONFIG,
    tracked: [...Object.keys(files), ...CONFIG.map(file => file.path), ...tracked],
  });
}
const codes = (result: Scan) => result.diagnostics.map(item => item.code);
const kinds = (result: Scan) => result.notes.map(note => `${note.kind} ${note.path}`);

describe('Sprint 152 B4 symbol scan: declarations', () => {
  test.each([
    ['a function', 'export function target() { return 1; }', 'import { target } from "./requestParser";'],
    ['a class', 'export class target {}', 'import { target } from "./requestParser";'],
    ['an enum', 'export enum target { A }', 'import { target } from "./requestParser";'],
    ['a const', 'export const target = 1;', 'import { target } from "./requestParser";'],
    ['an unexported let, exported by a specifier', 'let target = 1;\nexport { target };', 'import { target } from "./requestParser";'],
    ['an interface', 'export interface target { a: string }', 'import type { target } from "./requestParser";'],
    ['a type alias', 'export type target = string;', 'import { type target } from "./requestParser";'],
  ])('%s is declared, and referenced by an import from another product file', (_label, declaring, importing) => {
    const result = scan({ [DECLARING]: declaring, 'apps/frontend/src/lib/use.ts': `${importing}\nexport const x = 1;\n` }, [[DECLARING, 'target']]);
    expect(result.diagnostics).toEqual([]);
  });

  test('a name declared only inside a function is not declared', () => {
    const result = scan({ [DECLARING]: 'export function outer() { function target() {} return target; }' }, [[DECLARING, 'target']]);
    expect(result.diagnostics).toEqual([{
      code: 'ADR_SYMBOL_MISSING', severity: 'warning',
      message: `ADR-001 names target, which ${DECLARING} does not declare`,
      evidence: [{ path: LINK, line: 5 }],
    }]);
  });

  test('a symbol in a file that is not tracked product code is missing', () => {
    const result = scan({}, [['apps/frontend/src/lib/__tests__/helper.ts', 'target']]);
    expect(result.diagnostics.map(item => item.message))
      .toEqual(['ADR-001 names target in apps/frontend/src/lib/__tests__/helper.ts, which is not a tracked product file']);
  });

  test.each([
    ['export { name } from', "export { target } from './inner';"],
    ['export { x as name } from', "export { original as target } from './inner';"],
    ['export type { name } from (packages/shared/index.ts:15 shape)', "export type { target } from './inner';"],
  ])('a name only re-exported with %s is missing, and the evidence names the declaring module', (_label, line) => {
    const result = scan({
      [DECLARING]: `${line}\n`,
      'apps/frontend/src/lib/inner.ts': 'export function target() {}\nexport function original() {}\n',
    }, [[DECLARING, 'target']]);
    expect(result.diagnostics.map(item => item.message))
      .toEqual([`ADR-001 names target, which ${DECLARING} does not declare; it re-exports it from apps/frontend/src/lib/inner.ts`]);
  });
});

describe('Sprint 152 B4 symbol scan: export specifiers (Codex R3-3)', () => {
  const declaring = 'function x() {}\nexport { x as target };\n';

  test('a runtime x aliased as target and imported only with import type keeps the warning', () => {
    const result = scan({ [DECLARING]: declaring, 'apps/frontend/src/a.ts': "import type { target } from './lib/requestParser';\n" }, [[DECLARING, 'target']]);
    expect(codes(result)).toEqual(['ADR_SYMBOL_UNREFERENCED']);
  });

  test('the same alias with a value import is referenced', () => {
    const result = scan({ [DECLARING]: declaring, 'apps/frontend/src/a.ts': "import { target } from './lib/requestParser';\n" }, [[DECLARING, 'target']]);
    expect(result.diagnostics).toEqual([]);
  });
});

describe('Sprint 152 B4 symbol scan: resolution, each paired with a non-match', () => {
  const declaring = { [DECLARING]: 'export function target() {}\n' };
  const unreferenced = (files: Record<string, string>) => codes(scan({ ...declaring, ...files }, [[DECLARING, 'target']]));

  test('a relative path, with and without an extension', () => {
    expect(unreferenced({ 'apps/frontend/src/a.ts': "import { target } from './lib/requestParser';" })).toEqual([]);
    expect(unreferenced({ 'apps/frontend/src/a.ts': "import { target } from './lib/requestParser.js';" })).toEqual([]);
    expect(unreferenced({ 'apps/frontend/src/a.ts': "import { target } from './lib/other';", 'apps/frontend/src/lib/other.ts': 'export function target() {}' }))
      .toEqual(['ADR_SYMBOL_UNREFERENCED']);
  });

  test('index probing through a barrel that re-exports the declaring module', () => {
    const barrel = { 'apps/frontend/src/lib/index.ts': "export * from './requestParser';\n" };
    expect(unreferenced({ ...barrel, 'apps/frontend/src/a.ts': "import { target } from './lib';" })).toEqual([]);
    // The barrel alone is not a reference.
    expect(unreferenced(barrel)).toEqual(['ADR_SYMBOL_UNREFERENCED']);
  });

  test('a named re-export chain leads to the declaring module', () => {
    expect(unreferenced({
      'apps/frontend/src/lib/index.ts': "export { target as parse } from './requestParser';\n",
      'apps/frontend/src/a.ts': "import { parse } from './lib';",
    })).toEqual([]);
  });

  test('the frontend @/ alias, and the same specifier from an app whose alias maps elsewhere', () => {
    expect(unreferenced({ 'apps/frontend/src/app/page.tsx': "import { target } from '@/lib/requestParser';" })).toEqual([]);
    expect(unreferenced({ 'apps/landing/src/app/page.tsx': "import { target } from '@/lib/requestParser';" })).toEqual(['ADR_SYMBOL_UNREFERENCED']);
  });

  test('the mobile @/services alias from apps/mobile/app, and the same specifier from the frontend', () => {
    const mobile = 'apps/mobile/services/api.ts';
    const files = { [mobile]: 'export function target() {}\n' };
    expect(codes(scan({ ...files, 'apps/mobile/app/(tabs)/index.tsx': "import { target } from '@/services/api';" }, [[mobile, 'target']]))).toEqual([]);
    expect(codes(scan({ ...files, 'apps/frontend/src/a.ts': "import { target } from '@/services/api';" }, [[mobile, 'target']])))
      .toEqual(['ADR_SYMBOL_UNREFERENCED']);
  });

  test('an alias copies a $ in the import path as written (CodeQL alert 687)', () => {
    const dollar = 'apps/frontend/src/lib/a$&b.ts';
    const files = { [dollar]: 'export function target() {}\n', 'apps/frontend/src/a.ts': "import { target } from '@/lib/a$&b';" };
    expect(codes(scan(files, [[dollar, 'target']]))).toEqual([]);
  });

  const LOGGER = 'packages/shared/utils/logger.ts';
  const UI = 'packages/shared/src/schemas/ui/index.ts';
  const shared = { [LOGGER]: 'export function target() {}\n', [UI]: 'export const uiSchema = 1;\n' };

  test('the mobile @/shared alias', () => {
    expect(codes(scan({ ...shared, 'apps/mobile/app/index.tsx': "import { target } from '@/shared/utils/logger';" }, [[LOGGER, 'target']]))).toEqual([]);
  });

  test('@karmyq/shared subpaths through typesVersions, and an unmapped subpath', () => {
    expect(codes(scan({ ...shared, 'apps/frontend/src/a.ts': "import { target } from '@karmyq/shared/utils/logger';" }, [[LOGGER, 'target']]))).toEqual([]);
    expect(codes(scan({ ...shared, 'apps/frontend/src/a.ts': "import { uiSchema } from '@karmyq/shared/schemas/ui';" }, [[UI, 'uiSchema']]))).toEqual([]);
    const unmapped = scan({ ...shared, 'apps/frontend/src/a.ts': "import { target } from '@karmyq/shared/utils/other';" }, [[LOGGER, 'target']]);
    expect(codes(unmapped)).toEqual(['ADR_SYMBOL_UNREFERENCED']);
    expect(kinds(unmapped)).toEqual(['unresolved-specifier apps/frontend/src/a.ts']);
  });

  test('bare @karmyq/shared resolves to packages/shared/index.ts, the source of its main', () => {
    const index = { 'packages/shared/index.ts': "export * from './utils/logger';\n" };
    expect(codes(scan({ ...shared, ...index, 'apps/frontend/src/a.ts': "import { target } from '@karmyq/shared';" }, [[LOGGER, 'target']]))).toEqual([]);
    expect(codes(scan({ ...shared, 'apps/frontend/src/a.ts': "import { target } from '@karmyq/shared';" }, [[LOGGER, 'target']])))
      .toEqual(['ADR_SYMBOL_UNREFERENCED']);
  });

  test('import * as ns with ns.name, and a namespace import that never uses the name', () => {
    expect(unreferenced({ 'apps/frontend/src/a.ts': "import * as parser from './lib/requestParser';\nparser.target();" })).toEqual([]);
    expect(unreferenced({ 'apps/frontend/src/a.ts': "import * as parser from './lib/requestParser';\nparser.other();" }))
      .toEqual(['ADR_SYMBOL_UNREFERENCED']);
  });

  test('a default import of a default export, and a default import of a module whose default is another name', () => {
    const files = { [DECLARING]: 'function target() {}\nexport function other() {}\nexport default target;\n' };
    expect(codes(scan({ ...files, 'apps/frontend/src/a.ts': "import parse from './lib/requestParser';" }, [[DECLARING, 'target']]))).toEqual([]);
    expect(codes(scan({ ...files, 'apps/frontend/src/a.ts': "import parse from './lib/requestParser';" }, [[DECLARING, 'other']])))
      .toEqual(['ADR_SYMBOL_UNREFERENCED']);
  });

  test('a static import() or require() of the declaring module counts as a namespace import', () => {
    expect(unreferenced({ 'apps/frontend/src/a.ts': "export async function load() { return import('./lib/requestParser'); }" })).toEqual([]);
    expect(unreferenced({ 'apps/frontend/src/a.js': "const parser = require('./lib/requestParser');\nmodule.exports = parser;" })).toEqual([]);
  });
});

describe('Sprint 152 B4 symbol scan: not referenced', () => {
  const declaring = { [DECLARING]: 'export function target() {}\nexport interface Shape { a: string }\ntarget();\n' };

  test('a same-named function in an unrelated, imported module', () => {
    const result = scan({ ...declaring, 'apps/frontend/src/other.ts': 'export function target() {}\n', 'apps/frontend/src/a.ts': "import { target } from './other';" },
      [[DECLARING, 'target']]);
    expect(result.diagnostics).toEqual([{
      code: 'ADR_SYMBOL_UNREFERENCED', severity: 'warning',
      message: `ADR-001 names target in ${DECLARING}; no static import found in product code`,
      evidence: [{ path: LINK, line: 5 }],
    }]);
  });

  test.each([
    ['import type', "import type { target } from './lib/requestParser';"],
    ['import { type name }', "import { type target } from './lib/requestParser';"],
    ['export type { name } from', "export type { target } from './lib/requestParser';"],
  ])('a runtime symbol reached only with %s', (_label, line) => {
    expect(codes(scan({ ...declaring, 'apps/frontend/src/a.ts': line, 'apps/frontend/src/b.ts': "import { target } from './a';" }, [[DECLARING, 'target']])))
      .toEqual(['ADR_SYMBOL_UNREFERENCED']);
  });

  test('a type symbol imported only with import type is referenced', () => {
    expect(codes(scan({ ...declaring, 'apps/frontend/src/a.ts': "import type { Shape } from './lib/requestParser';" }, [[DECLARING, 'Shape']]))).toEqual([]);
  });

  test('a use inside the declaring file only', () => {
    expect(codes(scan(declaring, [[DECLARING, 'target']]))).toEqual(['ADR_SYMBOL_UNREFERENCED']);
  });

  test.each([
    ['a tests/ directory', 'apps/frontend/src/tests/a.ts'],
    ['a __tests__ directory', 'apps/frontend/src/lib/__tests__/a.ts'],
    ['a test file', 'apps/frontend/src/lib/a.test.ts'],
    ['a root script outside the product roots', 'apps/frontend/test-parser.js'],
    ['Markdown', 'apps/frontend/src/lib/README.md'],
  ])('an import from %s', (_label, path) => {
    expect(codes(scan({ ...declaring, [path]: "import { target } from './lib/requestParser';\nimport { target as t } from './requestParser';" }, [[DECLARING, 'target']])))
      .toEqual(['ADR_SYMBOL_UNREFERENCED']);
  });
});

describe('Sprint 152 B4 symbol scan: unresolved specifiers (Codex R2-4, R3-2, R4-5)', () => {
  const DIR = 'apps/frontend/src/locales/en.ts';
  const SIBLING = 'apps/frontend/src/locales2/en.ts';
  const LOGGER = 'packages/shared/utils/logger.ts';
  const UI = 'packages/shared/src/schemas/ui/index.ts';

  test('import(`./dir/${x}`) silences a symbol under ./dir/ and not one in a sibling directory', () => {
    const result = scan({
      [DIR]: 'export const messages = {};\n', [SIBLING]: 'export const messages = {};\n',
      'apps/frontend/src/load.ts': 'export const load = (x: string) => import(`./locales/${x}`);\n',
    }, [[DIR, 'messages'], [SIBLING, 'messages']]);
    expect(result.diagnostics.map(item => `${item.code} ${item.message.split(' ')[4]}`)).toEqual([`ADR_SYMBOL_UNREFERENCED ${SIBLING};`]);
    expect(kinds(result)).toEqual(['computed-specifier-bounded apps/frontend/src/load.ts']);
  });

  test('import(`@karmyq/shared/schemas/${x}`) silences only files a schemas/ typesVersions key maps to', () => {
    const result = scan({
      [UI]: 'export const uiSchema = 1;\n', [LOGGER]: 'export function log() {}\n',
      'apps/frontend/src/load.ts': 'export const load = (x: string) => import(`@karmyq/shared/schemas/${x}`);\n',
    }, [[UI, 'uiSchema'], [LOGGER, 'log']]);
    expect(result.diagnostics.map(item => item.message)).toEqual([`ADR-001 names log in ${LOGGER}; no static import found in product code`]);
  });

  test.each([
    ['a static unmapped @karmyq/shared/<x>', "import { a } from '@karmyq/shared/unmapped';", 'unresolved-specifier'],
    ['import(x) with no static prefix', 'export const load = (x: string) => import(x);', 'computed-specifier-no-prefix'],
    ['an unknown external package', "import { a } from 'left-pad-unknown';", 'external-package'],
  ])('%s silences nothing and adds one coverage note', (_label, line, kind) => {
    const result = scan({ [LOGGER]: 'export function log() {}\n', 'apps/frontend/src/a.ts': `${line}\n${line.replace(/\ba\b/, 'b')}\n` }, [[LOGGER, 'log']]);
    expect(codes(result)).toEqual(['ADR_SYMBOL_UNREFERENCED']);
    expect(kinds(result)).toEqual([`${kind} apps/frontend/src/a.ts`]);
  });

  test('a computed prefix that resolves to no directory bounds nothing', () => {
    const result = scan({ [DIR]: 'export const messages = {};\n', 'apps/frontend/src/load.ts': 'export const load = (x: string) => import(`./missing/${x}`);\n' },
      [[DIR, 'messages']]);
    expect(codes(result)).toEqual(['ADR_SYMBOL_UNREFERENCED']);
    expect(kinds(result)).toEqual(['computed-specifier-no-directory apps/frontend/src/load.ts']);
  });
});

describe('Sprint 152 B4 symbol scan: the ADR-001 acceptance case (spec, Codex R2-11)', () => {
  const PARSER = `${'// filler\n'.repeat(73)}export function parseRequestDescription(text: string) { return text; }\n`;
  const files = {
    [DECLARING]: PARSER,
    'apps/frontend/test-parser.js': "const { parseRequestDescription } = require('./src/lib/requestParser');\nparseRequestDescription('x');\n",
    'apps/frontend/src/lib/loader.ts': 'export const load = (x: string) => import(x);\n',
  };

  test('called only from a root script, beside an unrelated import(x): unreferenced, with one coverage note', () => {
    const result = scan(files, [[DECLARING, 'parseRequestDescription']]);
    expect(codes(result)).toEqual(['ADR_SYMBOL_UNREFERENCED']);
    expect(kinds(result)).toEqual(['computed-specifier-no-prefix apps/frontend/src/lib/loader.ts']);
  });

  test('one product file with a value import removes the warning', () => {
    const result = scan({ ...files, 'apps/frontend/src/app/new/page.tsx': "import { parseRequestDescription } from '@/lib/requestParser';\n" },
      [[DECLARING, 'parseRequestDescription']]);
    expect(result.diagnostics).toEqual([]);
  });

  test('reports the files it parsed; with no symbols it parses nothing', () => {
    expect(scan(files, [[DECLARING, 'parseRequestDescription']]).stats.files).toBe(2);
    expect(scan(files, []).stats).toEqual({ files: 0, ms: 0 });
  });
});
