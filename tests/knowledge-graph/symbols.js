'use strict';

// Sprint 152 B1/B2 (ADR-110, proposal P1): the symbol scanner behind ADR_SYMBOL_MISSING and ADR_SYMBOL_UNREFERENCED.
// A symbol named in an ADR link file is *declared* when its file has a top-level declaration of that name, and
// *referenced* when another product file imports it from its declaring module, directly or through an
// `export … from` chain. Specifiers resolve deterministically from tracked inputs only: relative paths, each app's own
// tsconfig `paths`, and `@karmyq/shared` through its manifest. Nothing here reads the file system or runs code.

const path = require('path');
const ts = require('typescript');
const { isProductSource } = require('./io');

const EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx'];
const SHARED = '@karmyq/shared';
const SHARED_ROOT = 'packages/shared';

const compareText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

class UnparsedSource extends Error {}

function scriptKind(filePath) {
  if (filePath.endsWith('.tsx')) return ts.ScriptKind.TSX;
  if (filePath.endsWith('.jsx')) return ts.ScriptKind.JSX;
  if (filePath.endsWith('.js')) return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

const hasModifier = (node, kind) => Boolean(ts.canHaveModifiers(node) && (ts.getModifiers(node) || []).some(m => m.kind === kind));
const isExported = node => hasModifier(node, ts.SyntaxKind.ExportKeyword);
const isDefault = node => hasModifier(node, ts.SyntaxKind.DefaultKeyword);
const nameText = name => (name && (ts.isIdentifier(name) || ts.isStringLiteral(name)) ? name.text : null);

/** What one file declares, exports and imports, from its syntax alone. */
function analyze(file) {
  const source = ts.createSourceFile(file.path, file.text, ts.ScriptTarget.Latest, true, scriptKind(file.path));
  // The parser recovers from syntax errors and returns a tree anyway, so a file with any parse diagnostic is rejected:
  // the scan never counts imports or declarations read from text TypeScript could not parse (Codex PR B round 2).
  if (source.parseDiagnostics && source.parseDiagnostics.length) throw new UnparsedSource();
  const lineOf = node => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
  const declarations = new Map(); // local name -> 'type' | 'runtime'
  const localExports = new Map(); // exported name -> { local, typeOnly }
  const reExports = new Map(); // exported name -> { specifier, name, typeOnly }
  const stars = []; // { specifier, typeOnly }
  const imports = []; // { specifier, name, typeOnly }
  const namespaces = new Map(); // local -> { specifier, typeOnly }
  const nsUses = new Map(); // local -> Set(name)
  const dynamic = []; // static specifiers of import() / require()
  const computed = []; // { prefix, line }

  const declare = (name, kind, node) => {
    if (!name) return;
    declarations.set(name, kind);
    if (isExported(node)) localExports.set(isDefault(node) ? 'default' : name, { local: name, typeOnly: false });
  };
  for (const statement of source.statements) {
    if (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) {
      if (statement.name) declare(statement.name.text, 'runtime', statement);
      else if (isExported(statement) && isDefault(statement)) localExports.set('default', { local: '*default', typeOnly: false });
    } else if (ts.isEnumDeclaration(statement)) {
      declare(statement.name.text, 'runtime', statement);
    } else if (ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) {
      declare(statement.name.text, 'type', statement);
    } else if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (ts.isIdentifier(declaration.name)) declare(declaration.name.text, 'runtime', statement);
      }
    } else if (ts.isExportAssignment(statement) && !statement.isExportEquals) {
      const local = ts.isIdentifier(statement.expression) ? statement.expression.text : '*default';
      localExports.set('default', { local, typeOnly: false });
    } else if (ts.isExportDeclaration(statement)) {
      const specifier = statement.moduleSpecifier && ts.isStringLiteral(statement.moduleSpecifier) ? statement.moduleSpecifier.text : null;
      const clause = statement.exportClause;
      if (specifier === null && statement.moduleSpecifier) continue;
      if (specifier !== null && !clause) {
        stars.push({ specifier, typeOnly: statement.isTypeOnly });
      } else if (clause && ts.isNamedExports(clause)) {
        for (const element of clause.elements) {
          const exported = nameText(element.name);
          const original = nameText(element.propertyName) || exported;
          const typeOnly = statement.isTypeOnly || element.isTypeOnly;
          if (specifier === null) localExports.set(exported, { local: original, typeOnly });
          else reExports.set(exported, { specifier, name: original, typeOnly });
        }
      }
    } else if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
      const specifier = statement.moduleSpecifier.text;
      const clause = statement.importClause;
      if (!clause) continue;
      if (clause.name) imports.push({ specifier, name: 'default', typeOnly: clause.isTypeOnly });
      const bindings = clause.namedBindings;
      if (bindings && ts.isNamespaceImport(bindings)) {
        namespaces.set(bindings.name.text, { specifier, typeOnly: clause.isTypeOnly });
      } else if (bindings) {
        for (const element of bindings.elements) {
          imports.push({ specifier, name: nameText(element.propertyName) || element.name.text, typeOnly: clause.isTypeOnly || element.isTypeOnly });
        }
      }
    }
  }

  const visit = node => {
    if (ts.isCallExpression(node) && node.arguments.length > 0 &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
      const argument = node.arguments[0];
      if (ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument)) dynamic.push(argument.text);
      else if (ts.isTemplateExpression(argument)) computed.push({ prefix: argument.head.text, line: lineOf(node) });
      else if (ts.isBinaryExpression(argument) && argument.operatorToken.kind === ts.SyntaxKind.PlusToken &&
        (ts.isStringLiteral(argument.left) || ts.isNoSubstitutionTemplateLiteral(argument.left))) {
        computed.push({ prefix: argument.left.text, line: lineOf(node) });
      } else computed.push({ prefix: '', line: lineOf(node) });
    }
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && namespaces.has(node.expression.text)) {
      const uses = nsUses.get(node.expression.text) || new Set();
      uses.add(node.name.text);
      nsUses.set(node.expression.text, uses);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { declarations, localExports, reExports, stars, imports, namespaces, nsUses, dynamic, computed };
}

/**
 * Each app's tsconfig `paths` and the shared manifest's `typesVersions`, from tracked files only (Codex R2-3). A config
 * file that does not parse, or is not an object, is skipped and passed to `unparsed` (its aliases then resolve to
 * nothing, which can only add warnings).
 */
function readConfig(configFiles, unparsed = () => {}) {
  const apps = new Map();
  let sharedMap = new Map();
  let sharedMain = null;
  for (const file of configFiles) {
    const app = /^(apps\/[^/]+)\/tsconfig\.json$/s.exec(file.path);
    if (app) {
      const { config, error } = ts.parseConfigFileTextToJson(file.path, file.text);
      if (error || !config || typeof config !== 'object' || Array.isArray(config)) {
        unparsed(file.path);
        continue;
      }
      const options = config.compilerOptions;
      if (!options || !options.paths || typeof options.paths !== 'object') continue;
      const base = path.posix.normalize(path.posix.join(app[1], typeof options.baseUrl === 'string' ? options.baseUrl : '.'));
      const patterns = Object.entries(options.paths)
        .filter(([, targets]) => Array.isArray(targets))
        .map(([pattern, targets]) => {
          const star = pattern.indexOf('*');
          return {
            prefix: star < 0 ? pattern : pattern.slice(0, star),
            suffix: star < 0 ? '' : pattern.slice(star + 1),
            wildcard: star >= 0,
            targets: targets.filter(t => typeof t === 'string'),
          };
        })
        // The longest prefix wins, as in TypeScript; ties keep declaration order.
        .sort((a, b) => b.prefix.length - a.prefix.length);
      apps.set(app[1], { base, patterns });
    } else if (file.path === `${SHARED_ROOT}/package.json`) {
      let manifest;
      try {
        manifest = JSON.parse(file.text);
      } catch {
        manifest = null;
      }
      if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
        unparsed(file.path);
        continue;
      }
      const versions = manifest && manifest.typesVersions && manifest.typesVersions['*'];
      if (versions && typeof versions === 'object') {
        sharedMap = new Map(Object.entries(versions)
          .filter(([, targets]) => Array.isArray(targets) && typeof targets[0] === 'string')
          .map(([key, targets]) => [key, path.posix.normalize(path.posix.join(SHARED_ROOT, targets[0]))]));
      }
      // ADR-089: `main` points at the build; the source beside it is the same path without `dist/` or its extension.
      if (typeof manifest.main === 'string') {
        sharedMain = path.posix.normalize(path.posix.join(SHARED_ROOT, manifest.main.replace(/^\.?\/?dist\//, '')))
          .replace(/\.[jt]sx?$/, '');
      }
    }
  }
  return { apps, sharedMap, sharedMain };
}

function createResolver({ productSet, trackedSet, config }) {
  const probe = base => {
    const candidates = [base];
    if (/\.jsx?$/.test(base)) candidates.push(base.replace(/\.js(x?)$/, '.ts$1'));
    for (const ext of EXTENSIONS) candidates.push(`${base}${ext}`);
    for (const ext of EXTENSIONS) candidates.push(`${base}/index${ext}`);
    const product = candidates.find(candidate => productSet.has(candidate));
    if (product) return { kind: 'file', path: product };
    if (candidates.some(candidate => trackedSet.has(candidate))) return { kind: 'other' };
    return null;
  };
  const appOf = from => {
    const match = /^(apps\/[^/]+)\//s.exec(from);
    return match ? config.apps.get(match[1]) : null;
  };
  /**
   * A target with its first `*` replaced by the matched text, as TypeScript does. Built by slicing, not
   * String.prototype.replace, so a `$&` or `$1` in an import path is copied as written (CodeQL alert 687).
   */
  const substituteStar = (target, middle) => {
    const star = target.indexOf('*');
    return star < 0 ? target : `${target.slice(0, star)}${middle}${target.slice(star + 1)}`;
  };
  /** The candidate bases an app alias maps a specifier to, or null when no pattern matches. */
  const aliasBases = (specifier, from) => {
    const app = appOf(from);
    if (!app) return null;
    for (const pattern of app.patterns) {
      if (pattern.wildcard) {
        if (!specifier.startsWith(pattern.prefix) || !specifier.endsWith(pattern.suffix) ||
          specifier.length < pattern.prefix.length + pattern.suffix.length) continue;
        const middle = specifier.slice(pattern.prefix.length, specifier.length - pattern.suffix.length);
        return pattern.targets.map(target => path.posix.normalize(path.posix.join(app.base, substituteStar(target, middle))));
      }
      if (specifier === pattern.prefix) return pattern.targets.map(target => path.posix.normalize(path.posix.join(app.base, target)));
    }
    return null;
  };
  const relativeBase = (specifier, from) => path.posix.normalize(path.posix.join(path.posix.dirname(from), specifier));

  /** `{ kind: 'file', path }`, `{ kind: 'other' }` (a tracked non-product file), `{ kind: 'unresolved' }` or `{ kind: 'external' }`. */
  function resolve(specifier, from) {
    if (specifier.startsWith('./') || specifier.startsWith('../') || specifier === '.' || specifier === '..') {
      return probe(relativeBase(specifier, from)) || { kind: 'unresolved' };
    }
    if (specifier === SHARED) return (config.sharedMain && probe(config.sharedMain)) || { kind: 'unresolved' };
    if (specifier.startsWith(`${SHARED}/`)) {
      const mapped = config.sharedMap.get(specifier.slice(SHARED.length + 1));
      return (mapped && probe(mapped)) || { kind: 'unresolved' };
    }
    const bases = aliasBases(specifier, from);
    if (bases) {
      for (const base of bases) {
        const found = probe(base);
        if (found) return found;
      }
      return { kind: 'unresolved' };
    }
    if (specifier.startsWith('/')) return { kind: 'unresolved' };
    return { kind: 'external' };
  }

  const directoryExists = dir => {
    const prefix = dir.endsWith('/') ? dir : `${dir}/`;
    for (const file of productSet) if (file.startsWith(prefix)) return true;
    return false;
  };
  const directoryPart = value => value.slice(0, value.lastIndexOf('/') + 1);

  /**
   * The bound of a computed `import()` or `require` (Codex R2-4, R3-2, R4-5): a repository directory, or the files that
   * the `typesVersions` keys starting with a `@karmyq/shared/` prefix map to. Null when the prefix bounds nothing.
   */
  function bound(prefix, from) {
    if (prefix === '') return null;
    if (prefix.startsWith(`${SHARED}/`)) {
      const sub = prefix.slice(SHARED.length + 1);
      const files = [...config.sharedMap.entries()].filter(([key]) => key.startsWith(sub)).map(([, file]) => probe(file))
        .filter(found => found && found.kind === 'file').map(found => found.path);
      return files.length ? { files: new Set(files) } : null;
    }
    let dir = null;
    if (prefix.startsWith('./') || prefix.startsWith('../')) {
      dir = relativeBase(directoryPart(prefix) || './', from);
    } else {
      const bases = aliasBases(directoryPart(prefix), from);
      if (bases && bases.length) dir = bases[0];
    }
    if (dir === null || !directoryExists(dir)) return null;
    return { dir: dir.endsWith('/') ? dir : `${dir}/` };
  }

  return { bound, resolve };
}

/**
 * Checks each `{ adr, path, name, evidence }` symbol against the product files. Returns `{ diagnostics, notes, stats }`:
 * warnings in graph diagnostic shape, coverage notes `{ path, kind }` naming the importing file, and the scan cost.
 */
function scanSymbols({ symbols = [], productFiles = [], configFiles = [], tracked = [], unreadable = [], now = () => Date.now() }) {
  const started = now();
  if (!symbols.length) return { diagnostics: [], notes: [], stats: { files: 0, ms: 0 } };
  const files = [...productFiles].filter(file => isProductSource(file.path)).sort((a, b) => compareText(a.path, b.path));
  const productSet = new Set(files.map(file => file.path));
  const notes = new Map();
  const note = (filePath, kind) => notes.set(`${filePath}\0${kind}`, { path: filePath, kind });
  const config = readConfig(configFiles, filePath => note(filePath, 'unparsed-source'));
  const resolver = createResolver({ productSet, trackedSet: new Set(tracked), config });
  // Inputs the build could not read, and files with any parse error, declare and import nothing: each leaves a note.
  for (const filePath of unreadable) note(filePath, 'unreadable-source');
  const analyses = new Map();
  for (const file of files) {
    try {
      analyses.set(file.path, analyze(file));
    } catch {
      note(file.path, 'unparsed-source');
    }
  }
  const resolved = new Map();
  const resolveFrom = (specifier, from) => {
    const key = `${from}\0${specifier}`;
    if (!resolved.has(key)) {
      const result = resolver.resolve(specifier, from);
      if (result.kind === 'unresolved') note(from, 'unresolved-specifier');
      if (result.kind === 'external') note(from, 'external-package');
      resolved.set(key, result);
    }
    return resolved.get(key);
  };

  // Every origin `{ file, local, typeOnly }` that `name` exported by `file` comes from.
  const originsOf = (file, name, seen = new Set()) => {
    const key = `${file}\0${name}`;
    const info = analyses.get(file);
    if (!info || seen.has(key)) return [];
    seen.add(key);
    if (info.localExports.has(name)) {
      const entry = info.localExports.get(name);
      if (info.declarations.has(entry.local) || entry.local === '*default') return [{ file, local: entry.local, typeOnly: entry.typeOnly }];
    }
    const results = [];
    const follow = (specifier, original, typeOnly) => {
      const target = resolveFrom(specifier, file);
      if (target.kind !== 'file') return;
      for (const origin of originsOf(target.path, original, seen)) results.push({ ...origin, typeOnly: origin.typeOnly || typeOnly });
    };
    if (info.reExports.has(name)) {
      const entry = info.reExports.get(name);
      follow(entry.specifier, entry.name, entry.typeOnly);
    } else if (name !== 'default') {
      for (const star of info.stars) follow(star.specifier, name, star.typeOnly);
    }
    return results;
  };

  // Every import in product code, as `{ from, target, name, typeOnly }`, plus the bounds of computed specifiers.
  const references = [];
  const bounds = [];
  for (const [from, info] of analyses) {
    for (const item of info.imports) {
      const target = resolveFrom(item.specifier, from);
      if (target.kind === 'file') references.push({ from, target: target.path, name: item.name, typeOnly: item.typeOnly });
    }
    for (const [local, item] of info.namespaces) {
      const target = resolveFrom(item.specifier, from);
      if (target.kind !== 'file') continue;
      for (const name of info.nsUses.get(local) || []) references.push({ from, target: target.path, name, typeOnly: item.typeOnly });
    }
    for (const specifier of info.dynamic) {
      const target = resolveFrom(specifier, from);
      if (target.kind === 'file') references.push({ from, target: target.path, name: '*', typeOnly: false });
    }
    for (const item of info.computed) {
      const limit = resolver.bound(item.prefix, from);
      if (limit) {
        bounds.push(limit);
        note(from, 'computed-specifier-bounded');
      } else note(from, item.prefix === '' ? 'computed-specifier-no-prefix' : 'computed-specifier-no-directory');
    }
  }
  const trackedProduct = filePath => productSet.has(filePath);
  const inBound = filePath => bounds.some(limit => (limit.dir ? filePath.startsWith(limit.dir) : limit.files.has(filePath)));

  const diagnostics = [];
  const warn = (code, message, evidence) => diagnostics.push({ code, severity: 'warning', message, evidence: [evidence] });
  for (const symbol of [...symbols].sort((a, b) => compareText(a.path, b.path) || compareText(a.name, b.name) || compareText(a.adr, b.adr))) {
    const { adr, name, evidence } = symbol;
    const declaring = symbol.path;
    if (!trackedProduct(declaring)) {
      warn('ADR_SYMBOL_MISSING', `${adr} names ${name} in ${declaring}, which is not a tracked product file`, evidence);
      continue;
    }
    const info = analyses.get(declaring);
    let local = null;
    if (info && info.declarations.has(name)) local = name;
    else if (info && info.localExports.has(name) && info.declarations.has(info.localExports.get(name).local)) {
      local = info.localExports.get(name).local;
    }
    if (local === null) {
      const reExport = info && info.reExports.get(name);
      let from = '';
      if (reExport) {
        const target = resolver.resolve(reExport.specifier, declaring);
        from = `; it re-exports it from ${target.kind === 'file' ? target.path : reExport.specifier}`;
      }
      warn('ADR_SYMBOL_MISSING', `${adr} names ${name}, which ${declaring} does not declare${from}`, evidence);
      continue;
    }
    const typeSymbol = info.declarations.get(local) === 'type';
    const exportNames = [...info.localExports.entries()].filter(([, entry]) => entry.local === local).map(([exported]) => exported);
    const matches = origin => origin.file === declaring && origin.local === local && (typeSymbol || !origin.typeOnly);
    const referenced = references.some(reference => {
      if (reference.from === declaring) return false;
      if (reference.name === '*') {
        return exportNames.some(exported => originsOf(reference.target, exported).some(origin => matches(origin)));
      }
      return originsOf(reference.target, reference.name)
        .some(origin => matches({ ...origin, typeOnly: origin.typeOnly || reference.typeOnly }));
    });
    if (referenced || inBound(declaring)) continue;
    warn('ADR_SYMBOL_UNREFERENCED', `${adr} names ${name} in ${declaring}; no static import found in product code`, evidence);
  }

  return {
    diagnostics,
    notes: [...notes.values()].sort((a, b) => compareText(a.path, b.path) || compareText(a.kind, b.kind)),
    stats: { files: analyses.size, ms: Math.max(0, Math.round(now() - started)) },
  };
}

module.exports = { analyze, readConfig, scanSymbols };
