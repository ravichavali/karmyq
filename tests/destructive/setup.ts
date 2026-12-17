/**
 * Jest `setupFiles` module for the dedicated destructive config and the first setup file of each
 * service's jest.db-wip.config.js (community, request, social-graph). Runs before the test file and
 * so before any service module is imported (social-graph builds its Pool at import time). No dotenv:
 * nothing may fill in a developer target. Exported with `export =` because Jest awaits a CommonJS
 * setupFiles module only when `module.exports` is itself a function.
 */
import { applyResetTarget, validateResetTarget } from './resetTarget';

export = async (): Promise<void> => {
  const validatedUrl = await validateResetTarget(process.env);
  applyResetTarget(validatedUrl, process.env);
};
