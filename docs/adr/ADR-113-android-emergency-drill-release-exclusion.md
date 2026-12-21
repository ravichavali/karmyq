# ADR-113: Android Emergency Drill Release Exclusion
**Nav group**: infrastructure
**Nav order**: 320

**Status**: Implemented (partial: the native release APK is not inspected; Sprint 157, #362 `85fe6671`, v11.132.0, merged 2026-12-19, CI/CD 50435422792)
**Date**: 2026-12-18
**Sprint**: 157
**Deciders**: Karmyq maintainer
**Related**: [Android Emergency Drill guide](../guides/android-emergency-drill.md), [ADR-014](ADR-014-testing-strategy.md), [Sprint 157 design](../superpowers/specs/2026-12-17-sprint-157-android-emergency-drill-design.md)

## In plain words

We built a practice drill for emergencies. One test phone sends an "I'm safe" message. A second test phone receives it and sends a receipt back. A small server on a developer's computer stands in for the network. It is a simulation, not Bluetooth or radio.

We decided the drill must never ship inside the Android app that members install. Hiding a screen is not enough, because the code would still be inside the app. Instead, the app's starting file loads the drill only in a developer build with a drill switch turned on. When the release app is built, the build tool removes that branch, so the drill's code is left out.

A test checks this. It builds a release bundle with the drill switch on. Then it reads the list of files the bundle tool put in it, and no drill file may be there. It also builds the drill on its own and the transport file alone. The list must find them both times, so the check cannot pass by accident.

For you, this means the release app's JavaScript leaves the drill out. A built Android package has not been checked yet. Developers turn the drill on by hand.

Does it still hold? Yes: it shipped in Sprint 157 (v11.132.0), and the bundle check runs in every test run. Checking a full Android package (APK) needs the Android tools, which were not available when this was written.

## For builders

### Context

Sprint 157 adds a test-only Android drill for offline check-in, peer receipt and reconnect sync. It uses simulated transport, generated test identities and a local fixture. The drill has no place in the production app. Before this decision, `apps/mobile` started at `expo-router/entry`, so anything reachable from `app/` would ship. A navigation guard in `app/` hides a route but leaves its code in the bundle (see the gotcha `mobile-jest-folders-and-router-guards-are-not-isolation`).

The maintainer chose between two policies on 2026-12-18: exclude the drill from release builds, proven by inspecting the release artifact, or ship it unreachable, proven by navigation tests. They chose exclusion.

### Decision

1. **Release builds exclude the drill.** Unreachable-but-packaged is not acceptable for test-only code.
2. **One gate entry.** `apps/mobile/package.json` `main` is `./index.js`. It requires `./features/emergency-drill/entry` only when `__DEV__ && process.env.EXPO_PUBLIC_KARMYQ_DRILL === "1"`, and `expo-router/entry` otherwise. Nothing under `app/` imports the drill.
3. **The exclusion relies on Metro constant folding.** In a non-dev transform Metro replaces `__DEV__` with `false` and folds the condition before it collects dependencies, so the drill `require` never enters the release graph, even with the flag set. The `require` stays a plain `require` so the folding applies.
4. **A release-bundle test is the arbiter.** `apps/mobile/tests/regression/emergency-drill-release.test.ts` resolves the Android entry the way the release build does (`expo/scripts/resolveAppEntry`), runs `expo export:embed --platform android --dev false` with `EXPO_PUBLIC_KARMYQ_DRILL=1`, with and without minification (a Hermes release passes `--minify false`), and reads each bundle's source map, which lists every module Metro put in the bundle. Each must include `expo-router` and no file under `features/emergency-drill/`, and the bundle text must lack the drill marker. Positive controls bundle the drill entry (with and without minification) and the transport file alone, and check the module list finds them, so a shipped import of any drill file fails the test even without the drill screen.
5. **The drill labels itself.** Every drill screen carries `karmyq-emergency-drill:simulated-transport` and a "Simulated drill" banner. It uses only generated identities and stores records with `expo-secure-store`, so it adds no dependency.
6. **Sprint 158 amendment: the iPhone release and the real radio code.** `apps/mobile/tests/regression/sprint-158-release-isolation.test.ts` repeats the exclusion for the iOS release bundle as well as Android, against the module graph that now includes the production emergency radio code ([ADR-114](ADR-114-community-emergency-radio-mode.md)). That code lives in `features/emergency-radio/`, a different tree from this drill, and is meant to ship: the test checks it is present with its release gates false, and that the drill is not. A positive control bundles the drill transport and checks the module list finds it. This ADR still covers only the synthetic drill.

### Consequences

- Positive: the release JavaScript bundle contains no drill module, and a test fails if a change brings one back.
- Positive: developers need only an environment variable to run the drill.
- Negative: the release test runs a real Metro export, which takes seconds and a warm cache.
- Negative: the test checks the JavaScript bundle, not a signed APK. Inspecting a Gradle release APK needs the Android SDK and is recorded as not run until a machine with it runs the check. The Gradle build resolves `main` through Expo's template; that was not run here either.
- Constraint: never import the drill from `app/` or any shipped module. Load it only from `index.js`.

### Alternatives considered

- **Ship it but make it unreachable** — rejected by the maintainer. A navigation test cannot prove the code is absent.
- **A separate Expo app for the drill** — more setup, a second manifest and a dependency lane for no stronger guarantee than the folded entry.
- **A Babel plugin or Metro resolver that strips the folder** — more moving parts than the built-in folding, and harder to check.

### References

- [Android Emergency Drill guide](../guides/android-emergency-drill.md).
- Gotcha: [mobile Jest folders and router guards are not isolation](../gotchas/mobile-jest-folders-and-router-guards-are-not-isolation.md).
- Link file: `ADR-113-android-emergency-drill-release-exclusion.realizes.json`.
