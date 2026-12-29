/**
 * Sprint 161: the page tour ids in apps/frontend/src/lib/onboarding/workflows.ts. The capture marks them all seen
 * (hooks/useOnboarding.ts stores them under `karmyq_onboarding`), so no tour covers a screenshot.
 * Pinned against workflows.ts by tests/regression/sprint-161-capture-guard.test.ts.
 */
export const ONBOARDING_TOURS = ['inventory', 'feed', 'communities', 'requests', 'activities'] as const;
