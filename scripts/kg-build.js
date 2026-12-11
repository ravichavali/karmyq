#!/usr/bin/env node
'use strict';

const path = require('path');
const { register } = require('tsx/cjs/api');

const unregister = register();
try {
  const { main } = require('../tests/knowledge-graph/cli');
  process.exitCode = main(process.argv.slice(2), { rootDir: path.resolve(__dirname, '..') });
} catch {
  process.stderr.write('Knowledge graph failed: KG_OPERATIONAL_ERROR\n');
  process.exitCode = 1;
} finally {
  unregister();
}
