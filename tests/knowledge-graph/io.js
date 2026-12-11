'use strict';

const fs = require('fs');
const path = require('path');
const { isSidecarPath } = require('../../scripts/lib/describes');
const { trackedAt } = require('../../scripts/lib/tracked-files');
const { fsType, kgError } = require('./errors');

const GRAPH_PATH = 'docs/generated/knowledge-graph/graph.json';

// The message keeps Sprint A's developer text; H1 prints only the structured fields (errors.js).
function inputError(code, relativePath, type, path = relativePath) {
  return kgError(code, { path, type, message: `${code}: ${relativePath}` });
}

// The `s` flag lets `.` match a newline: a Git path may contain one, and must keep its identity.
function isEventSource(p) {
  return (/^services\/[^/]+\/src\/.+\.[jt]s$/s.test(p) && !/\.(test|spec)\.[jt]s$/s.test(p)) ||
    /^packages\/shared\/events\/[^/]+\.[jt]s$/s.test(p);
}

function trackedSources(rootDir) {
  try {
    return trackedAt(rootDir);
  } catch {
    throw kgError('KG_SOURCE_LIST_FAILED', { type: 'git.LS_FILES' });
  }
}

// `tracked` is the full `git ls-files` list; collectInputs reads it once and also hands it to buildDocRoutes (H3).
function listSources(rootDir, tracked = trackedSources(rootDir)) {
  return tracked.filter(p =>
    p === 'docs/ontology.yaml' ||
    p === 'docs/BUGS.md' ||
    /^docs\/(adr|concepts|guides)\/[^/]+\.md$/.test(p) ||
    p === 'docs/adr/nav-groups.json' ||
    isSidecarPath(p) ||
    /^docs\/gotchas\/[^/]+\.(json|md)$/.test(p) ||
    p === 'services/registry.json' ||
    isEventSource(p) ||
    /^apps\/landing\/src\/data\/docs\/.+\.json$/s.test(p) ||
    /^infrastructure\/postgres\/.+\.sql$/s.test(p)
  ).sort();
}

function contained(root, target) {
  const relative = path.relative(root, target);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

function sourcePath(rootDir, relativePath) {
  if (typeof relativePath !== 'string' || relativePath === '' || relativePath.includes('\0')) {
    throw inputError('UNSAFE_SOURCE_PATH', String(relativePath), 'path.UNSAFE', null);
  }
  if (path.posix.isAbsolute(relativePath) || path.win32.isAbsolute(relativePath) || /^[a-z]:/i.test(relativePath)) {
    throw inputError('UNSAFE_SOURCE_PATH', relativePath, 'path.UNSAFE', null);
  }
  const normalized = path.posix.normalize(relativePath.replace(/\\/g, '/'));
  const segments = normalized.split('/');
  if (normalized === '..' || normalized.startsWith('../') || segments.some(s => s.toLowerCase() === '.git')) {
    throw inputError('UNSAFE_SOURCE_PATH', relativePath, 'path.UNSAFE', null);
  }
  const root = path.resolve(rootDir);
  const target = path.resolve(root, ...segments);
  if (!contained(root, target)) throw inputError('UNSAFE_SOURCE_PATH', relativePath, 'path.UNSAFE', null);
  return { root, target, normalized };
}

function readSource(rootDir, relativePath) {
  const { root, target, normalized } = sourcePath(rootDir, relativePath);
  let realRoot;
  let realTarget;
  try {
    realRoot = fs.realpathSync.native(root);
    realTarget = fs.realpathSync.native(target);
  } catch (cause) {
    throw inputError('SOURCE_READ_ERROR', normalized, fsType(cause));
  }
  const realRelative = path.relative(realRoot, realTarget);
  if (!contained(realRoot, realTarget) || realRelative.split(path.sep).some(segment => segment.toLowerCase() === '.git')) {
    throw inputError('UNSAFE_SOURCE_PATH', normalized, 'path.UNSAFE');
  }
  try {
    return fs.readFileSync(realTarget, 'utf8');
  } catch (cause) {
    throw inputError('SOURCE_READ_ERROR', normalized, fsType(cause));
  }
}

function outputError(type = 'path.UNSAFE_OUTPUT') {
  return inputError('UNSAFE_GRAPH_OUTPUT', GRAPH_PATH, type);
}

function writeGraph(rootDir, graph) {
  const root = path.resolve(rootDir);
  let realRoot;
  try {
    realRoot = fs.realpathSync.native(root);
  } catch (cause) {
    throw outputError(fsType(cause, 'fs.WRITE'));
  }
  let parent = root;
  for (const segment of ['docs', 'generated', 'knowledge-graph']) {
    parent = path.join(parent, segment);
    let realParent;
    try {
      if (fs.existsSync(parent)) {
        const stat = fs.lstatSync(parent);
        if (stat.isSymbolicLink() || !stat.isDirectory()) throw outputError();
      } else {
        fs.mkdirSync(parent);
      }
      realParent = fs.realpathSync.native(parent);
    } catch (cause) {
      throw cause && cause.code === 'UNSAFE_GRAPH_OUTPUT' ? cause : outputError(fsType(cause, 'fs.WRITE'));
    }
    if (!contained(realRoot, realParent)) throw outputError();
  }
  const output = path.join(root, ...GRAPH_PATH.split('/'));
  let stat;
  try {
    stat = fs.lstatSync(output);
  } catch (error) {
    if (error.code !== 'ENOENT') throw outputError(fsType(error, 'fs.WRITE'));
  }
  if (stat && (stat.isSymbolicLink() || !stat.isFile())) throw outputError();
  try {
    fs.writeFileSync(output, `${JSON.stringify(graph, null, 2)}\n`, 'utf8');
  } catch (cause) {
    throw outputError(fsType(cause, 'fs.WRITE'));
  }
}

module.exports = { GRAPH_PATH, isEventSource, listSources, readSource, trackedSources, writeGraph };
