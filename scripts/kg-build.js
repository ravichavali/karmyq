#!/usr/bin/env node
'use strict';

const path = require('path');
const { register } = require('tsx/cjs/api');

const ROOT = path.resolve(__dirname, '..');

// Sprint 151 H1: a module that fails to load is KG_LOADER_ERROR, apart from a failure inside the CLI, which the CLI
// formats itself. Only structured fields are printed: the requiring module's repo path and the loader error class.
function loaderFailure(error, format, registering) {
  const stack = error && Array.isArray(error.requireStack) ? error.requireStack : [];
  const from = typeof stack[0] === 'string' ? path.relative(ROOT, stack[0]).split(path.sep).join('/') : null;
  const failure = {
    code: 'KG_LOADER_ERROR',
    path: from,
    line: null,
    type: registering ? 'loader.REGISTER'
      : error && error.code === 'MODULE_NOT_FOUND' ? 'loader.MODULE_NOT_FOUND' : 'loader.REQUIRE',
  };
  return format ? format(failure) : 'KG_LOADER_ERROR -:- (loader.REQUIRE)';
}

let format = null;
let main = null;
let unregister = null;
let registering = false;
try {
  ({ formatOperationalError: format } = require('../tests/knowledge-graph/errors'));
  registering = true;
  unregister = register();
  registering = false;
  ({ main } = require('../tests/knowledge-graph/cli'));
} catch (error) {
  process.stderr.write(`Knowledge graph failed: ${loaderFailure(error, format, registering)}\n`);
  process.exitCode = 1;
}
try {
  if (main) process.exitCode = main(process.argv.slice(2), { rootDir: ROOT });
} catch {
  process.stderr.write('Knowledge graph failed: KG_OPERATIONAL_ERROR -:- (unclassified)\n');
  process.exitCode = 1;
} finally {
  if (unregister) unregister();
}
