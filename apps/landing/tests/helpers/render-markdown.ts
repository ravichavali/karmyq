/**
 * Shared test helper: render markdown through the docs page's own renderer
 * (apps/landing/scripts/render-markdown.mjs) in one child process. Named without `.test` so jest's
 * testMatch (`**\/tests/**\/*.test.ts`) never collects it as a suite.
 */
import { spawnSync } from 'child_process';
import * as path from 'path';

const LANDING_ROOT = path.resolve(__dirname, '..', '..');
const RENDER_SCRIPT = path.join(LANDING_ROOT, 'scripts', 'render-markdown.mjs');

/** Render every markdown string once (id -> markdown in, id -> HTML out). Fails loudly. */
export function renderAll(map: Record<string, string>): Record<string, string> {
  const res = spawnSync(process.execPath, [RENDER_SCRIPT], {
    input: JSON.stringify(map),
    encoding: 'utf8',
    cwd: LANDING_ROOT,
    maxBuffer: 512 * 1024 * 1024,
  });
  if (res.error) throw new Error(`renderer failed to start: ${res.error.message}`);
  if (res.status !== 0) {
    throw new Error(`renderer exited with status ${res.status}: ${res.stderr}`);
  }
  if (!res.stdout || res.stdout.trim() === '') {
    throw new Error(`renderer produced no output. stderr: ${res.stderr}`);
  }
  const parsed = JSON.parse(res.stdout) as Record<string, string>;
  for (const id of Object.keys(map)) {
    if (typeof parsed[id] !== 'string') throw new Error(`renderer returned no HTML for ${id}`);
  }
  return parsed;
}
