'use strict';

const fs = require('fs');
const path = require('path');
const ts = require('typescript');
const { listAdrFiles } = require('../../scripts/lib/adr-files');
const { NAV_GROUPS_PATH, parseNavGroups, stripAdrNavLines, validateAdrNav } = require('../../scripts/lib/adr-nav');
const { isSidecarPath, pagePathFor, parseDescribes } = require('../../scripts/lib/describes');
const { rewriteDocLinks } = require('../../scripts/lib/doc-links');
const { DEMONSTRATES_PATH, parseDemonstrates } = require('../../scripts/lib/demonstrates');
const { adrPathFor, isRealizesPath, parseRealizes } = require('../../scripts/lib/realizes');
const { scopeMatches } = require('../../scripts/gotcha-registry');
const { kgError } = require('./errors');
const { ADR_LIFECYCLE, normalizeAdrStatus, readAdrHeaderStatus, resolveSuccessors } = require('./adr-status');

const BUG_SEVERITIES = new Set(['critical', 'high', 'medium', 'low']);
const BUG_AREAS = new Set([
  'security', 'auth', 'community', 'request', 'reputation', 'notification', 'messaging',
  'social-graph', 'cleanup', 'geocoding', 'simulation', 'frontend', 'mobile', 'landing',
  'infrastructure', 'ci', 'docs',
]);
const METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD']);

const compareText = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const compareEvidence = (a, b) => compareText(a.path, b.path) || a.line - b.line;
const evidenceKey = item => `${item.path}\0${item.line}`;
const uniqueEvidence = items => Array.from(new Map(items.map(item => [evidenceKey(item), item])).values()).sort(compareEvidence);
const sourceLines = text => text.replace(/\r\n?/g, '\n').split('\n');
const at = (filePath, line = 1) => ({ path: filePath, line });

function jsonArrayValueEvidence(file, name, value) {
  if (!file) return null;
  const source = ts.parseJsonText(file.path, file.text);
  let result = null;
  const visit = node => {
    if (ts.isPropertyAssignment(node) && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)) &&
      node.name.text === name && ts.isArrayLiteralExpression(node.initializer)) {
      for (const element of node.initializer.elements) {
        if (ts.isStringLiteral(element) && element.text === value && !result) {
          result = at(file.path, source.getLineAndCharacterOfPosition(element.getStart(source)).line + 1);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return result;
}

// Last duplicate key wins, as in JSON.parse, so evidence names the value the graph actually used.
function jsonProperty(object, key) {
  if (!object || !ts.isObjectLiteralExpression(object)) return undefined;
  let value;
  for (const property of object.properties) {
    if (ts.isPropertyAssignment(property) && (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) &&
      property.name.text === key) value = property.initializer;
  }
  return value;
}

// Cites services.<name>.apis.provides[index] itself: a string declaration, or an object's "path".
function providesEvidence(source, serviceName, index) {
  if (!source || !source.statements[0]) return null;
  const services = jsonProperty(source.statements[0].expression, 'services');
  const provides = jsonProperty(jsonProperty(jsonProperty(services, serviceName), 'apis'), 'provides');
  const element = provides && ts.isArrayLiteralExpression(provides) ? provides.elements[index] : undefined;
  const target = element && ts.isObjectLiteralExpression(element) ? jsonProperty(element, 'path') : element;
  return target ? at(source.fileName, source.getLineAndCharacterOfPosition(target.getStart(source)).line + 1) : null;
}

const SQL_WORD = /[A-Za-z_][A-Za-z0-9_$]*/y;
const SQL_DOLLAR = /\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/y;

// PostgreSQL lexing under standard_conforming_strings: comments, string constants and dollar-quoted bodies are
// skipped, and a double-quoted identifier is one name token whose text is never read as SQL. Tokens carry lines.
function sqlTokens(text) {
  const tokens = [];
  let index = 0;
  let line = 1;
  const skipTo = end => {
    for (; index < end; index += 1) if (text[index] === '\n') line += 1;
  };
  const quoteEnd = (start, quote, backslashEscapes) => {
    let cursor = start + 1;
    while (cursor < text.length) {
      if (backslashEscapes && text[cursor] === '\\') cursor += 2;
      else if (text[cursor] === quote && text[cursor + 1] === quote) cursor += 2;
      else if (text[cursor] === quote) return cursor + 1;
      else cursor += 1;
    }
    return text.length;
  };
  while (index < text.length) {
    const char = text[index];
    let match = null;
    SQL_WORD.lastIndex = index;
    SQL_DOLLAR.lastIndex = index;
    if (text.startsWith('--', index)) {
      const end = text.indexOf('\n', index);
      skipTo(end < 0 ? text.length : end);
    } else if (text.startsWith('/*', index)) {
      let depth = 0;
      let cursor = index;
      while (cursor < text.length) {
        if (text.startsWith('/*', cursor)) {
          depth += 1;
          cursor += 2;
        } else if (text.startsWith('*/', cursor)) {
          depth -= 1;
          cursor += 2;
          if (depth === 0) break;
        } else cursor += 1;
      }
      skipTo(cursor);
    } else if (char === "'") {
      skipTo(quoteEnd(index, "'", false));
    } else if (char === '"') {
      const end = quoteEnd(index, '"', false);
      tokens.push({ kind: 'name', quoted: true, value: text.slice(index + 1, end - 1).replace(/""/g, '"'), line });
      skipTo(end);
    } else if (char === '$' && (match = SQL_DOLLAR.exec(text))) {
      const end = text.indexOf(match[0], index + match[0].length);
      skipTo(end < 0 ? text.length : end + match[0].length);
    } else if ((match = SQL_WORD.exec(text))) {
      // Only an E'' string treats backslash as an escape.
      if (/^[Ee]$/.test(match[0]) && text[index + 1] === "'") skipTo(quoteEnd(index + 1, "'", true));
      else {
        tokens.push({ kind: 'name', quoted: false, value: match[0], line });
        skipTo(index + match[0].length);
      }
    } else {
      if (!/\s/.test(char)) tokens.push({ kind: 'punct', value: char, line });
      skipTo(index + 1);
    }
  }
  return tokens;
}

// CREATE SCHEMA [IF NOT EXISTS] name, and the schema in CREATE TABLE [IF NOT EXISTS] schema.table, across lines.
// Unquoted names fold to lower case as PostgreSQL does; the evidence line is the declared name's.
function sqlSchemaDeclarations(text) {
  const tokens = sqlTokens(text);
  const word = (token, value) => Boolean(token && token.kind === 'name' && !token.quoted && token.value.toUpperCase() === value);
  const schemaName = token => token && token.kind === 'name' && (token.quoted || !['IF', 'AUTHORIZATION'].includes(token.value.toUpperCase()))
    ? { name: token.quoted ? token.value : token.value.toLowerCase(), line: token.line } : null;
  const found = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const table = word(tokens[index + 1], 'TABLE');
    if (!word(tokens[index], 'CREATE') || !(table || word(tokens[index + 1], 'SCHEMA'))) continue;
    let cursor = index + 2;
    if (word(tokens[cursor], 'IF') && word(tokens[cursor + 1], 'NOT') && word(tokens[cursor + 2], 'EXISTS')) cursor += 3;
    const declared = schemaName(tokens[cursor]);
    const qualified = Boolean(tokens[cursor + 1] && tokens[cursor + 1].kind === 'punct' && tokens[cursor + 1].value === '.');
    if (declared && (!table || qualified)) found.push(declared);
  }
  return found;
}

const INPUT_TYPES = {
  KG_REGISTRY_INVALID: 'schema.REGISTRY',
  KG_GOTCHA_INVALID: 'schema.GOTCHA',
  KG_PUBLIC_OUTPUT_INVALID: 'json.SYNTAX',
  KG_DEMO_MANIFEST_INVALID: 'typescript.PARSE',
};

// H1: structured fields for the formatter; `line` is null when the producer does not know it.
function inputError(code, filePath, line = null) {
  return kgError(code, { path: filePath, line, type: INPUT_TYPES[code] });
}

function diagnostic(code, message, evidence) {
  return { code, severity: 'warning', message, evidence: uniqueEvidence(evidence) };
}

// Sprint 154 (D1): the one place that turns an ADR header into its blocking diagnostic, for a numbered record and for a
// tracked ADR-*.md with no number alike. `label` is `ADR-NNN` or the file stem. Null for a valid lifecycle status.
function adrHeaderDiagnostic(label, filePath, titleLine, header, status) {
  if (!header.declared) return diagnostic('ADR_STATUS_HEADER_MISSING', `${label} has no status in its header`, [at(filePath, titleLine)]);
  if (status.base === 'unknown') return diagnostic('ADR_STATUS_UNKNOWN', `${label} header status is not a lifecycle status`, [at(filePath, header.line)]);
  return null;
}

function cleanMarkdown(value) {
  return value.replace(/[\*_~`]/g, '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').trim();
}

function parseAdrIndex(text, statuses = ADR_LIFECYCLE) {
  const result = new Map();
  sourceLines(text).forEach((line, index) => {
    const match = /^\s*-\s*\[ADR-(\d+)(?::\s*([^\]]+))?\]\(([^)]+)\)\s*(?:—\s*(.*))?$/.exec(line);
    if (!match) return;
    const suffix = match[4] || '';
    const normalized = normalizeAdrStatus(suffix, statuses);
    const cleaned = cleanMarkdown(suffix).replace(/^[^A-Za-z]+/, '');
    const statusMatch = /^(partially\s+implemented|proposed|accepted|implemented|superseded|deprecated)\b/i.exec(cleaned);
    result.set(match[1].padStart(3, '0'), {
      path: match[3],
      label: match[2] ? match[2].trim() : null,
      status: statusMatch ? statusMatch[1] : cleaned,
      statusRaw: suffix,
      base: normalized.base,
      detail: normalized.detail,
      line: index + 1,
    });
  });
  return result;
}

function extractTitle(lines, fallback) {
  const index = lines.findIndex(line => /^#\s+ADR-\d+/i.test(line));
  if (index < 0) return { title: fallback, line: 1 };
  return { title: lines[index].replace(/^#\s+/, '').trim(), line: index + 1 };
}

function headingFragment(value) {
  return cleanMarkdown(value)
    .replace(/\s+#+\s*$/, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .toLowerCase()
    .trim()
    .replace(/[^\p{Letter}\p{Number}\p{Mark} _-]/gu, '')
    .replace(/\s+/g, '-');
}

function headingFragments(lines) {
  return new Set(lines.filter(line => /^#{1,6}\s+/.test(line)).map(line => headingFragment(line.replace(/^#{1,6}\s+/, ''))));
}

function relatedReferences(lines) {
  const references = [];
  lines.forEach((line, index) => {
    if (!/^\s*\*\*Related\*\*\s*:/i.test(line)) return;
    let remainder = line;
    for (const match of line.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)) {
      if (!/ADR-\d+/i.test(match[1]) && !/ADR-\d+/i.test(match[2])) continue;
      references.push({ label: match[1], target: match[2], line: index + 1 });
      remainder = remainder.replace(match[0], ' ');
    }
    for (const match of remainder.matchAll(/\bADR-(\d+)\b/gi)) {
      references.push({ label: match[0], target: null, number: match[1].padStart(3, '0'), line: index + 1 });
    }
  });
  return references;
}

function coverage(family, files, records, complete = true) {
  return { family, files: Array.from(new Set(files)).sort(), records, complete };
}

// Sprint 151 B5 (ADR-109): ADR navigation is in use once `docs/adr/nav-groups.json` or any navigation line exists;
// then the groups file must be valid and every indexed ADR must carry valid lines, or the landing generator would stop.
// A tree with neither (a fixture shaped like the tree before B5) has nothing to check. Input errors, like a malformed
// sidecar: code, path, line and type only.
function validateNavigation(fileMap, adrRecords) {
  const adrs = adrRecords.map(record => ({ path: record.filePath, slug: record.name, text: fileMap.get(record.filePath).text }));
  const groupsFile = fileMap.get(NAV_GROUPS_PATH);
  if (!groupsFile) {
    if (adrs.some(adr => stripAdrNavLines(adr.text) !== adr.text)) {
      throw kgError('KG_ADR_NAV_GROUPS_MISSING', { path: NAV_GROUPS_PATH, type: 'input.MISSING' });
    }
    return;
  }
  const { groups, problems } = parseNavGroups(groupsFile.text);
  if (!groups) {
    const [first] = problems;
    throw kgError(first.code, { path: first.path, line: first.line, type: first.type });
  }
  const [first] = validateAdrNav(groups, adrs);
  if (first) throw kgError(`KG_${first.code}`, { path: first.path, line: first.line, type: first.type });
}

// A tracked link file or sidecar that does not parse is an input error at its first problem (codes and lines only).
function throwFirstProblem(filePath, problems) {
  if (!problems.length) return;
  const [first] = problems;
  throw kgError(first.code, { path: filePath, line: first.line, type: first.type, message: `${first.code}: ${filePath}` });
}

function scanDocuments({ rootDir, files, registry, gotchas, docRoutes, tracked, adrStatuses = ADR_LIFECYCLE }) {
  if (!registry || typeof registry !== 'object' || Array.isArray(registry) ||
    !registry.services || typeof registry.services !== 'object' || Array.isArray(registry.services)) {
    throw inputError('KG_REGISTRY_INVALID', 'services/registry.json');
  }
  const nodes = [];
  const edges = [];
  const diagnostics = [];
  const fileMap = new Map(files.map(file => [file.path, { ...file, text: file.text.replace(/\r\n?/g, '\n') }]));
  const registryFile = fileMap.get('services/registry.json');
  const registryLines = registryFile ? sourceLines(registryFile.text) : [];
  const registrySource = registryFile ? ts.parseJsonText(registryFile.path, registryFile.text) : null;
  const serviceEvidenceFor = name => {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const index = registryLines.findIndex(line => new RegExp(`^\\s*"${escaped}"\\s*:`).test(line));
    return at('services/registry.json', index < 0 ? 1 : index + 1);
  };
  const registryEvidence = (needle, fallback = 1, serviceName) => {
    let start = 0;
    let end = registryLines.length;
    if (serviceName && registryLines.length > 0) {
      start = serviceEvidenceFor(serviceName).line - 1;
      const indent = /^(\s*)/.exec(registryLines[start] || '')[1].length;
      for (let index = start + 1; index < registryLines.length; index += 1) {
        if (/^\s*}/.test(registryLines[index]) && /^(\s*)/.exec(registryLines[index])[1].length <= indent) {
          end = index;
          break;
        }
      }
    }
    const index = registryLines.findIndex((line, lineIndex) => lineIndex >= start && lineIndex < end && line.includes(needle));
    return at('services/registry.json', index < 0 ? fallback : index + 1);
  };
  const addNode = (id, type, label, attributes, evidence) => nodes.push({
    id, type, label, attributes, evidence: uniqueEvidence(Array.isArray(evidence) ? evidence : [evidence]),
  });
  const addEdge = (from, type, to, evidence) => edges.push({
    from, type, to, evidence: uniqueEvidence(Array.isArray(evidence) ? evidence : [evidence]),
  });

  const indexedAdrNames = listAdrFiles(rootDir, { paths: Array.from(fileMap.keys()) });
  const diskAdrNames = listAdrFiles(rootDir);
  const sourceDifferences = {
    diskOnly: diskAdrNames.filter(name => !indexedAdrNames.includes(name)),
    indexOnly: indexedAdrNames.filter(name => !diskAdrNames.includes(name)),
  };
  for (const name of sourceDifferences.diskOnly) {
    diagnostics.push(diagnostic('ADR_DISK_ONLY', `${name} is present on disk but absent from the indexed ADR inventory`, [at(`docs/adr/${name}`)]));
  }
  for (const name of sourceDifferences.indexOnly) {
    diagnostics.push(diagnostic('ADR_INDEX_ONLY', `${name} is indexed but absent from disk; its graph facts are omitted`, [at(`docs/adr/${name}`)]));
    diagnostics.push(diagnostic('PUBLIC_OUTPUT_MISSING', `Generated public output is missing for indexed ${name}`, [at(`apps/landing/src/data/docs/concepts/${name.replace(/\.md$/i, '').toLowerCase()}.json`)]));
  }

  const adrRecords = [];
  for (const name of indexedAdrNames) {
    const filePath = `docs/adr/${name}`;
    const file = fileMap.get(filePath);
    if (!file || !fs.existsSync(path.join(rootDir, 'docs', 'adr', name))) continue;
    const numberMatch = /^ADR-(\d+)/i.exec(name);
    if (!numberMatch) {
      // Sprint 154 (D1): a tracked ADR-*.md with no number is still part of the tracked corpus, so its header is checked.
      const header = readAdrHeaderStatus(file.text);
      const label = name.replace(/\.md$/i, '');
      const found = adrHeaderDiagnostic(label, filePath, extractTitle(sourceLines(file.text), label).line, header, normalizeAdrStatus(header.raw, adrStatuses));
      if (found) diagnostics.push(found);
      continue;
    }
    const lines = sourceLines(file.text);
    const number = numberMatch[1].padStart(3, '0');
    const title = extractTitle(lines, name.replace(/\.md$/i, ''));
    const header = readAdrHeaderStatus(file.text);
    const status = normalizeAdrStatus(header.raw, adrStatuses);
    adrRecords.push({ name, filePath, number, lines, title, status, statusRaw: header.raw, statusLine: header.line, statusDeclared: header.declared });
  }

  // Sprint 154 (D1): both header diagnostics come from this one pass over every tracked record, BEFORE the unique-number
  // filter, so either member of a duplicate-number pair is validated. `kg check` blocks on these two codes (cli.js).
  for (const record of adrRecords) {
    const found = adrHeaderDiagnostic(`ADR-${record.number}`, record.filePath, record.title.line, { declared: record.statusDeclared, line: record.statusLine }, record.status);
    if (found) diagnostics.push(found);
  }

  validateNavigation(fileMap, adrRecords);

  const adrsByNumber = new Map();
  for (const record of adrRecords) {
    const group = adrsByNumber.get(record.number) || [];
    group.push(record);
    adrsByNumber.set(record.number, group);
  }
  for (const [number, group] of adrsByNumber) {
    if (group.length > 1) {
      diagnostics.push(diagnostic('ADR_NUMBER_DUPLICATE', `ADR-${number} has multiple indexed source files`, group.map(record => at(record.filePath, record.title.line))));
    }
  }

  const indexFile = fileMap.get('docs/adr/README.md');
  const adrIndex = indexFile ? parseAdrIndex(indexFile.text, adrStatuses) : new Map();
  const adrByPath = new Map(adrRecords.map(record => [record.filePath, record]));
  const adrFileCounts = new Map([...adrsByNumber].map(([number, group]) => [Number(number), group.length]));
  const uniqueAdrRecords = adrRecords.filter(record => adrsByNumber.get(record.number).length === 1);
  // Sprint 152 B4 (ADR-110): `docs/adr/<ADR file stem>.realizes.json` link files. A malformed tracked link file, or one
  // whose stem names no ADR record (an untracked or deleted ADR file, `README.realizes.json`), is an input error,
  // like a malformed describes sidecar; it is never skipped (Sprint 152 PR B code review).
  const links = Array.from(fileMap.values()).filter(file => isRealizesPath(file.path))
    .sort((a, b) => compareText(a.path, b.path))
    .map(file => {
      const record = adrByPath.get(adrPathFor(file.path));
      if (!record) {
        throw kgError('KG_REALIZES_ORPHAN', { path: file.path, line: 1, type: 'schema.REALIZES', message: `KG_REALIZES_ORPHAN: ${file.path}` });
      }
      const { link, problems } = parseRealizes(file.text);
      throwFirstProblem(file.path, problems);
      return { file, link, record };
    });
  const linkByAdr = new Map(links.map(entry => [entry.record.filePath, entry]));
  // Sprint 152 B7 (ADR-110, P4): the demo link file. Malformed when tracked is an input error, like a link file.
  const demoFile = fileMap.get(DEMONSTRATES_PATH) || null;
  let demoLinks = null;
  if (demoFile) {
    const { links: parsed, problems } = parseDemonstrates(demoFile.text);
    throwFirstProblem(demoFile.path, problems);
    demoLinks = parsed;
  }
  for (const record of uniqueAdrRecords) {
    const linked = linkByAdr.get(record.filePath);
    addNode(`adr:${record.number}`, 'ADR', record.title.title, {
      number: record.number,
      path: record.filePath,
      status: record.status.base,
      statusRaw: record.statusRaw,
      statusDetail: record.status.detail,
      statusPartial: record.status.partial,
      statusSuccessors: resolveSuccessors(record.status.successors, record.number, adrFileCounts),
      ...(linked ? { realizes: {
        source: linked.file.path,
        owner: linked.link.owner,
        checked: linked.link.checked,
        review_by: linked.link.review_by,
        symbols: linked.link.symbols.map(symbol => ({ path: symbol.path, name: symbol.name })),
      } } : {}),
    }, [at(record.filePath, record.title.line), at(record.filePath, record.statusLine)]);
    const indexed = adrIndex.get(record.number);
    if (indexed && indexed.base !== record.status.base) {
      diagnostics.push(diagnostic('ADR_STATUS_INDEX_MISMATCH',
        `ADR-${record.number} header is ${record.status.base} but its index entry is ${indexed.base}`,
        [at(record.filePath, record.statusLine)]));
    }
  }

  for (const record of adrRecords) {
    if (adrsByNumber.get(record.number).length !== 1) continue;
    for (const reference of relatedReferences(record.lines)) {
      const evidence = at(record.filePath, reference.line);
      let target = null;
      let fragmentValid = true;
      if (reference.target !== null) {
        if (/^[a-z][a-z0-9+.-]*:/i.test(reference.target)) continue;
        const [rawPath, rawFragment] = reference.target.split('#', 2);
        let decodedPath = rawPath;
        let fragment = rawFragment;
        try {
          decodedPath = decodeURIComponent(rawPath);
          fragment = rawFragment === undefined ? undefined : decodeURIComponent(rawFragment);
        } catch {
          diagnostics.push(diagnostic('ADR_RELATED_TARGET_MISSING', `Related ADR target cannot be decoded: ${reference.target}`, [evidence]));
          continue;
        }
        const targetPath = path.posix.normalize(path.posix.join('docs/adr', decodedPath));
        target = adrByPath.get(targetPath) || null;
        if (!target) {
          diagnostics.push(diagnostic('ADR_RELATED_TARGET_MISSING', `Related ADR target is absent or case-mismatched: ${reference.target}`, [evidence]));
          continue;
        }
        fragmentValid = fragment === undefined || fragment === '' || headingFragments(target.lines).has(fragment);
        if (!fragmentValid) {
          diagnostics.push(diagnostic('ADR_RELATED_FRAGMENT_MISSING', `Related ADR fragment does not exist: ${reference.target}`, [evidence]));
        }
      } else {
        const candidates = adrsByNumber.get(reference.number) || [];
        if (candidates.length !== 1) {
          diagnostics.push(diagnostic('ADR_RELATED_TARGET_MISSING', `Related ADR-${reference.number} is absent or ambiguous`, [evidence]));
          continue;
        }
        target = candidates[0];
      }
      const referenceNumber = /\bADR-(\d+)\b/i.exec(reference.label);
      if (referenceNumber && referenceNumber[1].padStart(3, '0') !== target.number) {
        diagnostics.push(diagnostic('ADR_RELATED_TARGET_MISSING', `Related label and target identify different ADRs: ${reference.label}`, [evidence]));
        continue;
      }
      const cleanedLabel = cleanMarkdown(reference.label).trim();
      if (cleanedLabel.includes(':') && compareText(cleanedLabel.toLowerCase(), target.title.title.toLowerCase()) !== 0) {
        diagnostics.push(diagnostic('ADR_RELATED_LABEL_MISMATCH', `Related ADR label does not match the target title: ${reference.label}`, [evidence]));
        continue;
      }
      if (fragmentValid && adrsByNumber.get(target.number).length === 1) {
        addEdge(`adr:${record.number}`, 'related-to', `adr:${target.number}`, evidence);
      }
    }
    for (const number of resolveSuccessors(record.status.successors, record.number, adrFileCounts)) {
      addEdge(`adr:${adrsByNumber.get(number)[0].number}`, 'supersedes', `adr:${record.number}`, at(record.filePath, record.statusLine));
    }
  }

  const serviceNames = new Set(Object.keys(registry.services));
  for (const [name, config] of Object.entries(registry.services)) {
    if (!config || typeof config !== 'object' || Array.isArray(config)) throw inputError('KG_REGISTRY_INVALID', 'services/registry.json');
    const serviceEvidence = serviceEvidenceFor(name);
    addNode(`service:${name}`, 'Service', name, {
      path: typeof config.path === 'string' ? config.path : null,
      databaseSchemaWildcard: Array.isArray(config.database_schemas) && config.database_schemas.includes('all'),
    }, serviceEvidence);
  }
  for (const [name, config] of Object.entries(registry.services)) {
    const serviceEvidence = serviceEvidenceFor(name);
    const dependencies = config.dependencies && config.dependencies.services !== undefined ? config.dependencies.services : [];
    if (!Array.isArray(dependencies) || dependencies.some(item => typeof item !== 'string')) {
      throw inputError('KG_REGISTRY_INVALID', 'services/registry.json');
    }
    for (const dependency of dependencies) {
      const dependencyEvidence = registryEvidence(`"${dependency}"`, serviceEvidence.line, name);
      if (!serviceNames.has(dependency) || dependency === name || dependency === 'all') {
        const code = dependency === name ? 'SERVICE_DEPENDENCY_SELF' : 'SERVICE_DEPENDENCY_UNKNOWN';
        diagnostics.push(diagnostic(code, `${name} declares invalid service dependency ${dependency}`, [dependencyEvidence]));
      } else {
        addEdge(`service:${name}`, 'depends-on', `service:${dependency}`, dependencyEvidence);
      }
    }
    const declarations = config.apis && config.apis.provides !== undefined ? config.apis.provides : [];
    if (!Array.isArray(declarations)) throw inputError('KG_REGISTRY_INVALID', 'services/registry.json');
    for (const [index, declaration] of declarations.entries()) {
      let method = null;
      let endpointPath;
      if (typeof declaration === 'string') {
        const match = /^([A-Za-z]+)\s+(\/.*)$/.exec(declaration);
        endpointPath = match ? match[2] : declaration;
        if (match) method = match[1].toUpperCase();
      } else if (declaration && typeof declaration === 'object' && !Array.isArray(declaration)) {
        endpointPath = declaration.path;
        if (declaration.method !== undefined && declaration.method !== null) method = String(declaration.method).toUpperCase();
      } else {
        throw inputError('KG_REGISTRY_INVALID', 'services/registry.json');
      }
      if (typeof endpointPath !== 'string' || !endpointPath.startsWith('/') || endpointPath.includes('\0') ||
        (method !== null && !METHODS.has(method))) throw inputError('KG_REGISTRY_INVALID', 'services/registry.json');
      const endpointEvidence = providesEvidence(registrySource, name, index);
      if (!endpointEvidence) throw inputError('KG_REGISTRY_INVALID', 'services/registry.json');
      const id = `endpoint:${name}:${method || 'UNKNOWN'}:${endpointPath}`;
      addNode(id, 'Endpoint', `${method || 'UNKNOWN'} ${endpointPath}`, {
        service: name, method, path: endpointPath, raw: declaration,
      }, endpointEvidence);
      addEdge(`service:${name}`, 'provides', id, endpointEvidence);
      if (method === null) diagnostics.push(diagnostic('ENDPOINT_METHOD_UNKNOWN', `${name} declares ${endpointPath} without an HTTP method`, [endpointEvidence]));
    }
  }

  const schemaEvidence = new Map();
  const addSchemaEvidence = (name, item) => {
    const entries = schemaEvidence.get(name) || [];
    entries.push(item);
    schemaEvidence.set(name, entries);
  };
  for (const file of fileMap.values()) {
    if (!/^infrastructure\/postgres\/.+\.sql$/s.test(file.path)) continue;
    for (const declared of sqlSchemaDeclarations(file.text)) addSchemaEvidence(declared.name, at(file.path, declared.line));
  }
  for (const [name, config] of Object.entries(registry.services)) {
    if (config.database_schemas !== undefined && (!Array.isArray(config.database_schemas) ||
      config.database_schemas.some(schema => typeof schema !== 'string'))) throw inputError('KG_REGISTRY_INVALID', 'services/registry.json');
    for (const schema of config.database_schemas || []) {
      if (schema === 'all') continue;
      const item = registryEvidence(`"${schema}"`, serviceEvidenceFor(name).line, name);
      addSchemaEvidence(schema, item);
      addEdge(`service:${name}`, 'owns', `schema:${schema}`, item);
    }
  }
  const federationSource = adrRecords.find(record => record.number === '093' && /federation/i.test(record.title.title) && /reserved/i.test(record.title.title));
  if (federationSource) addSchemaEvidence('federation', at(federationSource.filePath, federationSource.title.line));
  for (const [name, items] of schemaEvidence) {
    addNode(`schema:${name}`, 'Schema', name, { reserved: name === 'federation' && Boolean(federationSource) }, items);
  }

  const bugFile = fileMap.get('docs/BUGS.md');
  let bugCount = 0;
  if (bugFile) {
    const lines = sourceLines(bugFile.text);
    const headings = lines.map((line, index) => ({ line, index })).filter(item => /^##\s+BUG-\d+\b/.test(item.line));
    headings.forEach((heading, headingIndex) => {
      const match = /^##\s+(BUG-\d+)\b(.*)$/.exec(heading.line);
      const end = headingIndex + 1 < headings.length ? headings[headingIndex + 1].index : lines.length;
      const body = lines.slice(heading.index + 1, end);
      const headingLabels = Array.from(heading.line.matchAll(/\*\*([^*]+)\*\*/g)).map(item => item[1]);
      const severityLabel = headingLabels.find(label => /^(?:critical|high|medium|low)\b/i.test(label.trim())) ||
        headingLabels.map(label => /proposed\s+severity\s*:\s*(critical|high|medium|low)/i.exec(label)).find(Boolean)?.[1] || null;
      const areaLine = body.find(line => /^\s*\*\*Area:?\*\*\s*/i.test(line));
      const headingArea = headingLabels.find(label => BUG_AREAS.has(label.trim().toLowerCase()));
      const rawArea = areaLine ? areaLine.replace(/^\s*\*\*Area:?\*\*\s*/i, '').trim() : headingArea || null;
      const normalizedSeverity = severityLabel ? severityLabel.trim().toLowerCase() : 'unknown';
      const normalizedArea = rawArea ? rawArea.trim().toLowerCase() : 'unknown';
      const severity = BUG_SEVERITIES.has(normalizedSeverity) ? normalizedSeverity : 'unknown';
      const area = BUG_AREAS.has(normalizedArea) ? normalizedArea : 'unknown';
      addNode(`bug:${match[1]}`, 'Bug', match[1], {
        statusRaw: match[2].trim(), severity, area, rawSeverity: severityLabel,
        rawArea, severityProposed: /proposed/i.test(heading.line),
      }, at(bugFile.path, heading.index + 1));
      bugCount += 1;
      const candidates = [{ text: heading.line, line: heading.index + 1 },
        ...body.map((text, index) => ({ text, line: heading.index + index + 2 }))];
      for (const candidate of candidates) {
        // BUGS.md declares a landed fix as `**Fixed:`, `**Fixed (Sprint …`, `**Fix (…` or `Fixed by`; proposal labels such
        // as `Fix options`, `Fix direction` or an imperative `Fix by …` are discussion, not evidence.
        if (!/^\s*(?:[-*]\s+)?(?:\*\*)?(?:fix(?:ed)?(?=\s*(?::|\(|\*\*))|fixed\s+by\b)/i.test(candidate.text)) continue;
        for (const pr of candidate.text.matchAll(/(?:\/pull\/|\bPR\s*#)(\d+)\b/gi)) {
          const item = at(bugFile.path, candidate.line);
          addNode(`pr:${pr[1]}`, 'PR', `PR #${pr[1]}`, { number: Number(pr[1]) }, item);
          addEdge(`bug:${match[1]}`, 'fixed-by', `pr:${pr[1]}`, item);
        }
      }
    });
  }

  const gotchaEntries = gotchas && Array.isArray(gotchas.entries) ? gotchas.entries : [];
  const gotchaSlugs = new Set(gotchaEntries.map(entry => entry.slug));
  for (const entry of gotchaEntries) {
    if (!entry || typeof entry.slug !== 'string' || !entry.data || typeof entry.data !== 'object') {
      throw inputError('KG_GOTCHA_INVALID', 'docs/gotchas');
    }
    const item = at(entry.jsonPath);
    addNode(`gotcha:${entry.slug}`, 'Gotcha', entry.data.title || entry.slug, {
      owner: entry.data.owner || null,
      created: entry.data.created || null,
      expires: entry.data.expires || null,
    }, item);
    const scopes = entry.data.scope === undefined ? [] : entry.data.scope;
    if (!Array.isArray(scopes) || scopes.some(scope => typeof scope !== 'string')) throw inputError('KG_GOTCHA_INVALID', entry.jsonPath);
    const gotchaFile = fileMap.get(entry.jsonPath);
    for (const scope of scopes) {
      const scopeEvidence = jsonArrayValueEvidence(gotchaFile, 'scope', scope);
      if (!scopeEvidence) throw inputError('KG_GOTCHA_INVALID', entry.jsonPath);
      addNode(`path:${scope}`, 'Path', scope, { path: scope }, scopeEvidence);
      addEdge(`gotcha:${entry.slug}`, 'scoped-to', `path:${scope}`, scopeEvidence);
    }
    for (const slug of entry.data.see_also || []) {
      const referenceEvidence = jsonArrayValueEvidence(gotchaFile, 'see_also', slug);
      if (!referenceEvidence) throw inputError('KG_GOTCHA_INVALID', entry.jsonPath);
      if (gotchaSlugs.has(slug)) addEdge(`gotcha:${entry.slug}`, 'see-also', `gotcha:${slug}`, referenceEvidence);
      else diagnostics.push(diagnostic('GOTCHA_REFERENCE_MISSING', `${entry.slug} refers to absent gotcha ${slug}`, [referenceEvidence]));
    }
  }

  const pageSources = [];
  let publicPagesComplete = sourceDifferences.diskOnly.length === 0 && sourceDifferences.indexOnly.length === 0;
  const addPublicPage = (source, route, outputPath, targetId, expectedSlug, extra = {}) => {
    pageSources.push(source.path);
    const item = at(source.path);
    addNode(`page:${route}`, 'PublicPage', route, { route, source: source.path, ...extra }, item);
    addEdge(`page:${route}`, 'describes', targetId, item);
    const generated = fileMap.get(outputPath);
    if (!generated) {
      publicPagesComplete = false;
      diagnostics.push(diagnostic('PUBLIC_OUTPUT_MISSING', `Generated public output is missing for ${route}`, [at(outputPath)]));
      return;
    }
    let value;
    try {
      value = JSON.parse(generated.text);
    } catch {
      throw inputError('KG_PUBLIC_OUTPUT_INVALID', outputPath);
    }
    const expectedContent = rewriteDocLinks(source.text, source.path, docRoutes).replace(/\r\n?/g, '\n');
    if (!value || value.slug !== expectedSlug || typeof value.content !== 'string' ||
      value.content.replace(/\r\n?/g, '\n') !== expectedContent) {
      publicPagesComplete = false;
      diagnostics.push(diagnostic('PUBLIC_OUTPUT_STALE', `Generated public output does not match ${route}`, [at(outputPath)]));
    }
  };

  for (const record of uniqueAdrRecords) {
    const slug = record.name.replace(/\.md$/i, '');
    if (!docRoutes.adrs.has(slug)) continue;
    const routeSlug = slug.toLowerCase();
    // The generator publishes the ADR without its navigation lines (B5), so freshness compares against the same text.
    const source = fileMap.get(record.filePath);
    addPublicPage({ ...source, text: stripAdrNavLines(source.text) }, `/docs/concepts/${routeSlug}`,
      `apps/landing/src/data/docs/concepts/${routeSlug}.json`, `adr:${record.number}`, routeSlug);
  }
  // Sprint 151 B3: `docs/concepts/<slug>.describes.json` sidecars. A malformed tracked sidecar is an input error, like
  // malformed gotcha JSON. `checked` and `review_by` are page attributes; overdue is computed outside the graph.
  const sidecars = Array.from(fileMap.values()).filter(file => isSidecarPath(file.path))
    .sort((a, b) => compareText(a.path, b.path))
    .map(file => {
      const { sidecar, problems } = parseDescribes(file.text);
      throwFirstProblem(file.path, problems);
      return { file, sidecar, pagePath: pagePathFor(file.path) };
    });
  const sidecarByPage = new Map(sidecars.map(entry => [entry.pagePath, entry]));
  const conceptFiles = Array.from(fileMap.values()).filter(file => /^docs\/(concepts|guides)\/[^/]+\.md$/.test(file.path));
  for (const file of conceptFiles) {
    const match = /^docs\/(concepts|guides)\/([^/]+)\.md$/.exec(file.path);
    const isGuide = match[1] === 'guides';
    const sourceSlug = match[2];
    const routeSlug = isGuide ? docRoutes.guides[sourceSlug] : sourceSlug;
    if ((isGuide && !routeSlug) || (!isGuide && !docRoutes.concepts.has(sourceSlug))) continue;
    const conceptId = `concept:${sourceSlug}`;
    addNode(conceptId, 'Concept', sourceSlug, { source: file.path, kind: match[1] === 'guides' ? 'guide' : 'concept' }, at(file.path));
    const family = isGuide ? 'guides' : 'concepts';
    const declared = isGuide ? null : sidecarByPage.get(file.path);
    addPublicPage(file, `/docs/${family}/${routeSlug}`, `apps/landing/src/data/docs/${family}/${routeSlug}.json`, conceptId, routeSlug,
      declared ? { checked: declared.sidecar.checked, review_by: declared.sidecar.review_by } : {});
  }

  let demoStoryCount = 0;
  let demoStoriesComplete = true;
  const manifest = fileMap.get('services/simulation-service/src/fixtures/curatedDemo/manifest.ts');
  if (manifest) {
    const source = ts.createSourceFile(manifest.path, manifest.text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    if (source.parseDiagnostics && source.parseDiagnostics.length > 0) {
      const first = source.parseDiagnostics[0];
      const line = source.getLineAndCharacterOfPosition(first.start || 0).line + 1;
      throw inputError('KG_DEMO_MANIFEST_INVALID', manifest.path, line);
    }
    let expectations = null;
    let expectationDeclaration = null;
    let referenced = false;
    const unwrap = expression => ts.isAsExpression(expression) || ts.isSatisfiesExpression(expression) || ts.isParenthesizedExpression(expression)
      ? expression.expression : expression;
    const propertyName = name => ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : null;
    for (const statement of source.statements) {
      if (!ts.isVariableStatement(statement)) continue;
      for (const declaration of statement.declarationList.declarations) {
        if (!ts.isIdentifier(declaration.name) || !declaration.initializer) continue;
        const initial = unwrap(declaration.initializer);
        if (declaration.name.text === 'CURATED_EXPECTATIONS') {
          expectationDeclaration = declaration;
          if (ts.isArrayLiteralExpression(initial)) expectations = initial;
        }
        if (declaration.name.text === 'CURATED_DEMO_MANIFEST' && ts.isObjectLiteralExpression(initial)) {
          for (const property of initial.properties) {
            if (ts.isPropertyAssignment(property) && propertyName(property.name) === 'expectedBehaviors' &&
              ts.isIdentifier(unwrap(property.initializer)) && unwrap(property.initializer).text === 'CURATED_EXPECTATIONS') referenced = true;
          }
        }
      }
    }
    if (referenced && expectations) {
      for (const element of expectations.elements) {
        if (!ts.isObjectLiteralExpression(element)) {
          demoStoriesComplete = false;
          diagnostics.push(diagnostic('DEMO_STORY_UNRESOLVED', 'A curated demo expectation is not a static object', [at(manifest.path, source.getLineAndCharacterOfPosition(element.getStart(source)).line + 1)]));
          continue;
        }
        const values = {};
        for (const property of element.properties) {
          if (!ts.isPropertyAssignment(property)) continue;
          const name = propertyName(property.name);
          if (!['key', 'kind', 'description'].includes(name)) continue;
          const value = unwrap(property.initializer);
          if (ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value)) values[name] = value.text;
        }
        const item = at(manifest.path, source.getLineAndCharacterOfPosition(element.getStart(source)).line + 1);
        if (typeof values.key !== 'string' || typeof values.kind !== 'string' || typeof values.description !== 'string') {
          demoStoriesComplete = false;
          diagnostics.push(diagnostic('DEMO_STORY_UNRESOLVED', 'A curated demo expectation lacks a static key, kind, or description', [item]));
          continue;
        }
        addNode(`demo-story:${values.key}`, 'DemoStory', values.key, { kind: values.kind, description: values.description }, item);
        demoStoryCount += 1;
      }
    } else {
      demoStoriesComplete = false;
      const position = expectationDeclaration ? expectationDeclaration.getStart(source) : 0;
      diagnostics.push(diagnostic('DEMO_STORY_UNRESOLVED',
        'Curated demo expectations are not a referenced static array',
        [at(manifest.path, source.getLineAndCharacterOfPosition(position).line + 1)]));
    }
  }

  const schemaFiles = Array.from(fileMap.keys()).filter(file => /^infrastructure\/postgres\/.+\.sql$/s.test(file));
  if (!bugFile) diagnostics.push(diagnostic('BUG_SOURCE_MISSING', 'Bug source family is absent from the indexed inputs', [at('docs/BUGS.md')]));
  if (!schemaFiles.length) diagnostics.push(diagnostic('SCHEMA_SOURCE_MISSING', 'SQL source family is absent from the indexed inputs', [at('infrastructure/postgres')]));
  if (!manifest) diagnostics.push(diagnostic('DEMO_SOURCE_MISSING', 'Curated demo manifest is absent from the indexed inputs', [at('services/simulation-service/src/fixtures/curatedDemo/manifest.ts')]));

  // Link-file paths: a Path node (as gotcha scopes create) and `ADR realized-in Path`, evidenced at the entry's line.
  // An entry that matches no tracked file keeps its edge and warns, so the record stays visible while it is wrong.
  const trackedPaths = Array.isArray(tracked) ? tracked : Array.from(fileMap.keys());
  let realizesComplete = true;
  const realizes = [];
  for (const { file, link, record } of links) {
    if (adrsByNumber.get(record.number).length !== 1) continue;
    const adrId = `adr:${record.number}`;
    for (const entry of link.paths) {
      const evidence = at(file.path, entry.line);
      addNode(`path:${entry.value}`, 'Path', entry.value, { path: entry.value }, evidence);
      addEdge(adrId, 'realized-in', `path:${entry.value}`, evidence);
      if (!trackedPaths.some(candidate => scopeMatches(entry.value, candidate))) {
        realizesComplete = false;
        diagnostics.push(diagnostic('ADR_REALIZES_PATH_UNKNOWN', `ADR-${record.number} declares ${entry.value}, which matches no tracked file`, [evidence]));
      }
    }
    realizes.push({
      adr: adrId,
      label: `ADR-${record.number}`,
      source: file.path,
      symbols: link.symbols.map(symbol => ({ path: symbol.path, name: symbol.name, line: symbol.line })),
    });
  }

  const nodeMap = new Map();
  for (const node of nodes) {
    const key = node.id;
    const existing = nodeMap.get(key);
    if (existing && (existing.type !== node.type || JSON.stringify(existing.attributes) !== JSON.stringify(node.attributes))) {
      diagnostics.push(diagnostic('GRAPH_ID_CONFLICT', `Incompatible observations share graph identity ${key}`, [...existing.evidence, ...node.evidence]));
      continue;
    }
    if (existing) existing.evidence = uniqueEvidence([...existing.evidence, ...node.evidence]);
    else nodeMap.set(key, node);
  }
  // Sidecar targets are checked against the merged nodes: only an ADR or Concept that exists gets an edge.
  let describesComplete = true;
  for (const { file, sidecar, pagePath } of sidecars) {
    const pageId = `page:/docs/concepts/${/^docs\/concepts\/([^/]+)\.md$/.exec(pagePath)[1]}`;
    const pageNode = nodeMap.get(pageId);
    if (!pageNode || pageNode.attributes.source !== pagePath) {
      describesComplete = false;
      diagnostics.push(diagnostic('DESCRIBES_PAGE_MISSING',
        `${file.path} declares targets for ${pagePath}, which is not a published concept page`, [at(file.path)]));
      continue;
    }
    for (const target of sidecar.describes) {
      const evidence = jsonArrayValueEvidence(file, 'describes', target) || at(file.path);
      const node = nodeMap.get(target);
      if (!node || !['ADR', 'Concept'].includes(node.type)) {
        describesComplete = false;
        diagnostics.push(diagnostic('DESCRIBES_TARGET_UNKNOWN', `${pageNode.label} declares ${target}, which names no graph node`, [evidence]));
        continue;
      }
      addEdge(pageId, 'describes', target, evidence);
    }
  }

  // `governs` targets are checked against the merged nodes, like sidecar targets: only a Service or Concept that exists
  // gets an edge.
  for (const { file, link, record } of links) {
    if (!nodeMap.has(`adr:${record.number}`)) continue;
    for (const entry of link.governs) {
      const evidence = at(file.path, entry.line);
      const node = nodeMap.get(entry.value);
      if (!node || !['Service', 'Concept'].includes(node.type)) {
        realizesComplete = false;
        diagnostics.push(diagnostic('REALIZES_TARGET_UNKNOWN', `ADR-${record.number} governs ${entry.value}, which names no graph node`, [evidence]));
        continue;
      }
      addEdge(`adr:${record.number}`, 'governs', entry.value, evidence);
    }
  }

  // Demo links are checked against the merged nodes: a key must name a curated story, and a target an ADR or Concept.
  // A Superseded or Deprecated ADR keeps its edge and warns, so the stale link stays visible until someone fixes it.
  let demonstratesComplete = true;
  for (const story of demoLinks ? demoLinks.stories : []) {
    const storyId = `demo-story:${story.key}`;
    if (!nodeMap.has(storyId) || nodeMap.get(storyId).type !== 'DemoStory') {
      demonstratesComplete = false;
      diagnostics.push(diagnostic('DEMONSTRATES_STORY_UNKNOWN',
        `The demo link file names ${story.key}, which is not a curated demo story`, [at(demoFile.path, story.line)]));
      continue;
    }
    for (const target of story.targets) {
      const evidence = at(demoFile.path, target.line);
      const node = nodeMap.get(target.value);
      if (!node || !['ADR', 'Concept'].includes(node.type)) {
        demonstratesComplete = false;
        diagnostics.push(diagnostic('DEMONSTRATES_TARGET_UNKNOWN', `${story.key} demonstrates ${target.value}, which names no graph node`, [evidence]));
        continue;
      }
      if (node.type === 'ADR' && ['superseded', 'deprecated'].includes(node.attributes.status)) {
        demonstratesComplete = false;
        const status = node.attributes.status === 'superseded' ? 'Superseded' : 'Deprecated';
        diagnostics.push(diagnostic('DEMONSTRATES_TARGET_SUPERSEDED', `${story.key} demonstrates ADR-${node.attributes.number}, which is ${status}`, [evidence]));
      }
      addEdge(storyId, 'demonstrates', target.value, evidence);
    }
  }

  const edgeMap = new Map();
  const nodeIds = new Set(Array.from(nodeMap.keys()));
  for (const edge of edges) {
    if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to)) continue;
    const key = `${edge.from}\0${edge.type}\0${edge.to}`;
    const existing = edgeMap.get(key);
    if (existing) existing.evidence = uniqueEvidence([...existing.evidence, ...edge.evidence]);
    else edgeMap.set(key, edge);
  }
  const sortedNodes = Array.from(nodeMap.values()).sort((a, b) => compareText(a.id, b.id));
  const sortedEdges = Array.from(edgeMap.values()).sort((a, b) => compareText(a.from, b.from) || compareText(a.type, b.type) || compareText(a.to, b.to));
  const sortedDiagnostics = Array.from(new Map(diagnostics.map(item => [`${item.code}\0${item.message}\0${item.evidence.map(evidenceKey).join('\0')}`, item])).values())
    .sort((a, b) => compareText(a.code, b.code) || compareEvidence(a.evidence[0] || at(''), b.evidence[0] || at('')) || compareText(a.message, b.message));

  return {
    nodes: sortedNodes,
    edges: sortedEdges,
    diagnostics: sortedDiagnostics,
    sourceDifferences,
    realizes,
    coverage: [
      coverage('services', registryFile ? [registryFile.path] : [], Object.keys(registry.services).length),
      coverage('endpoints', registryFile ? [registryFile.path] : [], sortedNodes.filter(node => node.type === 'Endpoint').length),
      coverage('adrs', adrRecords.map(record => record.filePath), sortedNodes.filter(node => node.type === 'ADR').length,
        sourceDifferences.diskOnly.length === 0 && sourceDifferences.indexOnly.length === 0 && !Array.from(adrsByNumber.values()).some(group => group.length > 1)),
      coverage('bugs', bugFile ? [bugFile.path] : [], bugCount, Boolean(bugFile)),
      coverage('gotchas', gotchaEntries.map(entry => entry.jsonPath), gotchaEntries.length, !gotchas || !gotchas.errors || gotchas.errors.length === 0),
      coverage('schemas', schemaFiles, schemaEvidence.size, schemaFiles.length > 0),
      coverage('publicPages', pageSources, sortedNodes.filter(node => node.type === 'PublicPage').length, publicPagesComplete),
      coverage('describes', sidecars.map(entry => entry.file.path), sidecars.length, describesComplete),
      coverage('realizes', links.map(entry => entry.file.path), links.length, realizesComplete),
      coverage('demoStories', manifest ? [manifest.path] : [], demoStoryCount, demoStoriesComplete && Boolean(manifest)),
      coverage('demonstrates', demoFile ? [demoFile.path] : [], demoLinks ? demoLinks.stories.length : 0, demonstratesComplete),
    ],
  };
}

module.exports = { normalizeAdrStatus, parseAdrIndex, scanDocuments };
