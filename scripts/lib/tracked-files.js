'use strict';

const { execFileSync } = require('child_process');

/**
 * Tracked paths matching git pathspecs: the live arbiter, never a directory glob (moved here from
 * tests/regression/helpers/workspaces.ts in Sprint 151 H5 so the knowledge graph loads without TypeScript).
 *
 * `execFileSync`, not `execSync`: on Windows `execSync` routes through `cmd.exe`, which does not strip single quotes,
 * so a quoted glob reaches git as a literal and matches nothing. A silently empty list is how a discovery-based gate
 * goes vacuously green. Git's stderr is captured, not inherited: a caller reports the failure in its own words
 * (Sprint 151 H1), and the thrown error still carries Git's text for a developer.
 */
function trackedAt(rootDir, ...pathspecs) {
  return execFileSync('git', ['ls-files', '-z', ...pathspecs], {
    cwd: rootDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  })
    .split('\0')
    .filter(p => p && !p.includes('node_modules'));
}

module.exports = { trackedAt };
