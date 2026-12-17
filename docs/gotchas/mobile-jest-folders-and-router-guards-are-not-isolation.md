# Mobile Jest folders and router guards are not isolation boundaries

Mobile runs plain Jest (`apps/mobile/package.json:11`) with broad test discovery (`apps/mobile/jest.config.js:21`). A failing test in `apps/mobile/tests/tdd/` fails normal mobile tests. Keep red tests uncommitted until green unless a separately approved effort changes discovery.

A navigation guard is not evidence that drill code was excluded from the Android release bundle. For exclusion, use a separate development entry outside the shipping build graph; prove the marker is detectable in a dev artifact and absent from its release counterpart. Verify release navigation and deep links separately. Confirm proposed entry wiring with the installed toolchain.
