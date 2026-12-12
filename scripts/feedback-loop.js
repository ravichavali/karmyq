#!/usr/bin/env node
/**
 * Feedback Loop Automation
 *
 * Detects changes and prompts to update correct context files
 * Run automatically via git hooks or manually
 */

const fs = require('fs');
const path = require('path');
const { execFileSync, execSync } = require('child_process');
const { isOverdue, isSidecarPath, pagePathFor, parseAsOf, parseDescribes } = require('./lib/describes');
const { adrPathFor, isRealizesPath, matchesLink, parseRealizes } = require('./lib/realizes');
const { trackedAt } = require('./lib/tracked-files');

const REGISTRY_PATH = path.join(__dirname, '../services/registry.json');

// Warn-first gate (CLAUDE.md pre-merge checklist): surface tests that were skipped
// without an obvious justification, so a silent `describe.skip` can't slip into a
// merge. ADVISORY ONLY — this never blocks; it just lists what to confirm/remove.
const SKIP_RE = /\b(?:describe|it|test)\.skip\b|\bxit\b|\bxdescribe\b/;
const TEST_FILE_RE = /\.(?:test|spec)\.[tj]sx?$/;

// Pure + injectable readFile so it's unit-testable without touching disk.
function detectSkippedTests(changedFiles, readFile) {
  const read = readFile || ((f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'));
  const hits = [];
  for (const file of changedFiles) {
    if (!TEST_FILE_RE.test(file)) continue;
    let content;
    try {
      content = read(file);
    } catch {
      continue; // file unreadable (e.g. deleted) — nothing to warn about
    }
    const lines = content.split('\n');
    lines.forEach((line, idx) => {
      // Match against the line with string literals removed: a REAL skip has the token
      // outside quotes (`it.skip('desc')`), while a fixture/description that merely mentions
      // skipping has it inside quotes. Stripping quotes kills those false positives — the
      // exact heartburn this gate must avoid (e.g. this detector's own test file).
      const code = line
        .replace(/"[^"]*"/g, '')
        .replace(/'[^']*'/g, '')
        .replace(/`[^`]*`/g, '');
      if (!SKIP_RE.test(code)) return;
      // Treat as documented (and stay quiet) if there's a comment on the same line
      // or the line directly above — the common ways people justify a skip. Forgiving
      // on purpose: this is advisory, so we'd rather under-warn than nag.
      const sameLineComment = /\/\/|\/\*/.test(line);
      const prevLineComment = idx > 0 && /^\s*(\/\/|\/\*|\*)/.test(lines[idx - 1]);
      if (sameLineComment || prevLineComment) return;
      hits.push({ file, line: idx + 1, text: line.trim() });
    });
  }
  return hits;
}

// Readability (warn-only, Sprint 149): sentence length and unexplained acronyms in decision
// records (plain section), concept pages and guides. ADVISORY ONLY. Injectable readFile.
const { checkFile, isCheckedPath } = require('./readability-check');
const READABILITY_REPORT_CAP = 20;

function detectReadability(changedFiles, readFile) {
  const read = readFile || ((f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'));
  const hits = [];
  for (const file of changedFiles) {
    if (!isCheckedPath(file)) continue; // skip the read for paths checkFile would ignore
    let content;
    try {
      content = read(file);
    } catch {
      continue; // unreadable (e.g. deleted) — nothing to check
    }
    hits.push(...checkFile(file, content));
  }
  return hits;
}

// Every staged change as { status, path }, deletions included (renames put the new path last). The CONTEXT checks
// below drop deletions; the describes stale-page section keeps them (Sprint 151 B4, spec "Deletions").
function getStagedChanges() {
  try {
    const output = execFileSync('git', ['diff', '--cached', '--name-status', '-z'], { encoding: 'utf8' });
    const fields = output.split('\0');
    const changes = [];
    for (let i = 0; i < fields.length && fields[i];) {
      const status = fields[i];
      const count = /^[RC]/.test(status) ? 2 : 1;
      const paths = fields.slice(i + 1, i + 1 + count);
      // A rename or copy keeps its source path as `from`: a rename moves that path away (see deletedPaths).
      changes.push(count === 2 ? { status, path: paths[1], from: paths[0] } : { status, path: paths[0] });
      i += 1 + count;
    }
    return changes;
  } catch (error) {
    return [];
  }
}

/**
 * Paths a staged change takes away: deletions, and the source path of a rename (Sprint 152 PR B code review). A copy
 * keeps its source, so it is not here.
 */
function deletedPaths(changes) {
  return changes.flatMap(change => {
    if (change.status[0] === 'D') return [change.path];
    if (change.status[0] === 'R' && typeof change.from === 'string') return [change.from];
    return [];
  });
}

function getChangedFiles(changes = getStagedChanges()) {
  // A removed route/schema/package file (e.g. decommissioning a service) is not a live change needing a
  // CONTEXT/registry update.
  return changes.filter(change => change.status[0] !== 'D').map(change => change.path);
}

// Sprint 151 B3/B4: `docs/concepts/<slug>.describes.json` sidecars, read with the dependency-free reader (no graph
// build, so the hook stays fast). A malformed sidecar is a warning here; `kg check` is where it fails.
function readSidecars(trackedFiles, readFile) {
  const read = readFile || ((f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'));
  return trackedFiles.filter(isSidecarPath).sort().map(file => {
    try {
      const { sidecar, problems } = parseDescribes(read(file));
      return { path: file, sidecar, problems };
    } catch {
      return { path: file, sidecar: null, problems: [{ code: 'KG_DESCRIBES_UNREADABLE', line: null, field: null }] };
    }
  });
}

// The node ID a changed source file stands for: an ADR by its number, a concept page or guide by its slug.
function describedNodeId(file) {
  const adr = /^docs\/adr\/ADR-(\d+)-[^/]*\.md$/.exec(file);
  if (adr) return `adr:${adr[1].padStart(3, '0')}`;
  const concept = /^docs\/(?:concepts|guides)\/([^/]+)\.md$/.exec(file);
  return concept ? `concept:${concept[1]}` : null;
}

// Pages whose declared targets' source files are in the change set: advisory only. `changedFiles` and `deletedFiles`
// are arguments so tests supply them; the CLI passes the staged diff.
function detectStaleDescribedPages(changedFiles, deletedFiles, sidecars) {
  const changed = new Map();
  for (const [files, deleted] of [[changedFiles, false], [deletedFiles, true]]) {
    for (const file of files) {
      const id = describedNodeId(file);
      if (id && !changed.has(id)) changed.set(id, { file, deleted });
    }
  }
  const stale = [];
  const unreadable = [];
  for (const entry of sidecars) {
    if (!entry.sidecar) {
      const problem = entry.problems[0] || {};
      unreadable.push({ sidecar: entry.path, code: problem.code, line: problem.line, field: problem.field });
      continue;
    }
    for (const target of entry.sidecar.describes) {
      const hit = changed.get(target);
      if (hit) stale.push({ page: pagePathFor(entry.path), sidecar: entry.path, target, file: hit.file, deleted: hit.deleted });
    }
  }
  return { stale, unreadable };
}

function overdueDescribedPages(sidecars, asOf) {
  return sidecars.filter(entry => entry.sidecar && isOverdue(entry.sidecar, asOf.date))
    .map(entry => ({ page: pagePathFor(entry.path), sidecar: entry.path, reviewBy: entry.sidecar.review_by }));
}

// A tracked path may hold a newline or another control character, which would forge a second report line.
const oneLine = value => String(value).replace(/[\u0000-\u001f\u007f]/g, ch => `\\x${ch.charCodeAt(0).toString(16).padStart(2, '0')}`);

function unreadableLine(item) {
  const where = item.line ? `:${item.line}` : '';
  const field = item.field ? ` (${item.field})` : '';
  return `  ${oneLine(item.sidecar)}${where}  ${item.code}${field}\n`;
}

function generateDescribesReport({ stale, unreadable }) {
  if (!stale.length && !unreadable.length) return '';
  let report = '';
  if (stale.length) {
    report += '📄 Concept Pages That May Be Stale (advisory):\n';
    for (const item of stale) {
      report += `  ${oneLine(item.page)} describes ${item.target}, whose source ${oneLine(item.file)} ${item.deleted ? 'is deleted' : 'changed'}\n`;
    }
    report += '  ✅ TODO: reread each page; update it, or its sidecar\'s targets, checked and review_by dates.\n\n';
  }
  if (unreadable.length) {
    report += '⚠️  Describes Sidecars That Do Not Parse (advisory here; kg check fails on them):\n';
    for (const item of unreadable) report += unreadableLine(item);
    report += '\n';
  }
  return report;
}

// Printed on every run, staged changes or not, with the date used (spec B3).
function generateReviewReport(sidecars, asOf) {
  const overdue = overdueDescribedPages(sidecars, asOf);
  let report = `📅 Describes reviews as of ${asOf.text}: ${overdue.length} overdue\n`;
  for (const item of overdue) report += `  ${oneLine(item.page)} was due for review by ${item.reviewBy} (${oneLine(item.sidecar)})\n`;
  return report;
}

// Sprint 152 B8 (ADR-110): `docs/adr/<ADR file stem>.realizes.json` link files, read with the dependency-free reader;
// no graph build (ADR-109 critical note 8), so symbol checks stay in `kg check` and this matches paths and symbol files.
// A malformed link file is a warning here; `kg check` is where it fails.
function readLinkFiles(trackedFiles, readFile) {
  const read = readFile || ((f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'));
  const trackedSet = new Set(trackedFiles);
  return trackedFiles.filter(isRealizesPath).sort().map(file => {
    const adrFile = adrPathFor(file);
    const number = adrFile ? /^docs\/adr\/ADR-(\d+)/.exec(adrFile) : null;
    const adr = number ? `ADR-${number[1].padStart(3, '0')}` : null;
    // A link file that names no tracked ADR is reported as one that does not parse, never as "null describes this
    // code"; `kg check` fails on it as KG_REALIZES_ORPHAN (Sprint 152 PR B code review).
    if (!adr || !trackedSet.has(adrFile)) {
      return { path: file, adr, link: null, problems: [{ code: 'KG_REALIZES_ORPHAN', line: 1, field: null }] };
    }
    try {
      const { link, problems } = parseRealizes(read(file));
      return { path: file, adr, link, problems };
    } catch {
      return { path: file, adr, link: null, problems: [{ code: 'KG_REALIZES_UNREADABLE', line: null, field: null }] };
    }
  });
}

// Staged changes inside a link file's declared scope, or to a declared symbol's file: advisory only.
function detectRealizedChanges(changedFiles, deletedFiles, linkFiles) {
  const changed = [];
  const unreadable = [];
  for (const entry of linkFiles) {
    if (!entry.link) {
      const problem = entry.problems[0] || {};
      unreadable.push({ sidecar: entry.path, code: problem.code, line: problem.line, field: problem.field });
      continue;
    }
    for (const [files, deleted] of [[changedFiles, false], [deletedFiles, true]]) {
      for (const file of files) {
        if (matchesLink(entry.link, file)) changed.push({ adr: entry.adr, link: entry.path, file, deleted });
      }
    }
  }
  return { changed, unreadable };
}

function generateRealizesReport({ changed, unreadable }) {
  let report = '';
  if (changed.length) {
    report += '🧭 ADRs That Describe Changed Code (advisory):\n';
    for (const item of changed) {
      report += `  ${item.adr} describes this code; check it still holds: ${oneLine(item.file)} ${item.deleted ? 'is deleted' : 'changed'} (${oneLine(item.link)})\n`;
    }
    report += '\n';
  }
  if (unreadable.length) {
    report += '⚠️  ADR Link Files That Do Not Parse (advisory here; kg check fails on them):\n';
    for (const item of unreadable) report += unreadableLine(item);
    report += '\n';
  }
  return report;
}

// Printed on every run, beside the describes reviews, with the date used (spec B4).
function generateLinkReviewReport(linkFiles, asOf) {
  const overdue = linkFiles.filter(entry => entry.link && isOverdue(entry.link, asOf.date));
  let report = `📅 ADR link file reviews as of ${asOf.text}: ${overdue.length} overdue\n`;
  for (const item of overdue) report += `  ${item.adr}'s link file was due for review by ${item.link.review_by} (${oneLine(item.path)})\n`;
  return report;
}

function analyzeChanges(changedFiles) {
  const updates = {
    servicesChanged: new Set(),
    apiChanges: [],
    schemaChanges: [],
    dependencyChanges: [],
    needsRegistryUpdate: false,
    needsADR: false,
    needsSimulationUpdate: false,
    missingContextUpdates: [],
    missingMigrationDocs: [],
    newAdrWithoutIndex: false,
    adrModifiedWithoutIndex: false,
    sharedPackageChanged: false,
    sharedPackageContextMissing: false,
    eventPatternChanges: [],
    skippedTests: [],
    readabilityFindings: [],
  };

  changedFiles.forEach(file => {
    // Service changes
    const serviceMatch = file.match(/^services\/([^/]+)\//);
    if (serviceMatch) {
      const serviceName = serviceMatch[1];
      updates.servicesChanged.add(serviceName);

      // API route changes
      if (file.includes('/routes/')) {
        updates.apiChanges.push({
          service: serviceName,
          file: file,
          action: 'UPDATE_CONTEXT_API_SECTION'
        });
      }

      // Database changes
      if (file.includes('/database/') || file.includes('/models/')) {
        updates.schemaChanges.push({
          service: serviceName,
          file: file,
          action: 'UPDATE_CONTEXT_SCHEMA_SECTION'
        });
      }

      // Package.json changes (new dependencies)
      if (file.endsWith('package.json')) {
        updates.dependencyChanges.push({
          service: serviceName,
          file: file,
          action: 'CHECK_REGISTRY_DEPENDENCIES'
        });
      }
    }

    // Registry changes
    if (file === 'services/registry.json') {
      updates.needsRegistryUpdate = true;
    }

    // Database schema changes
    if (file.includes('infrastructure/postgres/init.sql') ||
        file.includes('infrastructure/postgres/migrations/')) {
      updates.schemaChanges.push({
        service: 'ALL',
        file: file,
        action: 'UPDATE_ALL_SERVICE_CONTEXTS'
      });
    }

    // New service detection
    if (file.includes('services/') && !file.includes('registry.json')) {
      const newServiceMatch = file.match(/^services\/([^/]+)\/src\/index\.ts$/);
      if (newServiceMatch) {
        updates.needsSimulationUpdate = true;
      }
    }

    // ADR added or modified without index update
    if (file.match(/^docs\/adr\/ADR-\d+.*\.md$/)) {
      updates.newAdrWithoutIndex = true;
    }

    // Migration added — check if CONTEXT.md schema section was also updated
    if (file.match(/^infrastructure\/postgres\/migrations\//)) {
      updates.missingMigrationDocs.push(file);
    }

    // Shared package changes
    if (file.startsWith('packages/shared/')) {
      updates.sharedPackageChanged = true;
      // Check for new types, exports, or matching logic changes
      if (file.includes('/matching/') || file.includes('/types') || file.includes('/schemas/')) {
        updates.eventPatternChanges.push({ file, type: 'shared-pattern' });
      }
    }

    // Event handler changes (new event types)
    if (file.includes('/events/') || file.includes('/subscribers/') || file.includes('/publishers/')) {
      const svcMatch = file.match(/^services\/([^/]+)\//);
      if (svcMatch) {
        updates.eventPatternChanges.push({ file, service: svcMatch[1], type: 'event' });
      }
    }
  });

  // Cross-check: route files changed but CONTEXT.md not included
  const contextFilesChanged = new Set(
    changedFiles.filter(f => f.endsWith('CONTEXT.md')).map(f => {
      const m = f.match(/^services\/([^/]+)\//);
      return m ? m[1] : null;
    }).filter(Boolean)
  );

  updates.servicesChanged.forEach(service => {
    const hasRouteChange = updates.apiChanges.some(c => c.service === service);
    if (hasRouteChange && !contextFilesChanged.has(service)) {
      updates.missingContextUpdates.push(service);
    }
  });

  // Cross-check: ADR modified but README index not updated
  const adrFilesChanged = changedFiles.some(f => f.match(/^docs\/adr\/ADR-\d+.*\.md$/));
  const adrIndexChanged = changedFiles.includes('docs/adr/README.md');
  if (adrFilesChanged && !adrIndexChanged) {
    updates.adrModifiedWithoutIndex = true;
  }

  // Cross-check: shared package changed but CONTEXT.md not updated
  if (updates.sharedPackageChanged) {
    const sharedContextChanged = changedFiles.some(f => f.startsWith('packages/shared/') && f.endsWith('CONTEXT.md'));
    if (!sharedContextChanged) {
      updates.sharedPackageContextMissing = true;
    }
  }

  updates.skippedTests = detectSkippedTests(changedFiles);
  updates.readabilityFindings = detectReadability(changedFiles);

  return updates;
}

function generateFeedbackReport(updates) {
  if (updates.servicesChanged.size === 0 &&
      !updates.needsRegistryUpdate &&
      !updates.needsADR &&
      !updates.newAdrWithoutIndex &&
      !updates.sharedPackageChanged &&
      updates.missingMigrationDocs.length === 0 &&
      updates.eventPatternChanges.length === 0 &&
      (updates.skippedTests || []).length === 0 &&
      updates.readabilityFindings.length === 0) {
    return null;
  }

  let report = '\n';
  report += '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n';
  report += '🔄 FEEDBACK LOOP: Context Updates Needed\n';
  report += '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n';

  // API Changes
  if (updates.apiChanges.length > 0) {
    report += '📡 API Changes Detected:\n';
    updates.apiChanges.forEach(change => {
      report += `\n  Service: ${change.service}\n`;
      report += `  File: ${change.file}\n`;
      report += `  ✅ TODO:\n`;
      report += `     1. Update services/${change.service}/CONTEXT.md "API Endpoints" section\n`;
      report += `     2. Update services/registry.json "apis.provides" array\n`;
      report += `     3. Run: npm run analyze:services\n`;
      report += `     4. If used by frontend: Document in apps/frontend/.claude/API_CHANGES.md\n`;
    });
    report += '\n';
  }

  // Schema Changes
  if (updates.schemaChanges.length > 0) {
    report += '🗄️  Database Schema Changes Detected:\n';
    updates.schemaChanges.forEach(change => {
      report += `\n  Service: ${change.service}\n`;
      report += `  File: ${change.file}\n`;
      report += `  ✅ TODO:\n`;
      if (change.service === 'ALL') {
        report += `     1. Update infrastructure/postgres/init.sql\n`;
        report += `     2. Create migration in infrastructure/postgres/migrations/\n`;
        report += `     3. Update affected service CONTEXT.md files\n`;
      } else {
        report += `     1. Update services/${change.service}/CONTEXT.md "Database Schema" section\n`;
        report += `     2. Update infrastructure/postgres/init.sql if schema changed\n`;
        report += `     3. Create migration script if needed\n`;
      }
    });
    report += '\n';
  }

  // Dependency Changes
  if (updates.dependencyChanges.length > 0) {
    report += '📦 Dependency Changes Detected:\n';
    updates.dependencyChanges.forEach(change => {
      report += `\n  Service: ${change.service}\n`;
      report += `  File: ${change.file}\n`;
      report += `  ✅ TODO:\n`;
      report += `     1. Update services/registry.json "dependencies" section\n`;
      report += `     2. Run: npm run analyze:services (check for circular deps)\n`;
      report += `     3. Update services/${change.service}/.claude/README.md if needed\n`;
    });
    report += '\n';
  }

  // New Service
  if (updates.needsSimulationUpdate) {
    report += '🆕 New Service Detected:\n';
    report += `  ✅ TODO:\n`;
    report += `     1. Add entry to services/registry.json\n`;
    report += `     2. Run: node scripts/generate-service-context.js\n`;
    report += `     3. Add to docker-compose.yml\n`;
    report += `     4. Add to infrastructure/postgres/init.sql (if needs schema)\n`;
    report += `     5. Update services/simulation-service to test new service\n`;
    report += `     6. Run: npm run analyze:services\n\n`;
  }

  // Registry Update
  if (updates.needsRegistryUpdate) {
    report += '📋 Service Registry Updated:\n';
    report += `  ✅ TODO:\n`;
    report += `     1. Run: npm run analyze:services\n`;
    report += `     2. Review services/dependency-graph.md\n`;
    report += `     3. Review services/impact-analysis.md\n`;
    report += `     4. Regenerate service contexts: node scripts/generate-service-context.js\n\n`;
  }

  // Missing CONTEXT.md updates for route changes
  if (updates.missingContextUpdates.length > 0) {
    report += '⚠️  Route Changes Without CONTEXT.md Update:\n';
    updates.missingContextUpdates.forEach(service => {
      report += `\n  Service: ${service}\n`;
      report += `  ✅ TODO: Update services/${service}/CONTEXT.md "API Endpoints" section\n`;
    });
    report += '\n';
  }

  // Migration added without schema docs
  if (updates.missingMigrationDocs.length > 0) {
    report += '⚠️  Migration Added — Verify Schema Docs:\n';
    updates.missingMigrationDocs.forEach(file => {
      report += `  File: ${file}\n`;
    });
    report += `  ✅ TODO: Update affected service CONTEXT.md "Database Schema" sections\n\n`;
  }

  // ADR added or modified
  if (updates.newAdrWithoutIndex) {
    report += '📝 ADR Changed:\n';
    if (updates.adrModifiedWithoutIndex) {
      report += `  ✅ TODO: Update docs/adr/README.md index (status may have changed)\n`;
    } else {
      report += `  ✅ TODO: Verify docs/adr/README.md index is up to date\n`;
    }
    report += `  ✅ TODO: If status changed to Implemented, update the ADR file\n\n`;
  }

  // Shared package changes
  if (updates.sharedPackageChanged) {
    report += '📦 Shared Package Changed:\n';
    if (updates.sharedPackageContextMissing) {
      report += `  ⚠️  packages/shared/CONTEXT.md not updated\n`;
    }
    report += `  ✅ TODO:\n`;
    report += `     1. Update packages/shared/CONTEXT.md with new exports/types\n`;
    report += `     2. If new concept introduced, consider creating an ADR\n`;
    report += `     3. Verify consuming services are updated\n\n`;
  }

  // Event pattern changes
  if (updates.eventPatternChanges.length > 0) {
    report += '🔔 Event/Pattern Changes Detected:\n';
    updates.eventPatternChanges.forEach(change => {
      report += `  File: ${change.file}\n`;
    });
    report += `  ✅ TODO:\n`;
    report += `     1. Update services/registry.json "events" section if new events added\n`;
    report += `     2. Update affected service CONTEXT.md files\n`;
    report += `     3. If new pattern type, consider creating an ADR\n\n`;
  }

  // Architectural Changes
  if (updates.servicesChanged.size > 3) {
    report += '🏗️  Significant Changes Detected:\n';
    report += `  Services affected: ${Array.from(updates.servicesChanged).join(', ')}\n`;
    report += `  ✅ TODO:\n`;
    report += `     1. Consider creating ADR in docs/adr/\n`;
    report += `     2. Update docs/ARCHITECTURE.md if patterns changed\n`;
    report += `     3. Update root CLAUDE.md if global patterns changed\n\n`;
  }

  // Skipped tests (warn-first — advisory only, never blocks)
  if ((updates.skippedTests || []).length > 0) {
    report += '⏭️  Skipped Tests Without an Obvious Justification:\n';
    updates.skippedTests.forEach(hit => {
      report += `  ${hit.file}:${hit.line}  ${hit.text}\n`;
    });
    report += `  ✅ TODO: remove the skip, or add a comment justifying it (same line or line above).\n`;
    report += `     (Advisory — this does not block the merge.)\n\n`;
  }

  // Readability (warn-only — advisory, never blocks; cap 20 lines)
  const readability = updates.readabilityFindings;
  if (readability.length > 0) {
    report += '📖 Readability (warn-only):\n';
    readability.slice(0, READABILITY_REPORT_CAP).forEach(hit => {
      report += `  ${hit.file}:${hit.line}  ${hit.message}\n`;
    });
    if (readability.length > READABILITY_REPORT_CAP) {
      report += `  …${readability.length - READABILITY_REPORT_CAP} more\n`;
    }
    report += `  ✅ TODO: shorten the sentence or spell the acronym out at first use.\n`;
    report += `     (Advisory — this does not block the merge. Run: npm run docs:readability)\n\n`;
  }

  report += '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n';
  report += '💡 TIP: Use git commit hooks to automate these checks\n';
  report += '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n';

  return report;
}

const USAGE = 'Usage: node scripts/feedback-loop.js [--as-of YYYY-MM-DD]';

function trackedFiles() {
  try {
    return trackedAt(path.join(__dirname, '..'));
  } catch {
    return [];
  }
}

// Injectable so tests can run it in-process; the CLI uses the staged diff and the tracked list.
function main(argv = process.argv.slice(2), {
  log = (text) => console.log(text),
  error = (text) => console.error(text),
  changes = getStagedChanges,
  tracked = trackedFiles,
  readFile,
  now = new Date(),
} = {}) {
  let asOf = null;
  if (argv.length === 0) asOf = parseAsOf(undefined, now);
  else if (argv.length === 2 && argv[0] === '--as-of') asOf = parseAsOf(argv[1], now);
  if (!asOf) {
    error(USAGE);
    return 2;
  }
  const staged = changes();
  const changedFiles = getChangedFiles(staged);
  const deletedFiles = deletedPaths(staged);
  const trackedList = tracked();
  const sidecars = readSidecars(trackedList, readFile);
  const linkFiles = readLinkFiles(trackedList, readFile);

  if (staged.length === 0) {
    log('ℹ️  No staged changes detected');
  } else {
    const report = changedFiles.length ? generateFeedbackReport(analyzeChanges(changedFiles)) : null;
    const describes = generateDescribesReport(detectStaleDescribedPages(changedFiles, deletedFiles, sidecars));
    const realizes = generateRealizesReport(detectRealizedChanges(changedFiles, deletedFiles, linkFiles));
    if (report) log(report);
    if (describes) log(describes);
    if (realizes) log(realizes);
    if (!report && !describes && !realizes) log('✅ No context updates needed for these changes');
  }
  log(generateReviewReport(sidecars, asOf));
  log(generateLinkReviewReport(linkFiles, asOf));
  return 0;
}

if (require.main === module) {
  process.exitCode = main();
}

module.exports = {
  analyzeChanges, generateFeedbackReport, detectSkippedTests, detectReadability,
  deletedPaths, describedNodeId, detectStaleDescribedPages, generateDescribesReport, generateReviewReport, getChangedFiles,
  main, overdueDescribedPages, readSidecars,
  detectRealizedChanges, generateLinkReviewReport, generateRealizesReport, readLinkFiles,
};
