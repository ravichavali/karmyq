'use strict';

// The routes the docs generator publishes, moved from scripts/generate-docs.ts in Sprint 151 H5 so the knowledge
// graph loads without TypeScript. generate-docs.ts imports GUIDE_ORDER and GUIDE_SLUGS from here and re-exports
// buildDocRoutes.
//
// Sprint 151 H3: `paths` is an optional list of repo-relative tracked files (`git ls-files`). The generator omits it
// and reads disk, as before; the graph passes the full tracked list, so an untracked ADR, concept, guide or service
// CONTEXT file never counts as a published route.

const fs = require('fs');
const path = require('path');
const { listAdrFiles } = require('./adr-files');

// Ordered list controls sidebar display order
const GUIDE_ORDER = [
  'sharing-your-things-guide',
  'getting-started-guide',
  'joining-karmyq-guide',
  'dashboard-home',
  'making-requests-guide',
  'fulfilling-requests-guide',
  'managing-commitments-guide',
  'match-lifecycle',
  'finding-communities-guide',
  'admin-community-guide',
  'group-communities-guide',
  'community-trust-model-guide',
  'understanding-karma-guide',
  'trust-connections-guide',
  'using-service-providers-guide',
  'provider-mode-guide',
  'provider-dibs-guide',
  'dibs-request',
  'managing-notifications-guide',
  'understanding-trust',
  'profile-guide',
  'onboarding-guide',
  'trust-graph',
  'interaction-half-life',
  'community-fission',
  'fusion',
  'your-memory-and-relationships-guide',
  'emergency-radio',
  'demo-data',
];

const GUIDE_SLUGS = {
  'getting-started-guide': 'getting-started',
  'joining-karmyq-guide': 'joining-karmyq',
  'making-requests-guide': 'making-requests',
  'fulfilling-requests-guide': 'fulfilling-requests',
  'managing-commitments-guide': 'managing-commitments',
  'finding-communities-guide': 'finding-communities',
  'admin-community-guide': 'admin-community',
  'group-communities-guide': 'group-communities',
  'community-trust-model-guide': 'community-trust-model',
  'understanding-karma-guide': 'understanding-karma',
  'trust-connections-guide': 'trust-connections',
  'using-service-providers-guide': 'using-service-providers',
  'provider-mode-guide': 'provider-mode',
  'provider-dibs-guide': 'provider-dibs',
  'dibs-request': 'dibs-request',
  'match-lifecycle': 'match-lifecycle',
  'managing-notifications-guide': 'managing-notifications',
  'understanding-trust': 'understanding-trust',
  'profile-guide': 'profile-guide',
  'onboarding-guide': 'onboarding',
  'trust-graph': 'trust-graph',
  'interaction-half-life': 'interaction-half-life',
  'community-fission': 'community-fission',
  'fusion': 'fusion',
  'your-memory-and-relationships-guide': 'your-memory-and-relationships',
  'demo-data': 'demo-data',
};

function readText(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch {
    return null;
  }
}

/** Platform concept pages (`docs/concepts/*.md`), unsorted: shared by generateConceptPages and buildDocRoutes. */
function listConceptFiles(rootDir, { paths } = {}) {
  if (paths !== undefined) {
    return paths
      .map(p => /^docs\/concepts\/([^/]+\.md)$/.exec(p))
      .filter(Boolean)
      .map(match => match[1]);
  }
  const dir = path.join(rootDir, 'docs', 'concepts');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => f.endsWith('.md'));
}

/** Build the routes the generator publishes, from the same sources and rules the generators use. */
function buildDocRoutes(rootDir, { paths } = {}) {
  if (paths !== undefined && !Array.isArray(paths)) throw new TypeError('paths must be an array when supplied');
  const list = paths === undefined ? undefined : paths.filter(p => typeof p === 'string').map(p => p.replace(/\\/g, '/'));
  const tracked = list === undefined ? null : new Set(list);
  const present = relativePath => (tracked ? tracked.has(relativePath) : fs.existsSync(path.join(rootDir, relativePath)));
  const base = f => f.replace(/\.md$/, '');

  const adrs = new Set(listAdrFiles(rootDir, { paths: list }).map(base));
  const concepts = new Set(listConceptFiles(rootDir, { paths: list }).map(base));
  const guides = {};
  for (const fileBase of GUIDE_ORDER) {
    if (present(`docs/guides/${fileBase}.md`)) {
      guides[fileBase] = GUIDE_SLUGS[fileBase] || fileBase;
    }
  }
  const services = new Set();
  const registryText = tracked && !tracked.has('services/registry.json')
    ? null : readText(path.join(rootDir, 'services', 'registry.json'));
  const registry = JSON.parse(registryText || '{}');
  for (const [name, config] of Object.entries(registry.services || {})) {
    if (config.path && present(`${config.path}/CONTEXT.md`) && config.path === `services/${name}`) {
      services.add(name);
    }
  }
  return { adrs, concepts, guides, services };
}

module.exports = { GUIDE_ORDER, GUIDE_SLUGS, buildDocRoutes, listConceptFiles };
