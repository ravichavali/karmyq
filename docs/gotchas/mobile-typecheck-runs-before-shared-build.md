# The phone app's type-check runs before the shared package is built

CI's "Lint & Type Check" job runs `npm run type-check --workspace=apps/mobile` right after `npm ci`, before `packages/shared/dist` exists. The phone app's tests import backend and gateway source (Sprint 158 contract and gateway tests), and that source imports `@karmyq/shared/...` subpaths. The app's TypeScript settings follow the shared package's `exports`, which point at `dist`, so in CI those imports cannot be found and every value from them becomes `any`. A local run passes because a built `dist` is already there.

Map each subpath the app reaches to source in `apps/mobile/tsconfig.json` (`@karmyq/shared/emergency` to `packages/shared/src/emergency`, `@karmyq/shared/utils/*` to `packages/shared/utils/*`). To reproduce CI, move `packages/shared/dist` aside and run the app's type-check. `apps/mobile/tests/regression/sprint-158-typecheck-without-shared-dist.test.ts` fails if the mappings go missing.
