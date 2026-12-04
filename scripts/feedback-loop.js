#!/usr/bin/env node
/**
 * Feedback Loop Automation
 *
 * Detects changes and prompts to update correct context files
 * Run automatically via git hooks or manually
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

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

function getChangedFiles() {
  try {
    // --name-status so we can drop deletions: a removed route/schema/package file
    // (e.g. decommissioning a service) is not a live change needing a CONTEXT/registry update.
    const output = execSync('git diff --cached --name-status', { encoding: 'utf8' });
    return output
      .trim()
      .split('\n')
      .filter(Boolean)
      .map(line => line.split('\t'))
      .filter(([status]) => status && status[0] !== 'D')
      .map(parts => parts[parts.length - 1]); // path (renames put the new path last)
  } catch (error) {
    return [];
  }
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

function main() {
  const changedFiles = getChangedFiles();

  if (changedFiles.length === 0) {
    console.log('ℹ️  No staged changes detected');
    return;
  }

  const updates = analyzeChanges(changedFiles);
  const report = generateFeedbackReport(updates);

  if (report) {
    console.log(report);
  } else {
    console.log('✅ No context updates needed for these changes');
  }
}

if (require.main === module) {
  main();
}

module.exports = { analyzeChanges, generateFeedbackReport, detectSkippedTests, detectReadability };
