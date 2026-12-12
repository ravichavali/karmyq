// Sprint 152 B8 (Codex R5-3, R6-4): one list of the modules `scripts/feedback-loop.js` loads, for scratch repositories
// that run the real `feedback:check` entry point. `kgFixture` copies only the knowledge-graph modules, so these suites
// copy this list instead; sprint-152-feedback-realizes checks it against the entry point's relative require closure.
import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import { put, stage } from './kg-cli';
import { ROOT } from './workspaces';

export const FEEDBACK_MODULES = [
  'scripts/feedback-loop.js',
  'scripts/gotcha-registry.js',
  'scripts/lib/describes.js',
  'scripts/lib/exemption-registry.js',
  'scripts/lib/json-error-line.js',
  'scripts/lib/markdown-fences.js',
  'scripts/lib/realizes.js',
  'scripts/lib/tracked-files.js',
  'scripts/readability-check.js',
];

/** A scratch git repository holding the feedback modules, with one fixture commit; returns its root. */
export function feedbackRepository(make: (prefix: string) => string, files: Record<string, string> = {}): string {
  const root = make('feedback-');
  execFileSync('git', ['init', '--quiet'], { cwd: root });
  for (const file of FEEDBACK_MODULES) put(root, file, readFileSync(join(ROOT, file), 'utf8'));
  for (const [file, body] of Object.entries(files)) put(root, file, body);
  stage(root, ...FEEDBACK_MODULES, ...Object.keys(files));
  execFileSync('git', ['-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '--quiet', '--no-verify', '-m', 'fixture'], { cwd: root });
  return root;
}

/** Runs the copied entry point in a scratch repository. */
export function runFeedback(root: string, args: string[]): string {
  return execFileSync(process.execPath, ['scripts/feedback-loop.js', ...args], { cwd: root, encoding: 'utf8', timeout: 30000 });
}
