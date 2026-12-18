/**
 * Sprint 157 (ADR-113): the emergency drill is left out of Android release builds.
 *
 * The maintainer chose exclusion over "packaged but unreachable" (2026-12-18). A navigation guard would not prove
 * it (docs/gotchas/mobile-jest-folders-and-router-guards-are-not-isolation.md), so this test asks the real arbiter:
 * the Expo CLI's `export:embed`, which an Android release build runs to produce the JavaScript bundle it embeds,
 * fed the entry file that `expo/scripts/resolveAppEntry` resolves, as that build resolves it.
 *
 * Each bundle is read two ways: its source map, which lists every module Metro put in the bundle, and its text,
 * for the drill's marker. The module list is the check that matters: it fails for any file under
 * features/emergency-drill/, so a shipped import of, say, the transport alone, with no drill screen, fails too.
 *
 * Cases:
 *   1. the release entry is `index.js`, the only file that can load the drill;
 *   2. a release bundle of that entry, built WITH the drill flag set, has no drill module and no marker, with and
 *      without minification (a Hermes release passes --minify false);
 *   3. positive controls: the same command bundling the drill's own entry, with and without minification, lists
 *      drill modules and contains the marker; bundling the transport alone, with no screen, still lists it. So
 *      case 2 can fail either way.
 *
 * This proves the JavaScript bundle. Building and inspecting a signed APK needs the Android SDK and is recorded
 * separately (guide: docs/guides/android-emergency-drill.md).
 */
import { execFileSync } from "child_process";
import { mkdtempSync, readFileSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join, resolve } from "path";
import { DRILL_BUILD_MARKER } from "../../features/emergency-drill/model";

const MOBILE_ROOT = resolve(__dirname, "../..");
const EXPO_CLI = require.resolve("expo/bin/cli", { paths: [MOBILE_ROOT] });
const BUNDLE_TIMEOUT_MS = 240_000;
const DRILL_DIR = "features/emergency-drill/";

interface Bundle {
  text: string;
  /** Every module Metro put in the bundle, as source map paths with forward slashes. */
  modules: string[];
}

function drillModules(bundle: Bundle): string[] {
  return bundle.modules.filter((m) => m.includes(`apps/mobile/${DRILL_DIR}`));
}

function hasModule(bundle: Bundle, file: string): boolean {
  return drillModules(bundle).some((m) => m.endsWith(`/${DRILL_DIR}${file}`));
}

function releaseEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  return {
    ...process.env,
    CI: "1",
    EXPO_OFFLINE: "1",
    EXPO_NO_TELEMETRY: "1",
    NODE_ENV: "production",
    ...extra,
  };
}

/** The entry an Android release build bundles, resolved the way its Gradle script resolves it. */
function resolveAndroidEntry(): string {
  return execFileSync(
    process.execPath,
    [
      "-e",
      "require('expo/scripts/resolveAppEntry')",
      MOBILE_ROOT,
      "android",
      "absolute",
    ],
    { cwd: MOBILE_ROOT, env: releaseEnv(), encoding: "utf8" },
  ).trim();
}

function releaseBundle(
  entryFile: string,
  env: Record<string, string>,
  minify: "true" | "false",
): Bundle {
  const out = mkdtempSync(join(tmpdir(), "karmyq-drill-release-"));
  try {
    const bundle = join(out, "index.android.bundle");
    const sourcemap = join(out, "index.android.bundle.map");
    execFileSync(
      process.execPath,
      [
        EXPO_CLI,
        "export:embed",
        "--platform",
        "android",
        "--dev",
        "false",
        "--minify",
        minify,
        "--reset-cache",
        "--entry-file",
        entryFile,
        "--bundle-output",
        bundle,
        "--sourcemap-output",
        sourcemap,
        "--assets-dest",
        join(out, "assets"),
      ],
      { cwd: MOBILE_ROOT, env: releaseEnv(env), stdio: "pipe" },
    );
    const { sources } = JSON.parse(readFileSync(sourcemap, "utf8")) as {
      sources: string[];
    };
    return {
      text: readFileSync(bundle, "utf8"),
      modules: sources.map((m) => m.replace(/\\/g, "/")),
    };
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

describe("Sprint 157 emergency drill: excluded from the Android release bundle (ADR-113)", () => {
  it("the Android release entry is index.js, the only file that can load the drill", () => {
    expect(resolveAndroidEntry()).toBe(join(MOBILE_ROOT, "index.js"));
  });

  // A Hermes release bundles with --minify false; check both so the exclusion does not depend on the minifier.
  it.each(["false", "true"] as const)(
    "a release bundle of the app entry (minify %s), built with the drill flag set, leaves the drill out",
    (minify) => {
      const bundle = releaseBundle(
        resolveAndroidEntry(),
        { EXPO_PUBLIC_KARMYQ_DRILL: "1" },
        minify,
      );
      // It is the real app bundle, not an empty one.
      expect(bundle.modules.some((m) => m.includes("expo-router/"))).toBe(true);
      expect(drillModules(bundle)).toEqual([]);
      expect(bundle.text.includes(DRILL_BUILD_MARKER)).toBe(false);
    },
    BUNDLE_TIMEOUT_MS,
  );

  it.each(["false", "true"] as const)(
    "positive control (minify %s): the drill's own entry bundles drill modules and the marker",
    (minify) => {
      const bundle = releaseBundle(
        join(MOBILE_ROOT, DRILL_DIR, "entry.tsx"),
        {},
        minify,
      );
      expect(hasModule(bundle, "transport.ts")).toBe(true);
      expect(bundle.text.includes(DRILL_BUILD_MARKER)).toBe(true);
    },
    BUNDLE_TIMEOUT_MS,
  );

  it(
    "positive control: a bundle of the transport alone, with no drill screen, is caught by the module list",
    () => {
      const bundle = releaseBundle(
        join(MOBILE_ROOT, DRILL_DIR, "transport.ts"),
        {},
        "true",
      );
      expect(hasModule(bundle, "transport.ts")).toBe(true);
      expect(hasModule(bundle, "DrillApp.tsx")).toBe(false);
    },
    BUNDLE_TIMEOUT_MS,
  );
});
