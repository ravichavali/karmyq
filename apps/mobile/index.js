/**
 * App entry (package.json `main`). Sprint 157, ADR-113: the emergency drill is left out of release builds.
 *
 * A release bundle is built with `__DEV__` false, so Metro folds this condition to false and drops the drill's
 * `require` before it collects dependencies: the drill's code never enters the bundle, even with the flag set.
 * tests/regression/emergency-drill-release.test.ts proves it on a real release bundle.
 *
 * Use `require`, not `import`: imports are hoisted and would load both branches.
 */
if (__DEV__ && process.env.EXPO_PUBLIC_KARMYQ_DRILL === "1") {
  require("./features/emergency-drill/entry");
} else {
  require("expo-router/entry");
}
