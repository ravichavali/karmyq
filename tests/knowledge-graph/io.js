'use strict';

const fs = require('fs');
const path = require('path');
const { trackedAt } = require('../regression/helpers/workspaces');

const GRAPH_PATH = 'docs/generated/knowledge-graph/graph.json';

function inputError(code, relativePath) {
  const error = new Error(`${code}: ${relativePath}`);
  error.code = code;
  return error;
}

function listSources(rootDir) {
  return trackedAt(rootDir).filter(p =>
    p === 'docs/ontology.yaml' ||
    p === 'docs/BUGS.md' ||
    /^docs\/(adr|concepts|guides)\/[^/]+\.md$/.test(p) ||
    /^docs\/gotchas\/[^/]+\.(json|md)$/.test(p) ||
    p === 'services/registry.json' ||
    (/^services\/[^/]+\/src\/.+\.[jt]s$/.test(p) && !/\.(test|spec)\.[jt]s$/.test(p)) ||
    /^packages\/shared\/events\/[^/]+\.[jt]s$/.test(p) ||
    /^apps\/landing\/src\/data\/docs\/.+\.json$/.test(p) ||
    /^infrastructure\/postgres\/.+\.sql$/.test(p)
  ).sort();
}

function contained(root, target) {
  const relative = path.relative(root, target);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

function sourcePath(rootDir, relativePath) {
  if (typeof relativePath !== 'string' || relativePath === '' || relativePath.includes('\0')) {
    throw inputError('UNSAFE_SOURCE_PATH', String(relativePath));
  }
  if (path.posix.isAbsolute(relativePath) || path.win32.isAbsolute(relativePath) || /^[a-z]:/i.test(relativePath)) {
    throw inputError('UNSAFE_SOURCE_PATH', relativePath);
  }
  const normalized = path.posix.normalize(relativePath.replace(/\\/g, '/'));
  const segments = normalized.split('/');
  if (normalized === '..' || normalized.startsWith('../') || segments.some(s => s.toLowerCase() === '.git')) {
    throw inputError('UNSAFE_SOURCE_PATH', relativePath);
  }
  const root = path.resolve(rootDir);
  const target = path.resolve(root, ...segments);
  if (!contained(root, target)) throw inputError('UNSAFE_SOURCE_PATH', relativePath);
  return { root, target, normalized };
}

function readSource(rootDir, relativePath) {
  const { root, target, normalized } = sourcePath(rootDir, relativePath);
  let realRoot;
  let realTarget;
  try {
    realRoot = fs.realpathSync.native(root);
    realTarget = fs.realpathSync.native(target);
  } catch {
    throw inputError('SOURCE_READ_ERROR', normalized);
  }
  if (!contained(realRoot, realTarget)) throw inputError('UNSAFE_SOURCE_PATH', normalized);
  try {
    return fs.readFileSync(realTarget, 'utf8');
  } catch {
    throw inputError('SOURCE_READ_ERROR', normalized);
  }
}

function outputError(relativePath = GRAPH_PATH) {
  return inputError('UNSAFE_GRAPH_OUTPUT', relativePath);
}

function writeGraph(rootDir, graph) {
  const root = path.resolve(rootDir);
  const realRoot = fs.realpathSync.native(root);
  let parent = root;
  for (const segment of ['docs', 'generated', 'knowledge-graph']) {
    parent = path.join(parent, segment);
    if (fs.existsSync(parent)) {
      if (fs.lstatSync(parent).isSymbolicLink() || !fs.lstatSync(parent).isDirectory()) throw outputError();
    } else {
      try {
        fs.mkdirSync(parent);
      } catch {
        throw outputError();
      }
    }
    if (!contained(realRoot, fs.realpathSync.native(parent))) throw outputError();
  }
  const output = path.join(root, ...GRAPH_PATH.split('/'));
  let stat;
  try {
    stat = fs.lstatSync(output);
  } catch (error) {
    if (error.code !== 'ENOENT') throw outputError();
  }
  if (stat && (stat.isSymbolicLink() || !stat.isFile())) throw outputError();
  try {
    fs.writeFileSync(output, `${JSON.stringify(graph, null, 2)}\n`, 'utf8');
  } catch {
    throw outputError();
  }
}

module.exports = { GRAPH_PATH, listSources, readSource, writeGraph };
