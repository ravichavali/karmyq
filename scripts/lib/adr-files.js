'use strict';

const fs = require('fs');
const path = require('path');

function isAdrFilename(file) {
  return file.startsWith('ADR-') && file.endsWith('.md');
}

function listAdrFiles(rootDir, { paths } = {}) {
  if (paths !== undefined) {
    if (!Array.isArray(paths)) throw new TypeError('paths must be an array when supplied');
    return Array.from(new Set(paths
      .filter(p => typeof p === 'string')
      .map(p => p.replace(/\\/g, '/'))
      .map(p => /^docs\/adr\/([^/]+)$/.exec(p))
      .filter(match => match && isAdrFilename(match[1]))
      .map(match => match[1]))).sort();
  }

  const dir = path.join(rootDir, 'docs', 'adr');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(isAdrFilename).sort();
}

module.exports = { listAdrFiles };
