import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { API_CONFIG } from "../../config/api";

it("sends a member who forgot their password to the page of the website that is there", () => {
  const login = readFileSync(
    path.join(__dirname, "../../app/(auth)/login.tsx"),
    "utf8",
  );
  const [, page] = login.match(
    /Linking\.openURL\(`\$\{API_CONFIG\.WEB_URL\}(\/[a-z-]+)`\)/,
  )!;
  expect(page).toBe("/forgot-password");
  expect(
    existsSync(path.join(__dirname, `../../../frontend/src/pages${page}.tsx`)),
  ).toBe(true);
  expect(API_CONFIG.WEB_URL).toMatch(/^https?:\/\/[^/]+$/);
});
