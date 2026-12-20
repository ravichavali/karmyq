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
import { DRILL_BUILD_MARKER } from "../../features/emergency-drill/model";

const MOBILE_ROOT = resolve(__dirname, "../..");
const EXPO_CLI = require.resolve("expo/bin/cli", { paths: [MOBILE_ROOT] });
const TIMEOUT = 300_000;
const RADIO_DIR = "apps/mobile/features/emergency-radio/";
const DRILL_DIR = "apps/mobile/features/emergency-drill/";

type Platform = "android" | "ios";
interface Bundle { path: string; text: string; modules: string[]; dir: string }

const env = (): NodeJS.ProcessEnv => ({ ...process.env, CI: "1", EXPO_OFFLINE: "1", EXPO_NO_TELEMETRY: "1", NODE_ENV: "production", EXPO_PUBLIC_KARMYQ_DRILL: "1" });

function entry(platform: Platform): string {
  return execFileSync(process.execPath, ["-e", "require('expo/scripts/resolveAppEntry')", MOBILE_ROOT, platform, "absolute"],
    { cwd: MOBILE_ROOT, env: env(), encoding: "utf8" }).trim();
}

function releaseBundle(platform: Platform, entryFile: string): Bundle {
  const dir = mkdtempSync(join(tmpdir(), `karmyq-radio-release-${platform}-`));
  const path = join(dir, `main.${platform}.bundle`);
  execFileSync(process.execPath, [EXPO_CLI, "export:embed", "--platform", platform, "--dev", "false", "--minify", "false", "--reset-cache",
    "--entry-file", entryFile, "--bundle-output", path, "--sourcemap-output", `${path}.map`, "--assets-dest", join(dir, "assets")],
  { cwd: MOBILE_ROOT, env: env(), stdio: "pipe" });
  const { sources } = JSON.parse(readFileSync(`${path}.map`, "utf8")) as { sources: string[] };
  return { path, dir, text: readFileSync(path, "utf8"), modules: sources.map((m) => m.replace(/\\/g, "/")) };
}

const under = (b: Bundle, d: string) => b.modules.filter((m) => m.includes(d));

describe.each(["android", "ios"] as const)("%s release bundle", (platform) => {
  let bundle: Bundle;
  beforeAll(() => { bundle = releaseBundle(platform, entry(platform)); }, TIMEOUT);
  afterAll(() => { if (bundle) rmSync(bundle.dir, { recursive: true, force: true }); });

  it("is the real app entry", () => {
    expect(entry(platform)).toBe(join(MOBILE_ROOT, "index.js"));
    expect(bundle.modules.some((m) => m.includes("expo-router/"))).toBe(true);
  });

  it("leaves the synthetic drill out, even with the drill flag set", () => {
    expect(under(bundle, DRILL_DIR)).toEqual([]);
    expect(bundle.text.includes(DRILL_BUILD_MARKER)).toBe(false);
  });

  it("ships the production emergency radio code, separate from the drill, with its gates", () => {
    const radio = under(bundle, RADIO_DIR).map((m) => m.slice(m.indexOf(RADIO_DIR) + RADIO_DIR.length));
    expect(radio).toEqual(expect.arrayContaining(["gates.ts", "ble/transport.ts", "ble/rnBleAdapter.ts", "gateway/client.ts", "ui/model.ts"]));
    expect(bundle.text).toMatch(/EMERGENCY_TRANSMIT_RELEASE_GATE\s*=\s*false/);
  });

  it("compiles with the Hermes compiler React Native ships", () => {
    const rn = dirname(require.resolve("react-native/package.json", { paths: [MOBILE_ROOT] }));
    const compiler = dirname(require.resolve("hermes-compiler/package.json", { paths: [rn] }));
    const bin = join(compiler, "hermesc", process.platform === "darwin" ? "osx-bin" : process.platform === "win32" ? "win64-bin" : "linux64-bin",
      process.platform === "win32" ? "hermesc.exe" : "hermesc");
    execFileSync(bin, ["-emit-binary", "-out", join(bundle.dir, "main.hbc"), bundle.path], { stdio: "pipe" });
    expect(statSync(join(bundle.dir, "main.hbc")).size).toBeGreaterThan(0);
  }, TIMEOUT);
});

describe("positive control", () => {
  it("a bundle that imports the drill transport is caught by the same module list", () => {
    const b = releaseBundle("ios", join(MOBILE_ROOT, "features/emergency-drill/transport.ts"));
    try {
      expect(under(b, DRILL_DIR).length).toBeGreaterThan(0);
    } finally {
      rmSync(b.dir, { recursive: true, force: true });
    }
  }, TIMEOUT);
});

// ---- source gates ----

const RUNTIME_ROOTS = ["features/emergency-radio", "modules/karmyq-device-keys/src", "modules/karmyq-device-keys/index.ts", "app/emergency"];

function files(p: string): string[] {
  const abs = join(MOBILE_ROOT, p);
  if (statSync(abs).isFile()) return [abs];
  return readdirSync(abs).flatMap((f) => files(join(p, f))).filter((f) => /\.(ts|tsx)$/.test(f));
}
const runtime = () => Object.fromEntries(RUNTIME_ROOTS.flatMap(files).map((f) => [relative(MOBILE_ROOT, f).replace(/\\/g, "/"), readFileSync(f, "utf8")]));
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

const LAZY_NATIVE: Record<string, string> = {
  "react-native-ble-manager": "features/emergency-radio/ble/rnBleAdapter.ts",
  "react-native-tcp-socket": "features/emergency-radio/gateway/socket.ts",
};

/** Native radio libraries are required only inside a function body of their one adapter file. */
export function lazyNativeIssues(sources: Record<string, string>): string[] {
  const issues: string[] = [];
  for (const [file, text] of Object.entries(sources)) {
    const code = strip(text);
    for (const [lib, home] of Object.entries(LAZY_NATIVE)) {
      const value = new RegExp(`(from\\s+|require\\(\\s*)["']${lib}["']`);
      if (!value.test(code)) continue;
      if (file !== home) { issues.push(`${file}: ${lib} outside ${home}`); continue; }
      if (new RegExp(`^\\s*import\\s+(?!type\\b)[^;]*from\\s+["']${lib}["']`, "m").test(code)) issues.push(`${file}: top-level value import of ${lib}`);
      if (new RegExp(`^(const|let|var)\\s[^\\n]*require\\(\\s*["']${lib}["']`, "m").test(code)) issues.push(`${file}: module-level require of ${lib}`);
    }
  }
  return issues;
}

const HERMES_TRAPS: Array<[string, RegExp]> = [
  ["a node: import", /from\s+["']node:/],
  ["a Node core module", /from\s+["'](crypto|fs|path|os|net|child_process)["']/],
  ["Buffer", /\bBuffer\b/],
  ["WebCrypto", /globalThis\s*\.\s*crypto|\bcrypto\s*\.\s*subtle/],
  ["TextEncoder/TextDecoder", /\bText(En|De)coder\b/],
];

export function hermesIssues(sources: Record<string, string>): string[] {
  return Object.entries(sources).flatMap(([f, t]) => HERMES_TRAPS.filter(([, re]) => re.test(strip(t))).map(([n]) => `${f}: ${n}`));
}

describe("source gates", () => {
  it("reads the real runtime files", () => {
    expect(Object.keys(runtime())).toEqual(expect.arrayContaining(["features/emergency-radio/ble/rnBleAdapter.ts", "app/emergency/index.tsx"]));
  });

  it("reaches the Bluetooth and socket libraries only lazily, from their adapters", () => {
    expect(lazyNativeIssues(runtime())).toEqual([]);
  });

  it.each([
    ["a screen importing the library", { "app/emergency/x.tsx": 'import BleManager from "react-native-ble-manager";' }],
    ["a top-level import in the adapter", { "features/emergency-radio/ble/rnBleAdapter.ts": 'import BleManager from "react-native-ble-manager";' }],
    ["a module-level require in the adapter", { "features/emergency-radio/gateway/socket.ts": 'const T = require("react-native-tcp-socket");' }],
  ])("fails on %s", (_n, sample) => {
    expect(lazyNativeIssues(sample)).toHaveLength(1);
  });

  it("uses no Node-only or WebCrypto global in emergency radio runtime code", () => {
    expect(hermesIssues(runtime())).toEqual([]);
  });

  it.each(HERMES_TRAPS.map(([n]) => n))("fails on %s", (name) => {
    const sample: Record<string, string> = { "a node: import": 'import x from "node:fs";', "a Node core module": 'import { createHash } from "crypto";',
      Buffer: "Buffer.from([1]);", WebCrypto: "crypto.subtle.digest('SHA-256', a);", "TextEncoder/TextDecoder": "new TextEncoder();" };
    expect(hermesIssues({ "f.ts": sample[name] })).toEqual([`f.ts: ${name}`]);
  });
});

