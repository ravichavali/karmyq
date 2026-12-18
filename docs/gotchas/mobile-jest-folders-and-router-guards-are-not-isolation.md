# Mobile Jest folders and router guards are not isolation boundaries

Mobile runs plain Jest (`apps/mobile/package.json:11`) with broad test discovery (`apps/mobile/jest.config.js:21`). A failing test in `apps/mobile/tests/tdd/` fails normal mobile tests. Keep red tests uncommitted until green unless a separately approved effort changes discovery.

A navigation guard is not evidence that drill code was excluded from the Android release bundle. For exclusion, use a separate development entry outside the shipping build graph; prove the marker is detectable in a dev artifact and absent from its release counterpart. Verify release navigation and deep links separately. Confirm proposed entry wiring with the installed toolchain.

Sprint 157 does this with `apps/mobile/index.js` (the `main` entry): it loads the drill only when `__DEV__` and `EXPO_PUBLIC_KARMYQ_DRILL=1`, and Metro folds `__DEV__` to false in a release bundle before it collects dependencies. `apps/mobile/tests/regression/emergency-drill-release.test.ts` checks a real `expo export:embed` release bundle, with the flag set, against a positive control ([ADR-113](../adr/ADR-113-android-emergency-drill-release-exclusion.md)). Load the drill only from that entry, never from `app/`.
