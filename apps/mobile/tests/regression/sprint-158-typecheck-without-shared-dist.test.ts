/**
 * Sprint 158: CI type-checks apps/mobile before packages/shared is built (ci.yml "Lint & Type
 * Check"). Mobile's tests import backend and gateway source, which import `@karmyq/shared/...`
 * subpaths; with no dist those resolve only through mobile's tsconfig paths. Every such subpath
 * reached from mobile must be mapped to source, or CI fails while a local run with a stale dist passes.
 */
import { readFileSync, readdirSync, statSync } from "fs";
import { join } from "path";

const ROOT = join(__dirname, "../../../..");
const tsconfig = JSON.parse(
  readFileSync(join(__dirname, "../../tsconfig.json"), "utf8"),
);
const paths: Record<string, string[]> = tsconfig.compilerOptions.paths;

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory())
      return name === "node_modules" ? [] : files(p);
    return /\.tsx?$/.test(name) ? [p] : [];
  });

const mapped = (spec: string) =>
  Object.keys(paths).some((key) =>
    key.endsWith("/*") ? spec.startsWith(key.slice(0, -1)) : spec === key,
  );

describe("mobile type-check without packages/shared/dist", () => {
  it("maps every @karmyq/shared subpath that the reached backend and gateway source imports", () => {
    const sources = [
      ...files(join(ROOT, "packages/emergency-gateway/src")),
      ...files(join(ROOT, "services/community-service/src")),
    ];
    const specs = new Set<string>();
    for (const f of sources) {
      for (const m of readFileSync(f, "utf8").matchAll(
        /from ['"](@karmyq\/shared\/[^'"]+)['"]/g,
      )) {
        specs.add(m[1]);
      }
    }
    expect(specs.has("@karmyq/shared/emergency")).toBe(true);
    const missing = [...specs].filter((s) => !mapped(s));
    // Only the subpaths mobile actually reaches need a mapping; check the two that it does.
    expect(
      missing.filter(
        (s) =>
          s === "@karmyq/shared/emergency" ||
          s.startsWith("@karmyq/shared/utils/"),
      ),
    ).toEqual([]);
  });

  it("points the mappings at source, not at dist", () => {
    expect(paths["@karmyq/shared/emergency"]).toEqual([
      "../../packages/shared/src/emergency",
    ]);
    expect(paths["@karmyq/shared/utils/*"]).toEqual([
      "../../packages/shared/utils/*",
    ]);
  });
});
