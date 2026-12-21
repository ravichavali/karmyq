/**
 * Sprint 158 (plan Task 10): release isolation for both phones, and what ships of emergency radio mode.
 *
 * - Android and iOS release bundles of the app entry leave Sprint 157's synthetic drill out (ADR-113).
 *   Sprint 157's own test covers Android; this one adds iOS and repeats Android against the new module graph.
 * - The production emergency radio code IS in the release bundle, inert behind its gates, and is a different
 *   module tree from the drill (features/emergency-radio/ vs features/emergency-drill/).
 * - The release bundle compiles with the Hermes compiler that ships with React Native (syntax proof only;
 *   running it on a phone is not done here).
 * - Source gates: the Bluetooth and local-socket libraries are reached only through the lazy factories that
 *   run after the gate check, so importing the app never constructs the iOS Bluetooth manager; and the
 *   emergency radio runtime code uses no Node-only or WebCrypto global.
 */
import { execFileSync } from "child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "fs";
import { tmpdir } from "os";
import { dirname, join, relative, resolve } from "path";
import ts from "typescript";
import { DRILL_BUILD_MARKER } from "../../features/emergency-drill/model";

const MOBILE_ROOT = resolve(__dirname, "../..");
const EXPO_CLI = require.resolve("expo/bin/cli", { paths: [MOBILE_ROOT] });
const TIMEOUT = 300_000;
const RADIO_DIR = "apps/mobile/features/emergency-radio/";
const DRILL_DIR = "apps/mobile/features/emergency-drill/";

type Platform = "android" | "ios";
interface Bundle {
  path: string;
  text: string;
  modules: string[];
  dir: string;
}

const env = (): NodeJS.ProcessEnv => ({
  ...process.env,
  CI: "1",
  EXPO_OFFLINE: "1",
  EXPO_NO_TELEMETRY: "1",
  NODE_ENV: "production",
  EXPO_PUBLIC_KARMYQ_DRILL: "1",
});

function entry(platform: Platform): string {
  return execFileSync(
    process.execPath,
    [
      "-e",
      "require('expo/scripts/resolveAppEntry')",
      MOBILE_ROOT,
      platform,
      "absolute",
    ],
    { cwd: MOBILE_ROOT, env: env(), encoding: "utf8" },
  ).trim();
}

function releaseBundle(platform: Platform, entryFile: string): Bundle {
  const dir = mkdtempSync(join(tmpdir(), `karmyq-radio-release-${platform}-`));
  const path = join(dir, `main.${platform}.bundle`);
  execFileSync(
    process.execPath,
    [
      EXPO_CLI,
      "export:embed",
      "--platform",
      platform,
      "--dev",
      "false",
      "--minify",
      "false",
      "--reset-cache",
      "--entry-file",
      entryFile,
      "--bundle-output",
      path,
      "--sourcemap-output",
      `${path}.map`,
      "--assets-dest",
      join(dir, "assets"),
    ],
    { cwd: MOBILE_ROOT, env: env(), stdio: "pipe" },
  );
  const { sources } = JSON.parse(readFileSync(`${path}.map`, "utf8")) as {
    sources: string[];
  };
  return {
    path,
    dir,
    text: readFileSync(path, "utf8"),
    modules: sources.map((m) => m.replace(/\\/g, "/")),
  };
}

const under = (b: Bundle, d: string) => b.modules.filter((m) => m.includes(d));

describe.each(["android", "ios"] as const)("%s release bundle", (platform) => {
  let bundle: Bundle;
  beforeAll(() => {
    bundle = releaseBundle(platform, entry(platform));
  }, TIMEOUT);
  afterAll(() => {
    if (bundle) rmSync(bundle.dir, { recursive: true, force: true });
  });

  it("is the real app entry", () => {
    expect(entry(platform)).toBe(join(MOBILE_ROOT, "index.js"));
    expect(bundle.modules.some((m) => m.includes("expo-router/"))).toBe(true);
  });

  it("leaves the synthetic drill out, even with the drill flag set", () => {
    expect(under(bundle, DRILL_DIR)).toEqual([]);
    expect(bundle.text.includes(DRILL_BUILD_MARKER)).toBe(false);
  });

  it("ships the production emergency radio code, separate from the drill, with its gates", () => {
    const radio = under(bundle, RADIO_DIR).map((m) =>
      m.slice(m.indexOf(RADIO_DIR) + RADIO_DIR.length),
    );
    expect(radio).toEqual(
      expect.arrayContaining([
        "gates.ts",
        "ble/transport.ts",
        "ble/rnBleAdapter.ts",
        "gateway/client.ts",
        "ui/model.ts",
      ]),
    );
    expect(bundle.text).toMatch(/EMERGENCY_TRANSMIT_RELEASE_GATE\s*=\s*false/);
  });

  it(
    "compiles with the Hermes compiler React Native ships",
    () => {
      const rn = dirname(
        require.resolve("react-native/package.json", { paths: [MOBILE_ROOT] }),
      );
      const compiler = dirname(
        require.resolve("hermes-compiler/package.json", { paths: [rn] }),
      );
      const bin = join(
        compiler,
        "hermesc",
        process.platform === "darwin"
          ? "osx-bin"
          : process.platform === "win32"
            ? "win64-bin"
            : "linux64-bin",
        process.platform === "win32" ? "hermesc.exe" : "hermesc",
      );
      execFileSync(
        bin,
        ["-emit-binary", "-out", join(bundle.dir, "main.hbc"), bundle.path],
        { stdio: "pipe" },
      );
      expect(statSync(join(bundle.dir, "main.hbc")).size).toBeGreaterThan(0);
    },
    TIMEOUT,
  );
});

describe("positive control", () => {
  it(
    "a bundle that imports the drill transport is caught by the same module list",
    () => {
      const b = releaseBundle(
        "ios",
        join(MOBILE_ROOT, "features/emergency-drill/transport.ts"),
      );
      try {
        expect(under(b, DRILL_DIR).length).toBeGreaterThan(0);
      } finally {
        rmSync(b.dir, { recursive: true, force: true });
      }
    },
    TIMEOUT,
  );
});

// ---- source gates ----

const RUNTIME_ROOTS = [
  "features/emergency-radio",
  "modules/karmyq-device-keys/src",
  "modules/karmyq-device-keys/index.ts",
  "app/emergency",
];

function files(p: string): string[] {
  const abs = join(MOBILE_ROOT, p);
  if (statSync(abs).isFile()) return [abs];
  return readdirSync(abs)
    .flatMap((f) => files(join(p, f)))
    .filter((f) => /\.(ts|tsx)$/.test(f));
}
const runtime = () =>
  Object.fromEntries(
    RUNTIME_ROOTS.flatMap(files).map((f) => [
      relative(MOBILE_ROOT, f).replace(/\\/g, "/"),
      readFileSync(f, "utf8"),
    ]),
  );
const strip = (t: string) =>
  t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

/** Each native radio library, the one file that may load it, and the factory that loads it. */
const LAZY_NATIVE: Record<string, { home: string; factory: string }> = {
  "react-native-ble-manager": {
    home: "features/emergency-radio/ble/rnBleAdapter.ts",
    factory: "createRnBleAdapter",
  },
  "react-native-tcp-socket": {
    home: "features/emergency-radio/gateway/socket.ts",
    factory: "rnTcpSocketFactory",
  },
};
const FACTORIES = new Set(Object.values(LAZY_NATIVE).map((l) => l.factory));

/**
 * Native radio libraries are loaded only inside their own factory, in their one adapter file, and no
 * file calls that factory while modules load. Parsed with the TypeScript compiler, so indentation, line
 * breaks, a bare require, a re-export, import-equals or an immediately invoked function cannot hide a
 * load (Codex rounds 1 and 2). A factory called from inside a deferred function is allowed: the gate
 * check runs before it (transport.ts, client.ts).
 */
export function lazyNativeIssues(sources: Record<string, string>): string[] {
  const issues: string[] = [];
  for (const [file, text] of Object.entries(sources)) {
    const sf = ts.createSourceFile(
      file,
      text,
      ts.ScriptTarget.Latest,
      true,
      file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
    const visit = (node: ts.Node): void => {
      const lib = nativeSpecifier(node);
      if (lib) {
        const { home, factory } = LAZY_NATIVE[lib];
        if (file !== home) issues.push(`${file}: ${lib} outside ${home}`);
        else if (
          ts.isImportDeclaration(node) ||
          ts.isExportDeclaration(node) ||
          ts.isImportEqualsDeclaration(node)
        )
          issues.push(`${file}: top-level value import of ${lib}`);
        else if (!insideFunctionNamed(node, factory))
          issues.push(`${file}: ${lib} loaded outside ${factory}`);
      }
      if (ts.isCallExpression(node)) {
        const name = calleeName(node.expression);
        if (name && FACTORIES.has(name) && !insideDeferredFunction(node))
          issues.push(`${file}: ${name} called while the module loads`);
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return issues;
}

/** The native library a node loads as a value: a value import, re-export, import-equals, require() or import(). */
function nativeSpecifier(node: ts.Node): string | null {
  const named = (e: ts.Node | undefined) =>
    e && ts.isStringLiteralLike(e) && e.text in LAZY_NATIVE ? e.text : null;
  if (ts.isImportDeclaration(node))
    return node.importClause?.isTypeOnly ? null : named(node.moduleSpecifier);
  if (ts.isExportDeclaration(node))
    return node.isTypeOnly ? null : named(node.moduleSpecifier);
  if (
    ts.isImportEqualsDeclaration(node) &&
    ts.isExternalModuleReference(node.moduleReference)
  )
    return named(node.moduleReference.expression);
  if (ts.isCallExpression(node)) {
    const callee = node.expression;
    const loads =
      (ts.isIdentifier(callee) && callee.text === "require") ||
      callee.kind === ts.SyntaxKind.ImportKeyword;
    if (loads) return named(node.arguments[0]);
  }
  return null;
}

const calleeName = (e: ts.Expression): string | null =>
  ts.isIdentifier(e)
    ? e.text
    : ts.isPropertyAccessExpression(e)
      ? e.name.text
      : null;

/** The function's own name: a declaration, or the variable an arrow or function expression is assigned to. */
function functionName(fn: ts.Node): string | null {
  if (
    (ts.isFunctionDeclaration(fn) || ts.isMethodDeclaration(fn)) &&
    fn.name &&
    ts.isIdentifier(fn.name)
  )
    return fn.name.text;
  if (
    (ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) &&
    ts.isVariableDeclaration(fn.parent) &&
    ts.isIdentifier(fn.parent.name)
  )
    return fn.parent.name.text;
  return null;
}

const invokedNow = (fn: ts.Node): boolean => {
  let outer: ts.Node = fn.parent;
  while (outer && ts.isParenthesizedExpression(outer)) outer = outer.parent;
  return (
    !!outer && ts.isCallExpression(outer) && skipParens(outer.expression) === fn
  );
};

/** True when the node sits inside the named function, and that function is not run on the spot. */
function insideFunctionNamed(node: ts.Node, name: string): boolean {
  for (let n = node.parent; n; n = n.parent) {
    if (ts.isFunctionLike(n) && functionName(n) === name) return !invokedNow(n);
  }
  return false;
}

/** True when the node sits in a function body that is not invoked as the module loads. */
function insideDeferredFunction(node: ts.Node): boolean {
  for (let n = node.parent; n; n = n.parent) {
    if (ts.isFunctionLike(n) && !invokedNow(n)) return true;
  }
  return false;
}

const skipParens = (e: ts.Expression): ts.Node =>
  ts.isParenthesizedExpression(e) ? skipParens(e.expression) : e;

const HERMES_TRAPS: [string, RegExp][] = [
  ["a node: import", /from\s+["']node:/],
  [
    "a Node core module",
    /from\s+["'](crypto|fs|path|os|net|child_process)["']/,
  ],
  ["Buffer", /\bBuffer\b/],
  ["WebCrypto", /globalThis\s*\.\s*crypto|\bcrypto\s*\.\s*subtle/],
  ["TextEncoder/TextDecoder", /\bText(En|De)coder\b/],
];

export function hermesIssues(sources: Record<string, string>): string[] {
  return Object.entries(sources).flatMap(([f, t]) =>
    HERMES_TRAPS.filter(([, re]) => re.test(strip(t))).map(
      ([n]) => `${f}: ${n}`,
    ),
  );
}

describe("source gates", () => {
  it("reads the real runtime files", () => {
    expect(Object.keys(runtime())).toEqual(
      expect.arrayContaining([
        "features/emergency-radio/ble/rnBleAdapter.ts",
        "app/emergency/index.tsx",
      ]),
    );
  });

  it("reaches the Bluetooth and socket libraries only lazily, from their adapters", () => {
    expect(lazyNativeIssues(runtime())).toEqual([]);
  });

  it.each([
    [
      "a screen importing the library",
      {
        "app/emergency/x.tsx":
          'import BleManager from "react-native-ble-manager";',
      },
    ],
    [
      "a top-level import in the adapter",
      {
        "features/emergency-radio/ble/rnBleAdapter.ts":
          'import BleManager from "react-native-ble-manager";',
      },
    ],
    [
      "a module-level require in the adapter",
      {
        "features/emergency-radio/gateway/socket.ts":
          'const T = require("react-native-tcp-socket");',
      },
    ],
    [
      "an indented module-level require",
      {
        "features/emergency-radio/ble/rnBleAdapter.ts":
          '  const B = require("react-native-ble-manager");',
      },
    ],
    [
      "a multiline module-level require",
      {
        "features/emergency-radio/gateway/socket.ts":
          'const T =\n  require(\n    "react-native-tcp-socket"\n  );',
      },
    ],
    [
      "a bare require statement",
      {
        "features/emergency-radio/ble/rnBleAdapter.ts":
          'require("react-native-ble-manager");',
      },
    ],
    [
      "a require inside a top-level block",
      {
        "features/emergency-radio/ble/rnBleAdapter.ts":
          'if (true) { const B = require("react-native-ble-manager"); }',
      },
    ],
    [
      "a require in a function run as the module loads",
      {
        "features/emergency-radio/gateway/socket.ts":
          'const T = (() => require("react-native-tcp-socket"))();',
      },
    ],
    [
      "a re-export",
      {
        "features/emergency-radio/ble/rnBleAdapter.ts":
          'export * from "react-native-ble-manager";',
      },
    ],
    [
      "a top-level dynamic import",
      {
        "features/emergency-radio/gateway/socket.ts":
          'const T = import("react-native-tcp-socket");',
      },
    ],
    [
      "an import-equals load",
      {
        "features/emergency-radio/gateway/socket.ts":
          'import T = require("react-native-tcp-socket");',
      },
    ],
    [
      "a load in another function called at startup",
      {
        "features/emergency-radio/ble/rnBleAdapter.ts":
          'function load() { return require("react-native-ble-manager"); }\nload();',
      },
    ],
    [
      "the factory called while its module loads",
      {
        "features/emergency-radio/ble/rnBleAdapter.ts":
          "export function createRnBleAdapter() { return 1; }\ncreateRnBleAdapter();",
      },
    ],
    [
      "the factory called at another module's top level",
      {
        "features/emergency-radio/session.ts":
          'import { rnTcpSocketFactory } from "./gateway/socket";\nconst s = rnTcpSocketFactory("10.0.0.2", 4403);',
      },
    ],
  ])("fails on %s", (_n, sample) => {
    expect(lazyNativeIssues(sample)).toHaveLength(1);
  });

  it.each([
    [
      "a require inside the factory",
      {
        "features/emergency-radio/ble/rnBleAdapter.ts":
          'export function createRnBleAdapter() {\n  const B = require("react-native-ble-manager");\n  return B;\n}',
      },
    ],
    [
      "a require inside the arrow factory",
      {
        "features/emergency-radio/gateway/socket.ts":
          'export const rnTcpSocketFactory = () => require("react-native-tcp-socket");',
      },
    ],
    [
      "the factory passed on, and called inside a function",
      {
        "features/emergency-radio/session.ts":
          'import { createRnBleAdapter } from "./ble/rnBleAdapter";\nexport const ctx = { adapterFactory: createRnBleAdapter };\nexport function open() { return createRnBleAdapter(); }',
      },
    ],
    [
      "a type-only import",
      {
        "features/emergency-radio/ble/rnBleAdapter.ts":
          'import type B from "react-native-ble-manager";',
      },
    ],
  ])("passes %s", (_n, sample) => {
    expect(lazyNativeIssues(sample)).toEqual([]);
  });

  it("uses no Node-only or WebCrypto global in emergency radio runtime code", () => {
    expect(hermesIssues(runtime())).toEqual([]);
  });

  it.each(HERMES_TRAPS.map(([n]) => n))("fails on %s", (name) => {
    const sample: Record<string, string> = {
      "a node: import": 'import x from "node:fs";',
      "a Node core module": 'import { createHash } from "crypto";',
      Buffer: "Buffer.from([1]);",
      WebCrypto: "crypto.subtle.digest('SHA-256', a);",
      "TextEncoder/TextDecoder": "new TextEncoder();",
    };
    expect(hermesIssues({ "f.ts": sample[name] })).toEqual([`f.ts: ${name}`]);
  });
});
