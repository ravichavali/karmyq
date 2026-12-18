/**
 * Sprint 157 (ADR-113): the emergency drill is left out of Android release builds.
 *
 * The maintainer chose exclusion over "packaged but unreachable" (2026-12-18). A navigation guard would not prove
 * it (docs/gotchas/mobile-jest-folders-and-router-guards-are-not-isolation.md), so this test asks the real arbiter:
 * the Expo CLI's `export:embed`, which an Android release build runs to produce the JavaScript bundle it embeds,
 * fed the entry file that `expo/scripts/resolveAppEntry` resolves, as that build resolves it.
 *
 * Three cases:
 *   1. the release entry is `index.js`, the only file that can load the drill;
 *   2. a release bundle of that entry, built WITH the drill flag set, does not contain the drill's marker, with and
 *      without minification (a Hermes release passes --minify false);
 *   3. positive control: the same command bundling the drill's own entry does contain it, so case 2 can fail.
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
  minify: "true" | "false" = "false",
): string {
  const out = mkdtempSync(join(tmpdir(), "karmyq-drill-release-"));
  try {
    const bundle = join(out, "index.android.bundle");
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
        "--assets-dest",
        join(out, "assets"),
      ],
      { cwd: MOBILE_ROOT, env: releaseEnv(env), stdio: "pipe" },
    );
    return readFileSync(bundle, "utf8");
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
      expect(bundle).toContain("expo-router"); // it is the real app bundle, not an empty one
      expect(bundle.includes(DRILL_BUILD_MARKER)).toBe(false);
    },
    BUNDLE_TIMEOUT_MS,
  );

  it(
    "positive control: the same release bundler finds the marker when the drill is bundled",
    () => {
      const bundle = releaseBundle(
        join(MOBILE_ROOT, "features/emergency-drill/entry.tsx"),
        {},
      );
      expect(bundle.includes(DRILL_BUILD_MARKER)).toBe(true);
    },
    BUNDLE_TIMEOUT_MS,
  );
});
