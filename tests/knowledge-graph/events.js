'use strict';

const path = require('path');
const ts = require('typescript');
const { kgError } = require('./errors');

const INTERCEPTOR = 'services/request-service/src/events/publisher.ts';
const CONSUMER_ADAPTER = 'packages/shared/events/consumer.ts';
const PUBLISHER_ADAPTER = 'packages/shared/events/publisher.ts';
const serviceOf = filePath => filePath.split('/')[1];
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

function evidence(source, node) {
  return { path: source.fileName, line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1 };
}

function parseSource(file) {
  const source = ts.createSourceFile(file.path, file.text, ts.ScriptTarget.Latest, true,
    file.path.endsWith('x') ? ts.ScriptKind.TSX : undefined);
  if (source.parseDiagnostics && source.parseDiagnostics.length) {
    const first = source.parseDiagnostics[0];
    const line = source.getLineAndCharacterOfPosition(first.start || 0).line + 1;
    throw kgError('KG_EVENT_SOURCE_INVALID', { path: file.path, line, type: 'typescript.PARSE' });
  }
  return source;
}

// Syntax that leaves a value unchanged: parentheses, `as`, `satisfies`. A call is never seen through here: any callee,
// however it is spelled, can return something else.
function unwrap(expression) {
  let current = expression;
  while (ts.isParenthesizedExpression(current) || ts.isAsExpression(current) || ts.isSatisfiesExpression(current)) {
    current = current.expression;
  }
  return current;
}

// unwrap, plus `Object.freeze(x)` where `Object` is provably the built-in: the file declares no `Object` and cannot
// rewrite built-ins. Used only for the route policy's frozen tables.
function unwrapFrozen(expression) {
  let current = unwrap(expression);
  while (ts.isCallExpression(current) && current.arguments.length === 1 && ts.isPropertyAccessExpression(current.expression) &&
    current.expression.name.text === 'freeze' && ts.isIdentifier(current.expression.expression) &&
    current.expression.expression.text === 'Object' && !declarationsOf('Object', current.getSourceFile()).length &&
    !builtinsTampered(current.getSourceFile())) current = unwrap(current.arguments[0]);
  return current;
}

// unwrap, plus non-null assertions: the value is unchanged.
function stripValue(expression) {
  let current = unwrap(expression);
  while (ts.isNonNullExpression(current)) current = unwrap(current.expression);
  return current;
}

function propertyName(node) {
  return ts.isIdentifier(node) || ts.isStringLiteral(node) ? node.text : null;
}

function parseRoutePolicy(files) {
  const result = { eventRoutes: {}, dedicatedEvents: {}, unconsumedEvents: [] };
  const file = files.find(f => f.path === 'packages/shared/events/routes.ts');
  if (!file) return result;
  const source = parseSource(file);
  const visit = node => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const name = node.name.text;
      const initial = unwrapFrozen(node.initializer);
      if (name === 'EVENT_ROUTES' && ts.isObjectLiteralExpression(initial)) {
        for (const property of initial.properties) {
          if (ts.isPropertyAssignment(property) && ts.isStringLiteral(property.initializer)) {
            const key = propertyName(property.name);
            if (key) result.eventRoutes[key] = property.initializer.text;
          }
        }
      }
      if (name === 'DEDICATED_EVENTS' && ts.isObjectLiteralExpression(initial)) {
        for (const property of initial.properties) {
          if (!ts.isPropertyAssignment(property)) continue;
          const key = propertyName(property.name);
          const value = unwrap(property.initializer);
          if (!key || !ts.isObjectLiteralExpression(value)) continue;
          const entry = { queue: '', consumers: [] };
          for (const field of value.properties) {
            if (!ts.isPropertyAssignment(field)) continue;
            const fieldName = propertyName(field.name);
            if (fieldName === 'queue' && ts.isStringLiteral(field.initializer)) entry.queue = field.initializer.text;
            if (fieldName === 'consumers' && ts.isArrayLiteralExpression(unwrap(field.initializer))) {
              entry.consumers = unwrap(field.initializer).elements.filter(ts.isStringLiteral).map(element => element.text);
            }
          }
          result.dedicatedEvents[key] = entry;
        }
      }
      if (name === 'UNCONSUMED_EVENTS') {
        const array = ts.isNewExpression(initial) && initial.arguments && initial.arguments.length === 1
          ? unwrap(initial.arguments[0])
          : initial;
        if (ts.isArrayLiteralExpression(array)) {
          result.unconsumedEvents = array.elements.filter(ts.isStringLiteral).map(element => element.text);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return result;
}

function resolveModule(fromPath, specifier, filePaths) {
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(fromPath), specifier));
  return [base, `${base}.ts`, `${base}.js`, `${base}/index.ts`, `${base}/index.js`].find(candidate => filePaths.has(candidate));
}

function prepareContext(file, filePaths, exportedConstants) {
  const source = parseSource(file);
  const context = {
    file,
    source,
    // Bull and the queue factory are matched by name: over-matching them only adds escape sites. Every other table is
    // keyed by declaration, and a use reads it only through its own binding (bindingOf).
    bullBindings: new Set(),
    factoryBindings: new Set(),
    publishBindings: new Set(),
    sharedPublisherBindings: new Set(),
    queueNameBindings: new Set(),
    consumerFactoryBindings: new Set(),
    eventsForBindings: new Set(),
    publisherReceivers: new Set(),
    registerBindings: new Set(),
    constants: new Map(),
    constantExpressions: new Map(),
    arrays: new Map(),
    queueVars: new Map(),
    arrayVars: new Set(),
    loopVars: new Map(),
    // Expressions whose value a queue variable may hold: a Bull construction, or the array a `.map` builds from them.
    queueValues: new Set(),
    functionReturns: new Map(),
    // Bull evidence: the file can construct or receive a queue, so every add/process in it must resolve.
    bullEvidence: false,
    unsupportedBull: [],
    records: [],
  };
  const constDeclarations = [];
  const registerFunctions = [];

  const visit = node => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const specifier = node.moduleSpecifier.text;
      const clause = node.importClause;
      if (specifier === 'bull') context.bullEvidence = true;
      if (specifier === 'bull' && clause) {
        if (clause.name) context.bullBindings.add(clause.name.text);
        if (clause.namedBindings && ts.isNamespaceImport(clause.namedBindings)) context.bullBindings.add(clause.namedBindings.name.text);
        if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
          for (const element of clause.namedBindings.elements) {
            if ((element.propertyName || element.name).text === 'default') context.bullBindings.add(element.name.text);
          }
        }
      }
      if (clause && clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
        for (const element of clause.namedBindings.elements) {
          const imported = element.propertyName ? element.propertyName.text : element.name.text;
          const local = element.name.text;
          const routes = specifier === '@karmyq/shared' || /(?:^|\/)routes$/.test(specifier);
          if (imported === 'publishEvent' && /(?:^|\/)publisher$/.test(specifier)) context.publishBindings.add(element);
          if (imported === 'createPublisher' && specifier === '@karmyq/shared') context.sharedPublisherBindings.add(element);
          if (imported === 'startConsumerQueue' && specifier === '@karmyq/shared') {
            context.factoryBindings.add(local);
            context.consumerFactoryBindings.add(element);
            context.bullEvidence = true;
          }
          if (imported === 'consumerQueueName' && routes) context.queueNameBindings.add(element);
          if (imported === 'eventsFor' && routes) context.eventsForBindings.add(element);
          if (/^[A-Z][A-Z0-9_]*$/.test(imported)) {
            const resolved = resolveModule(file.path, specifier, filePaths);
            if (resolved) context.constants.set(element, { module: resolved, name: imported });
          }
        }
      }
    }
    // Constant tables hold only `const` bindings, keyed by declaration: a `let` can be reassigned and a name can be
    // shadowed, so a use resolves its own binding (bindingOf) before it may read a value here.
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer &&
      (ts.getCombinedNodeFlags(node) & ts.NodeFlags.Const)) {
      constDeclarations.push(node);
      context.constantExpressions.set(node, node.initializer);
      const initial = unwrap(node.initializer);
      if (ts.isStringLiteral(initial) || ts.isNoSubstitutionTemplateLiteral(initial)) context.constants.set(node, initial.text);
      if (ts.isArrayLiteralExpression(initial) && initial.elements.every(element => ts.isStringLiteral(unwrap(element)))) {
        context.arrays.set(node, initial.elements.map(element => unwrap(element).text));
      }
    }
    if (ts.isFunctionDeclaration(node) && node.name && node.name.text === 'register' && node.body) {
      registerFunctions.push(node);
    }
    // require('bull'), import('bull'), `import x = require('bull')` and re-exports bind Bull where it cannot be followed.
    const bullModule = expression => expression && ts.isStringLiteral(expression) && expression.text === 'bull';
    if ((ts.isCallExpression(node) && bullModule(node.arguments[0]) &&
      ((ts.isIdentifier(node.expression) && node.expression.text === 'require') || node.expression.kind === ts.SyntaxKind.ImportKeyword)) ||
      (ts.isExportDeclaration(node) && bullModule(node.moduleSpecifier)) ||
      (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference) && bullModule(node.moduleReference.expression))) {
      context.bullEvidence = true;
      context.unsupportedBull.push(node);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);

  // After the walk, so an import placed below its use still counts.
  for (const node of constDeclarations) {
    const initial = unwrap(node.initializer);
    if (ts.isCallExpression(initial) && boundTo(context.sharedPublisherBindings, initial.expression)) context.publisherReceivers.add(node);
    if ((ts.isArrowFunction(initial) || ts.isFunctionExpression(initial)) && node.name.text === 'register') context.registerBindings.add(node);
  }
  // A function declaration can be rebound; only one that never is identifies its calls.
  for (const node of registerFunctions) if (!isWritten(source, identifierFor(node))) context.registerBindings.add(node);
  for (const [declaration, target] of Array.from(context.constants.entries())) {
    if (typeof target === 'string') continue;
    const constants = exportedConstants.get(target.module);
    if (constants && constants.has(target.name)) context.constants.set(declaration, constants.get(target.name));
    else context.constants.delete(declaration);
  }
  return context;
}

function exportedStringConstants(files) {
  const result = new Map();
  for (const file of files) {
    const source = parseSource(file);
    const constants = new Map();
    // Only module-level `const` strings: a nested declaration is not the module's binding and a `let` can be reassigned.
    for (const statement of source.statements) {
      if (!ts.isVariableStatement(statement) || !(statement.declarationList.flags & ts.NodeFlags.Const)) continue;
      for (const node of statement.declarationList.declarations) {
        const initial = ts.isIdentifier(node.name) && node.initializer && unwrap(node.initializer);
        if (initial && (ts.isStringLiteral(initial) || ts.isNoSubstitutionTemplateLiteral(initial))) constants.set(node.name.text, initial.text);
      }
    }
    result.set(file.path, constants);
  }
  return result;
}

// `bindings` maps a declaration (a `.map` callback parameter) to the value it holds for one expansion.
function staticString(expression, context, bindings = new Map()) {
  if (!expression) return null;
  const initial = unwrap(expression);
  if (ts.isStringLiteral(initial) || ts.isNoSubstitutionTemplateLiteral(initial)) return initial.text;
  if (ts.isIdentifier(initial)) {
    const declaration = bindingOf(initial);
    if (bindings.has(declaration)) return bindings.get(declaration);
    const value = declaration && context.constants.get(declaration);
    return typeof value === 'string' ? value : null;
  }
  if (ts.isTemplateExpression(initial)) {
    let text = initial.head.text;
    for (const span of initial.templateSpans) {
      const value = staticString(span.expression, context, bindings);
      if (value === null) return null;
      text += value + span.literal.text;
    }
    return text;
  }
  if (ts.isCallExpression(initial) && boundTo(context.queueNameBindings, initial.expression)) {
    const consumer = initial.arguments[0] && staticString(initial.arguments[0], context, bindings);
    return consumer ? `karmyq-events-${consumer}` : null;
  }
  return null;
}

function isRoutedExpression(expression, context, seen = new Set()) {
  if (!expression) return false;
  const initial = unwrap(expression);
  if (ts.isCallExpression(initial) && boundTo(context.queueNameBindings, initial.expression)) return true;
  const declaration = ts.isIdentifier(initial) ? bindingOf(initial) : null;
  if (declaration && context.constantExpressions.has(declaration) && !seen.has(declaration)) {
    seen.add(declaration);
    return isRoutedExpression(context.constantExpressions.get(declaration), context, seen);
  }
  return false;
}

// The consumer adapter's `for (const event of expected) queue.process(event, …)`, where `expected` is a const
// `eventsFor(…)` result: each name is routed even though none is static.
function isConsumerAdapterEvent(call, context) {
  if (context.file.path !== CONSUMER_ADAPTER || !call.arguments[0]) return false;
  const event = unwrap(call.arguments[0]);
  const declaration = ts.isIdentifier(event) ? bindingOf(event) : null;
  const list = declaration && ts.isVariableDeclaration(declaration) ? declaration.parent : null;
  const loop = list && ts.isVariableDeclarationList(list) && (list.flags & ts.NodeFlags.Const) && list.declarations.length === 1
    ? list.parent : null;
  if (!loop || !ts.isForOfStatement(loop) || !ts.isIdentifier(loop.expression)) return false;
  const expression = context.constantExpressions.get(bindingOf(loop.expression));
  const initial = expression && unwrap(expression);
  return Boolean(initial && ts.isCallExpression(initial) && boundTo(context.eventsForBindings, initial.expression));
}

// The publisher adapter's `queueFor(consumer).add(eventType, …)` inside `publishEvent(eventType, …)`, where the const
// `consumer` is guarded by `hasOwn(EVENT_ROUTES, eventType)` and `eventType` is never rewritten.
function isPublisherAdapterEvent(call, context) {
  if (context.file.path !== PUBLISHER_ADAPTER || !call.arguments[0]) return false;
  const event = unwrap(call.arguments[0]);
  const receiver = unwrap(call.expression.expression);
  if (!ts.isIdentifier(event) || !ts.isCallExpression(receiver) || !ts.isIdentifier(receiver.expression) ||
    receiver.expression.text !== 'queueFor' || !receiver.arguments[0] || !ts.isIdentifier(receiver.arguments[0])) return false;
  const parameter = bindingOf(event);
  const fn = parameter && ts.isParameter(parameter) ? parameter.parent : null;
  if (!fn || !ts.isFunctionDeclaration(fn) || !fn.name || fn.name.text !== 'publishEvent' || fn.parameters[0] !== parameter ||
    enclosingFunction(call) !== fn || isWritten(fn, identifierFor(parameter))) return false;
  const consumer = context.constantExpressions.get(bindingOf(receiver.arguments[0]));
  if (!consumer) return false;
  let guarded = false;
  const checkGuard = node => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'hasOwn' &&
      node.arguments.length === 2 && ts.isIdentifier(node.arguments[0]) && importedName(bindingOf(node.arguments[0])) === 'EVENT_ROUTES' &&
      ts.isIdentifier(node.arguments[1]) && bindingOf(node.arguments[1]) === parameter) guarded = true;
    ts.forEachChild(node, checkGuard);
  };
  checkGuard(consumer);
  return guarded;
}

// A queue name built in a single-parameter `.map` over a const string array the file only ever maps:
// `NAMES.map(name => new Queue(`prefix-${name}`))` expands to one name per element.
function templateBindings(node, context) {
  for (let current = node.parent; current; current = current.parent) {
    if (!(ts.isArrowFunction(current) || ts.isFunctionExpression(current)) || !singleParamCallback(current)) continue;
    const call = current.parent;
    if (!call || !ts.isCallExpression(call) || call.arguments[0] !== current || !ts.isPropertyAccessExpression(call.expression) ||
      call.expression.name.text !== 'map' || !ts.isIdentifier(call.expression.expression)) continue;
    const array = bindingOf(call.expression.expression);
    const parameter = current.parameters[0];
    if (!context.arrays.has(array) || builtinsUntrusted(context.source) || isWritten(current, identifierFor(parameter)) ||
      !referencesTo(array, context.source).every(reference => {
        const member = reference.parent;
        return ts.isPropertyAccessExpression(member) && member.expression === reference && member.name.text === 'map' &&
          ts.isCallExpression(member.parent) && member.parent.expression === member;
      })) return null;
    return { parameter, values: context.arrays.get(array) };
  }
  return null;
}

// Climbs through wrappers that leave the value unchanged: parentheses, `as`, `satisfies`, `!`.
function climb(node) {
  let current = node;
  while (current.parent && (ts.isParenthesizedExpression(current.parent) || ts.isAsExpression(current.parent) ||
    ts.isSatisfiesExpression(current.parent) || ts.isNonNullExpression(current.parent))) current = current.parent;
  return current;
}

// Every identifier a binding name introduces, with the node that declares it (a pattern element declares its own).
function boundNames(name, declaration, found) {
  if (ts.isIdentifier(name)) found.push({ name: name.text, declaration });
  else if (ts.isObjectBindingPattern(name) || ts.isArrayBindingPattern(name)) {
    for (const element of name.elements) if (ts.isBindingElement(element)) boundNames(element.name, element, found);
  }
}

// `var` declarations hoisted to a function or module scope; nested functions and classes keep their own.
function hoistedVars(body, found) {
  const visit = node => {
    if (ts.isFunctionLike(node) || ts.isClassLike(node)) return;
    if (ts.isVariableDeclarationList(node) && !(node.flags & ts.NodeFlags.BlockScoped)) {
      for (const declaration of node.declarations) boundNames(declaration.name, declaration, found);
    }
    ts.forEachChild(node, visit);
  };
  ts.forEachChild(body, visit);
}

const scopeCache = new WeakMap();
// The bindings a node introduces as a scope: block-scoped declarations, functions, classes and imports in a block or
// module; parameters, a function expression's own name and hoisted `var`s in a function; loop and catch variables.
function scopeDeclarations(scope) {
  if (scopeCache.has(scope)) return scopeCache.get(scope);
  const found = [];
  const statements = ts.isSourceFile(scope) || ts.isBlock(scope) || ts.isModuleBlock(scope) ? scope.statements
    : ts.isCaseBlock(scope) ? scope.clauses.flatMap(clause => clause.statements) : [];
  for (const statement of statements) {
    if (ts.isVariableStatement(statement) && (statement.declarationList.flags & ts.NodeFlags.BlockScoped)) {
      for (const declaration of statement.declarationList.declarations) boundNames(declaration.name, declaration, found);
    } else if (ts.isFunctionDeclaration(statement)) {
      // An overload signature has no body and binds nothing at run time.
      if (statement.name && statement.body) found.push({ name: statement.name.text, declaration: statement });
    } else if ((ts.isClassDeclaration(statement) || ts.isEnumDeclaration(statement) ||
      (ts.isModuleDeclaration(statement) && ts.isIdentifier(statement.name))) && statement.name) {
      found.push({ name: statement.name.text, declaration: statement });
    } else if (ts.isImportDeclaration(statement) && statement.importClause) {
      const clause = statement.importClause;
      if (clause.name) found.push({ name: clause.name.text, declaration: clause });
      if (clause.namedBindings && ts.isNamespaceImport(clause.namedBindings)) {
        found.push({ name: clause.namedBindings.name.text, declaration: clause.namedBindings });
      }
      if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
        for (const element of clause.namedBindings.elements) found.push({ name: element.name.text, declaration: element });
      }
    } else if (ts.isImportEqualsDeclaration(statement)) found.push({ name: statement.name.text, declaration: statement });
  }
  if (ts.isSourceFile(scope)) hoistedVars(scope, found);
  if (ts.isFunctionLike(scope)) {
    for (const parameter of scope.parameters) boundNames(parameter.name, parameter, found);
    if (ts.isFunctionExpression(scope) && scope.name) found.push({ name: scope.name.text, declaration: scope });
  }
  // A function body's hoisted `var`s live on the body block: parameter initializers cannot see them. A body `var` named
  // like a parameter starts with the parameter's value, so that name is ambiguous in the body.
  if (ts.isBlock(scope) && scope.parent && ts.isFunctionLike(scope.parent) && scope.parent.body === scope) {
    const vars = [];
    const parameters = [];
    hoistedVars(scope, vars);
    for (const parameter of scope.parent.parameters) boundNames(parameter.name, parameter, parameters);
    for (const item of vars) found.push(item, ...parameters.filter(parameter => parameter.name === item.name));
  }
  if (ts.isClassStaticBlockDeclaration(scope)) hoistedVars(scope.body, found);
  if ((ts.isForStatement(scope) || ts.isForInStatement(scope) || ts.isForOfStatement(scope)) && scope.initializer &&
    ts.isVariableDeclarationList(scope.initializer) && (scope.initializer.flags & ts.NodeFlags.BlockScoped)) {
    for (const declaration of scope.initializer.declarations) boundNames(declaration.name, declaration, found);
  }
  if (ts.isCatchClause(scope) && scope.variableDeclaration) {
    boundNames(scope.variableDeclaration.name, scope.variableDeclaration, found);
  }
  if (ts.isClassExpression(scope) && scope.name) found.push({ name: scope.name.text, declaration: scope });
  scopeCache.set(scope, found);
  return found;
}

const bindingCache = new WeakMap();
// The declaration a reference binds to, resolved lexically from its innermost scope outwards. Null for a global, and for
// a name declared twice in one scope: a name proves nothing about a value unless its binding is known.
function bindingOf(identifier) {
  if (bindingCache.has(identifier)) return bindingCache.get(identifier);
  let binding = null;
  for (let scope = identifier.parent; scope; scope = scope.parent) {
    const found = scopeDeclarations(scope).filter(item => item.name === identifier.text);
    if (found.length) {
      binding = found.length === 1 ? found[0].declaration : null;
      break;
    }
  }
  bindingCache.set(identifier, binding);
  return binding;
}

const boundTo = (declarations, node) => Boolean(node && ts.isIdentifier(node) && declarations.has(bindingOf(node)));
// Selects every identifier that refers to the declaration (by name first, then by binding).
const identifierFor = declaration => node => ts.isIdentifier(node) && ts.isIdentifier(declaration.name) &&
  node.text === declaration.name.text && node !== declaration.name && bindingOf(node) === declaration;
const importedName = declaration => declaration && ts.isImportSpecifier(declaration)
  ? (declaration.propertyName || declaration.name).text : null;

// The router publish entry point is recognized in exactly two spellings: a named `publishEvent` import from a
// `…/publisher` module, and `.publishEvent` on a const `createPublisher(…)` result from '@karmyq/shared'. Any other
// route to a function of that name (namespace import, `require`, a re-exporting barrel, an alias, destructuring,
// computed access, or passing the function as a value) would publish unseen, so it is reported, never skipped.
// Only the exact name `publishEvent` is considered: `publish`, `publishEvents` and other members are unrelated.
const PUBLISH_NAME = 'publishEvent';

function memberName(node) {
  if (ts.isPropertyAccessExpression(node)) return node.name.text;
  if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) return node.argumentExpression.text;
  return null;
}

function calleeName(callee) {
  const target = stripValue(callee);
  return ts.isIdentifier(target) ? target.text : memberName(target);
}

// Parentheses, `as`, `satisfies` and `!` leave the callee's value unchanged, so `(pub.publishEvent)(…)` is the same
// call as `pub.publishEvent(…)`. Anything else around the callee (a comma, a call, a conditional) still is not.
function isRecognizedPublishCall(call, context) {
  const callee = stripValue(call.expression);
  return boundTo(context.publishBindings, callee) ||
    (ts.isPropertyAccessExpression(callee) && callee.name.text === PUBLISH_NAME &&
      boundTo(context.publisherReceivers, stripValue(callee.expression)));
}

// Returns the form of an unrecognized route to `publishEvent` at `node`, or null.
function unresolvedPublishForm(node, context) {
  if (ts.isCallExpression(node)) {
    if (isRecognizedPublishCall(node, context) || calleeName(node.expression) !== PUBLISH_NAME) return null;
    return ts.isIdentifier(stripValue(node.expression)) ? 'call' : 'member call';
  }
  // A renamed binding hides every later call from the name check above.
  if ((ts.isImportSpecifier(node) || ts.isExportSpecifier(node)) && node.propertyName &&
    node.propertyName.text === PUBLISH_NAME && node.name.text !== PUBLISH_NAME) {
    return ts.isImportSpecifier(node) && context.publishBindings.has(node) ? null : 'alias';
  }
  if (ts.isBindingElement(node) && node.propertyName && propertyName(node.propertyName) === PUBLISH_NAME &&
    !(ts.isIdentifier(node.name) && node.name.text === PUBLISH_NAME)) return 'alias';
  // A recognized binding, or any `.publishEvent` / `['publishEvent']` member, used as a value (stored, passed,
  // re-exported) is called unseen elsewhere: `const emit = pub.publishEvent` hides `emit(...)` from every check above.
  if (!node.parent) return null;
  const outer = climb(node);
  const callee = Boolean(outer.parent) && ts.isCallExpression(outer.parent) && outer.parent.expression === outer;
  if (callee) return null;
  if (ts.isIdentifier(node) && !ts.isImportSpecifier(node.parent) && boundTo(context.publishBindings, node)) return 'value';
  if ((ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) && memberName(node) === PUBLISH_NAME) {
    return 'value';
  }
  return null;
}

function enclosingFunction(node) {
  let current = node.parent;
  while (current && !ts.isFunctionLike(current)) current = current.parent;
  return current;
}

// A `let`/`const`/`var` statement's own identifier binding: not a parameter, catch or loop variable, or pattern element.
const plainVariable = declaration => Boolean(declaration && ts.isVariableDeclaration(declaration) &&
  ts.isIdentifier(declaration.name) && ts.isVariableDeclarationList(declaration.parent) && ts.isVariableStatement(declaration.parent.parent));

// The plain variable an expression's value is stored in and nowhere else: `const x = e`, or `x = e` as a statement.
function heldBy(expression) {
  const outer = climb(expression);
  const parent = outer.parent;
  if (ts.isVariableDeclaration(parent) && parent.initializer === outer) return plainVariable(parent) ? parent : null;
  if (ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken && parent.right === outer &&
    ts.isIdentifier(parent.left) && ts.isExpressionStatement(climb(parent).parent)) {
    const declaration = bindingOf(parent.left);
    return plainVariable(declaration) ? declaration : null;
  }
  return null;
}

// Where a `new Queue()` is held: a plain variable, or (array) the variable holding the array a `.map` callback returns
// it into (`const queues = NAMES.map(name => new Queue(name))`). `value` is the expression that variable is assigned.
function queueBinding(node) {
  const expression = climb(node);
  const direct = heldBy(expression);
  if (direct) return { declaration: direct, array: false, value: expression };
  const parent = expression.parent;
  let fn = null;
  if (ts.isArrowFunction(parent) && parent.body === expression) fn = parent;
  else if (ts.isReturnStatement(parent)) fn = enclosingFunction(parent);
  if (!fn || !(ts.isArrowFunction(fn) || ts.isFunctionExpression(fn))) return null;
  const call = fn.parent;
  if (!ts.isCallExpression(call) || call.arguments[0] !== fn || !ts.isPropertyAccessExpression(call.expression) ||
    call.expression.name.text !== 'map' || builtinsUntrusted(call.getSourceFile())) return null;
  const array = heldBy(call);
  return array ? { declaration: array, array: true, value: climb(call) } : null;
}

// Every identifier in the file that refers to the declaration.
function referencesTo(declaration, source) {
  const matches = identifierFor(declaration);
  const found = [];
  const visit = node => {
    if (matches(node)) found.push(node);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

// Climbs from a node to the outermost destructuring position that contains it (itself when it is not in one).
function destructuringRoot(node) {
  let current = climb(node);
  while (ts.isArrayLiteralExpression(current.parent) || ts.isObjectLiteralExpression(current.parent) ||
    ts.isSpreadElement(current.parent) || ts.isSpreadAssignment(current.parent) || ts.isParenthesizedExpression(current.parent) ||
    (ts.isPropertyAssignment(current.parent) && current.parent.initializer === current) ||
    (ts.isShorthandPropertyAssignment(current.parent) && current.parent.name === current)) current = current.parent;
  return current;
}

// Whether a node is written: assigned by any operator (directly or inside a destructuring pattern), looped over,
// updated (`++`/`--`) or deleted.
function writeTarget(node) {
  const target = climb(node);
  const outer = destructuringRoot(node);
  const parent = outer.parent;
  if ((isAssignment(parent) && parent.left === outer) ||
    ((ts.isForOfStatement(parent) || ts.isForInStatement(parent)) && parent.initializer === outer)) return true;
  const own = target.parent;
  return outer === target && (ts.isDeleteExpression(own) ||
    ((ts.isPrefixUnaryExpression(own) || ts.isPostfixUnaryExpression(own)) &&
      (own.operator === ts.SyntaxKind.PlusPlusToken || own.operator === ts.SyntaxKind.MinusMinusToken)));
}

// `null` or the global `undefined`: a value with no members, so no operation can be reached through it.
const isNothing = (value, source) => {
  const stripped = stripValue(value);
  return stripped.kind === ts.SyntaxKind.NullKeyword ||
    (ts.isIdentifier(stripped) && stripped.text === 'undefined' && !declarationsOf('undefined', source).length);
};

// Whether any node `matches` selects is written.
function isWritten(root, matches) {
  let written = false;
  const visit = node => {
    if (matches(node) && writeTarget(node)) written = true;
    if (!written) ts.forEachChild(node, visit);
  };
  visit(root);
  return written;
}

function collectQueues(context) {
  const addRecord = (declaration, name, node, dynamicRouted = false) => {
    const record = {
      name,
      service: serviceOf(context.file.path),
      constructorEvidence: evidence(context.source, node),
      eventTransport: dynamicRouted,
      dynamicRouted,
      dispatcher: false,
      operations: [],
    };
    context.records.push(record);
    if (declaration) {
      const existing = context.queueVars.get(declaration) || [];
      existing.push(record);
      context.queueVars.set(declaration, existing);
    }
  };

  const visit = node => {
    if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && context.bullBindings.has(node.expression.text)) {
      const held = queueBinding(node);
      const declaration = held && held.declaration;
      if (held) context.queueValues.add(held.value);
      if (held && held.array) context.arrayVars.add(declaration);
      const binding = templateBindings(node, context);
      if (binding) {
        for (const value of binding.values) {
          addRecord(declaration, staticString(node.arguments[0], context, new Map([[binding.parameter, value]])), node);
        }
      } else {
        addRecord(declaration, staticString(node.arguments[0], context), node, isRoutedExpression(node.arguments[0], context));
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(context.source);

  // A function declaration that is never rebound and whose every return (nested functions aside) gives one binding,
  // or nothing (`return;`, `null`, `undefined`). Any other return makes its call results unknown.
  const returns = node => {
    if (ts.isFunctionDeclaration(node) && node.name && node.body && !isWritten(context.source, identifierFor(node))) {
      const returned = new Set();
      const find = child => {
        if (ts.isFunctionLike(child) || ts.isClassLike(child)) return;
        if (ts.isReturnStatement(child) && child.expression && !isNothing(child.expression, context.source)) {
          const value = stripValue(child.expression);
          returned.add(ts.isIdentifier(value) ? bindingOf(value) : null);
        }
        ts.forEachChild(child, find);
      };
      ts.forEachChild(node.body, find);
      if (returned.size === 1 && !returned.has(null)) context.functionReturns.set(node, Array.from(returned)[0]);
    }
    ts.forEachChild(node, returns);
  };
  returns(context.source);

  // Loop variables over known queues, and single-parameter `.map` callbacks over queue arrays, hold queues too.
  const loops = node => {
    if (ts.isForOfStatement(node)) {
      const loop = forOfRecords(node, context);
      if (loop) context.loopVars.set(loop.declaration, loop.records);
    }
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'map' &&
      ts.isIdentifier(node.expression.expression) && singleParamCallback(node.arguments[0])) {
      const array = bindingOf(node.expression.expression);
      if (context.arrayVars.has(array)) context.loopVars.set(node.arguments[0].parameters[0], context.queueVars.get(array));
    }
    ts.forEachChild(node, loops);
  };
  loops(context.source);
}

function queueRecordsForReceiver(expression, context) {
  const receiver = stripValue(expression);
  if (ts.isIdentifier(receiver)) {
    const declaration = bindingOf(receiver);
    return context.queueVars.get(declaration) || context.loopVars.get(declaration) || [];
  }
  if (ts.isCallExpression(receiver) && ts.isIdentifier(receiver.expression)) {
    const returned = context.functionReturns.get(bindingOf(receiver.expression));
    return returned ? context.queueVars.get(returned) || [] : [];
  }
  return [];
}

// `for (const x of q)` or `for (const x of [q, ...queues])`: every element must be a known queue, else null.
function forOfRecords(statement, context) {
  const list = statement.initializer;
  if (!ts.isVariableDeclarationList(list) || !(list.flags & ts.NodeFlags.Const) || list.declarations.length !== 1 ||
    !ts.isIdentifier(list.declarations[0].name)) return null;
  const iterable = unwrap(statement.expression);
  const elements = ts.isArrayLiteralExpression(iterable) ? iterable.elements : [iterable];
  const records = [];
  for (const element of elements) {
    const item = ts.isSpreadElement(element) ? unwrap(element.expression) : unwrap(element);
    const found = ts.isIdentifier(item) ? context.queueVars.get(bindingOf(item)) || [] : [];
    if (!found.length) return null;
    records.push(...found);
  }
  // Iteration runs Array's iterator, so it holds only these queues if no file can rewrite it.
  return builtinsUntrusted(context.source) ? null : { declaration: list.declarations[0], records };
}

function recordsForOperation(call, context) {
  return queueRecordsForReceiver(call.expression.expression, context);
}

function fanoutTargets(callback, eventName, context, processingRecord) {
  if (!callback) return [];
  const targets = new Set();
  const visit = node => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'add' &&
      node.arguments[0] && (ts.isStringLiteral(node.arguments[0]) || ts.isNoSubstitutionTemplateLiteral(node.arguments[0])) &&
      node.arguments[0].text === eventName) {
      for (const record of recordsForOperation(node, context)) {
        if (record !== processingRecord) targets.add(record);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(callback);
  return Array.from(targets);
}

const NAMED_DECLARATIONS = [ts.isVariableDeclaration, ts.isParameter, ts.isFunctionDeclaration, ts.isFunctionExpression,
  ts.isClassDeclaration, ts.isClassExpression, ts.isMethodDeclaration, ts.isPropertyDeclaration, ts.isBindingElement,
  ts.isImportClause, ts.isNamespaceImport, ts.isImportEqualsDeclaration, ts.isPropertyAssignment, ts.isPropertySignature,
  ts.isMethodSignature, ts.isEnumMember, ts.isGetAccessorDeclaration, ts.isSetAccessorDeclaration];

// A value reference, not a declared name, member name, import, assignment target or type position.
function isReference(node) {
  const parent = node.parent;
  if (!parent || ts.isImportSpecifier(parent)) return false;
  if (ts.isPropertyAccessExpression(parent) && parent.name === node) return false;
  if (NAMED_DECLARATIONS.some(test => test(parent)) && parent.name === node) return false;
  if (ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken && parent.left === node) return false;
  let current = parent;
  while (ts.isQualifiedName(current)) current = current.parent;
  return !ts.isTypeReferenceNode(current) && !ts.isTypeQueryNode(current);
}

// Operations S133 extracts, and every Bull member that can enqueue or attach a handler.
const EXTRACTED_OPERATIONS = new Set(['add', 'process']);
const QUEUE_OPERATIONS = new Set(['add', 'addBulk', 'process']);
// Queue members that can neither enqueue nor attach a handler. Those returning the queue itself must be discarded.
// Any other member of a known queue is an escape until it is reviewed into one of these lists.
const QUEUE_RETURNING_MEMBERS = new Set(['isReady', 'off', 'on', 'once', 'removeAllListeners', 'removeListener']);
const QUEUE_DATA_MEMBERS = new Set(['close', 'count', 'getJob', 'getJobCounts', 'getJobs', 'pause', 'resume']);
// Declarations that bind a name in a scope (member names are not bindings).
const BINDING_DECLARATIONS = [ts.isVariableDeclaration, ts.isParameter, ts.isFunctionDeclaration, ts.isFunctionExpression,
  ts.isClassDeclaration, ts.isClassExpression, ts.isBindingElement, ts.isImportClause, ts.isNamespaceImport,
  ts.isImportEqualsDeclaration, ts.isImportSpecifier, ts.isEnumDeclaration, ts.isModuleDeclaration];
const VALUE_ASSIGNMENTS = new Set([ts.SyntaxKind.EqualsToken, ts.SyntaxKind.QuestionQuestionEqualsToken,
  ts.SyntaxKind.BarBarEqualsToken, ts.SyntaxKind.AmpersandAmpersandEqualsToken]);
// Built-in constructors whose instances are never Bull queues, provided the file leaves the global binding alone.
const BUILTIN_CONSTRUCTORS = new Set(['Array', 'Date', 'Error', 'Map', 'RegExp', 'Set', 'URL', 'URLSearchParams', 'WeakMap',
  'WeakSet']);
// Unbound names that reach the global object or run code this scanner cannot read.
const GLOBAL_HANDLES = new Set(['Function', 'Reflect', 'eval', 'global', 'globalThis', 'self', 'window']);
// Names that swap or expose an object's prototype, so a provable value could inherit a queue's methods.
const PROTOTYPE_HANDLES = new Set(['__proto__', 'getPrototypeOf', 'setPrototypeOf']);
// Built-ins whose behaviour proofs rely on (constructors, Object.freeze, Array map and iteration), and the members
// through which their shared behaviour is reached.
const RELIED_BUILTINS = new Set([...BUILTIN_CONSTRUCTORS, 'Object']);
const SHARED_MEMBERS = new Set(['constructor', 'prototype']);

const hasModifier = (node, kind) => Boolean(ts.canHaveModifiers(node) &&
  (ts.getModifiers(node) || []).some(modifier => modifier.kind === kind));
const isExported = node => hasModifier(node, ts.SyntaxKind.ExportKeyword);
const isAssignment = node => ts.isBinaryExpression(node) && node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
  node.operatorToken.kind <= ts.SyntaxKind.LastAssignment;

function declarationsOf(name, source) {
  const found = [];
  const visit = node => {
    if (BINDING_DECLARATIONS.some(test => test(node)) && node.name && ts.isIdentifier(node.name) && node.name.text === name) {
      found.push(node);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

// Every write to a node `matches` selects, as { target, value }: value is the assigned expression, or null for a
// destructuring or loop write whose value cannot be followed. Compound arithmetic assignments write numbers or strings
// and are skipped.
function writesTo(source, matches) {
  const writes = [];
  const visit = node => {
    if (matches(node)) {
      const target = climb(node);
      const current = destructuringRoot(node);
      const parent = current.parent;
      if (isAssignment(parent) && parent.left === current) {
        if (current !== target) writes.push({ target: node, value: null });
        else if (VALUE_ASSIGNMENTS.has(parent.operatorToken.kind)) writes.push({ target: node, value: parent.right });
      } else if ((ts.isForOfStatement(parent) || ts.isForInStatement(parent)) && parent.initializer === current) {
        writes.push({ target: node, value: null });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return writes;
}

// A computed key's string value, or null when it is not a resolved string (an unresolved import stays dynamic).
function literalKey(expression, context) {
  const key = staticString(expression, context);
  return typeof key === 'string' ? key : null;
}

// A file whose values the proofs below cannot trust: it can reach the global object or run unread code (`eval`,
// `Function`, `globalThis`, `Reflect`, …), rebinds names at run time (`with`), or can swap a prototype.
const opaqueCache = new WeakMap();
function opaqueSource(source) {
  if (!opaqueCache.has(source)) {
    let opaque = false;
    const visit = node => {
      if (ts.isWithStatement(node) ||
        (ts.isIdentifier(node) && GLOBAL_HANDLES.has(node.text) && isReference(node) && !bindingOf(node)) ||
        ((ts.isIdentifier(node) || ts.isStringLiteralLike(node)) && PROTOTYPE_HANDLES.has(node.text))) opaque = true;
      if (!opaque) ts.forEachChild(node, visit);
    };
    visit(source);
    opaqueCache.set(source, opaque);
  }
  return opaqueCache.get(source);
}
const opaqueFile = context => opaqueSource(context.source);

const memberKey = node => ts.isPropertyAccessExpression(node) ? node.name.text
  : ts.isElementAccessExpression(node) && ts.isStringLiteralLike(unwrap(node.argumentExpression)) ? unwrap(node.argumentExpression).text
    : null;
const tamperCache = new WeakMap();
// Whether the file can change a built-in a proof relies on (RELIED_BUILTINS, their prototypes, Array map and iteration).
// It can if it is opaque, writes or deletes a member reached through such a global or a `.prototype`/`.constructor`
// member, or lets one of those values escape (stored, passed, returned) where the write would happen out of sight.
function builtinsTampered(source) {
  if (tamperCache.has(source)) return tamperCache.get(source);
  const reachesBuiltin = expression => {
    for (let current = stripValue(expression); ;) {
      if (ts.isIdentifier(current)) return RELIED_BUILTINS.has(current.text);
      if (ts.isPropertyAccessExpression(current) || ts.isElementAccessExpression(current)) {
        if (SHARED_MEMBERS.has(memberKey(current))) return true;
        current = stripValue(current.expression);
      } else if (ts.isCallExpression(current)) current = stripValue(current.expression);
      else return false;
    }
  };
  // Used only as a member receiver, a callee or `new` target, an `instanceof` operand, a `typeof` operand or a base class.
  const escapes = node => {
    const value = climb(node);
    const parent = value.parent;
    return !(((ts.isPropertyAccessExpression(parent) || ts.isElementAccessExpression(parent)) && parent.expression === value) ||
      ((ts.isCallExpression(parent) || ts.isNewExpression(parent)) && parent.expression === value) ||
      (ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.InstanceOfKeyword && parent.right === value) ||
      ts.isTypeOfExpression(parent) || (ts.isExpressionWithTypeArguments(parent) && ts.isHeritageClause(parent.parent)));
  };
  let tampered = opaqueSource(source);
  const visit = node => {
    if ((ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) &&
      ((writeTarget(node) && reachesBuiltin(node.expression)) || (SHARED_MEMBERS.has(memberKey(node)) && escapes(node)))) tampered = true;
    if (ts.isIdentifier(node) && RELIED_BUILTINS.has(node.text) && isReference(node) && escapes(node)) tampered = true;
    if (!tampered) ts.forEachChild(node, visit);
  };
  visit(source);
  tamperCache.set(source, tampered);
  return tampered;
}
// Built-ins and their prototypes are shared by every module in a process, so a proof relying on them holds only while
// no file can rewrite them. scanEvents records that verdict for each file it scans; any other file stands alone.
const programTamper = new WeakMap();
const builtinsUntrusted = source => programTamper.has(source) ? programTamper.get(source) : builtinsTampered(source);

// `X` in `new X()` is a built-in the file neither declares nor rewrites (`X = …`, `….X = …`, its prototype).
function builtinConstructor(callee, context) {
  return ts.isIdentifier(callee) && BUILTIN_CONSTRUCTORS.has(callee.text) && !builtinsUntrusted(context.source) &&
    !declarationsOf(callee.text, context.source).length &&
    !isWritten(context.source, node => (ts.isIdentifier(node) && node.text === callee.text) ||
      (ts.isPropertyAccessExpression(node) && node.name.text === callee.text));
}

// True when a value can be shown never to be a Bull queue: a literal, a built-in construction, or a plain variable or
// ES private field whose every write is itself provable. A queue can only enter such a place through a position
// collectEscapes already reports. `seen` makes the proof a greatest fixpoint over mutually assigned bindings.
// Nothing else proves identity: any other constructor can return an arbitrary object, `call`/`apply` rebind `this`,
// and any object can stand in for a public field. A literal inherits from a built-in prototype (or names its own, as
// `{ __proto__: … }`), so it is proven only on the same terms as a built-in construction.
function provablyNotQueue(expression, context, seen = new Set()) {
  const value = stripValue(expression);
  if (ts.isArrayLiteralExpression(value) || ts.isObjectLiteralExpression(value) || ts.isStringLiteralLike(value) ||
    ts.isTemplateExpression(value) || ts.isNumericLiteral(value) || ts.isRegularExpressionLiteral(value)) {
    return !builtinsUntrusted(context.source);
  }
  if (ts.isNewExpression(value)) return builtinConstructor(value.expression, context);
  if (ts.isIdentifier(value)) return provableVariable(value, context, seen);
  if (ts.isPropertyAccessExpression(value) && ts.isPrivateIdentifier(value.name)) return provablePrivateField(value, context, seen);
  return false;
}

// The reference binds to one plain variable whose initializer (if any) and every value written to it are provable.
function provableVariable(identifier, context, seen) {
  const declaration = bindingOf(identifier);
  if (!plainVariable(declaration) || opaqueFile(context)) return false;
  if (seen.has(declaration)) return true;
  seen.add(declaration);
  return (!declaration.initializer || provablyNotQueue(declaration.initializer, context, seen)) &&
    writesTo(context.source, identifierFor(declaration)).every(({ value }) => value !== null && provablyNotQueue(value, context, seen));
}

// `R.#x`: the brand check pins the value to field #x of the innermost enclosing class that declares it, whatever R is,
// and no computed key, reflection or code outside that class can reach it. The member must be one undecorated field
// (not an accessor or method) whose initializer (if any) and every `.#x = v` write in the file are provable.
function provablePrivateField(access, context, seen) {
  const name = access.name.text;
  const named = owner => owner.members.filter(member => member.name && ts.isPrivateIdentifier(member.name) && member.name.text === name);
  let owner = access.parent;
  while (owner && !(ts.isClassLike(owner) && named(owner).length)) owner = owner.parent;
  if (!owner || opaqueFile(context)) return false;
  const members = named(owner);
  const field = members.length === 1 && ts.isPropertyDeclaration(members[0]) && !(ts.getDecorators(members[0]) || []).length
    ? members[0] : null;
  if (!field) return false;
  if (seen.has(field)) return true;
  seen.add(field);
  return (!field.initializer || provablyNotQueue(field.initializer, context, seen)) &&
    writesTo(context.source, node => ts.isPropertyAccessExpression(node) && ts.isPrivateIdentifier(node.name) && node.name.text === name)
      .every(({ value }) => value !== null && provablyNotQueue(value, context, seen));
}

const singleParamCallback = fn => Boolean(fn && (ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) &&
  fn.parameters.length === 1 && ts.isIdentifier(fn.parameters[0].name));

// Closed world for Bull values (N1): a queue may only be constructed, bound, returned, tested, iterated or used as
// the receiver of a reviewed member, where every operation stays visible to this scanner. Any other position is an
// `escape` site, so an alias, argument, export, container or unextracted member can never hide an operation from S133.
// Queue variables are bindings, not names: a shadowing parameter is not the queue, and a write that is not a queue
// construction or cache read is itself an escape. In a file that can hold a queue, every access that can reach an
// operation (`.add`, `['add']`, `{ add }`, an invoked dynamic key) must resolve to a known queue or a receiver
// provably not a queue.
function collectEscapes(context) {
  const { source, queueVars, arrayVars, loopVars, queueValues, functionReturns, bullBindings, factoryBindings } = context;
  const exported = new Set();
  for (const statement of source.statements) {
    if (!isExported(statement)) continue;
    if (ts.isVariableStatement(statement)) for (const declaration of statement.declarationList.declarations) exported.add(declaration);
    else exported.add(statement);
  }
  const getters = new Set(Array.from(functionReturns).filter(([, returned]) => queueVars.has(returned)).map(([fn]) => fn));
  const tracked = new Set([...queueVars.keys(), ...loopVars.keys(), ...getters].map(declaration => declaration.name.text));
  const sites = context.unsupportedBull.slice();
  const memberOf = expression => ts.isPropertyAccessExpression(expression.parent) && expression.parent.expression === expression
    ? expression.parent : null;
  const calledAs = expression => ts.isCallExpression(expression.parent) && expression.parent.expression === expression
    ? climb(expression.parent) : null;
  const truthiness = expression => (ts.isPrefixUnaryExpression(expression.parent) &&
    expression.parent.operator === ts.SyntaxKind.ExclamationToken) ||
    (ts.isIfStatement(expression.parent) && expression.parent.expression === expression);
  const discarded = call => {
    let use = climb(call);
    if (ts.isAwaitExpression(use.parent) || ts.isVoidExpression(use.parent)) use = climb(use.parent);
    return ts.isExpressionStatement(use.parent);
  };
  // A member of a known queue: an extracted operation or reviewed member, called directly; a member that returns the
  // queue only when its result is discarded. Anything else (`addBulk`, `client`, a stored method) escapes.
  const memberAllowed = member => {
    const name = member.name.text;
    const call = ts.isCallExpression(member.parent) && member.parent.expression === member ? member.parent : null;
    if (!call) return false;
    return EXTRACTED_OPERATIONS.has(name) || QUEUE_DATA_MEMBERS.has(name) || (QUEUE_RETURNING_MEMBERS.has(name) && discarded(call));
  };
  const forOfIterable = expression => {
    let current = expression;
    if (ts.isSpreadElement(current.parent)) current = current.parent;
    if (ts.isArrayLiteralExpression(current.parent)) current = climb(current.parent);
    return ts.isForOfStatement(current.parent) && current.parent.expression === current && Boolean(forOfRecords(current.parent, context));
  };
  const returnsFromGetter = expression => {
    const fn = enclosingFunction(expression);
    return Boolean(fn && getters.has(fn) &&
      (!isExported(fn) || (context.file.path === CONSUMER_ADAPTER && fn.name.text === 'startConsumerQueue')));
  };
  // A Map that only caches queues: a non-exported `const m = new Map()` over the built-in Map, used only as a discarded
  // `m.set(k, queue)` or as `m.get(k)` held by a queue variable. A lookalike with its own `set` is not a cache.
  const caches = new Map();
  const cacheOnly = declaration => {
    if (!caches.has(declaration)) {
      const value = plainVariable(declaration) && declaration.initializer && stripValue(declaration.initializer);
      const queueBound = node => queueVars.has(node) && !arrayVars.has(node);
      caches.set(declaration, Boolean(value && !exported.has(declaration) && (declaration.parent.flags & ts.NodeFlags.Const) &&
        ts.isNewExpression(value) && ts.isIdentifier(value.expression) && value.expression.text === 'Map' &&
        builtinConstructor(value.expression, context) &&
        referencesTo(declaration, source).every(reference => {
          const member = memberOf(reference);
          const call = member && ts.isCallExpression(member.parent) && member.parent.expression === member ? member.parent : null;
          if (!call) return false;
          if (member.name.text === 'get') return queueBound(heldBy(call));
          const stored = member.name.text === 'set' && call.arguments[1] && stripValue(call.arguments[1]);
          return Boolean(stored && ts.isIdentifier(stored) && queueBound(bindingOf(stored)) && discarded(call));
        })));
    }
    return caches.get(declaration);
  };
  const cacheMember = (call, name) => ts.isCallExpression(call) && ts.isPropertyAccessExpression(call.expression) &&
    call.expression.name.text === name && ts.isIdentifier(call.expression.expression) && cacheOnly(bindingOf(call.expression.expression));
  const cacheRead = value => cacheMember(stripValue(value), 'get');
  const cacheWrite = expression => expression.parent.arguments && expression.parent.arguments[1] === expression &&
    cacheMember(expression.parent, 'set');
  const queueUse = (expression, declaration) => {
    const member = memberOf(expression);
    if (member) {
      if (!arrayVars.has(declaration)) return memberAllowed(member);
      return member.name.text === 'map' && ts.isCallExpression(member.parent) && member.parent.expression === member &&
        singleParamCallback(member.parent.arguments[0]);
    }
    if (truthiness(expression) || forOfIterable(expression)) return true;
    if (ts.isReturnStatement(expression.parent)) return returnsFromGetter(expression);
    return cacheWrite(expression);
  };
  const constructionUse = node => {
    const held = queueBinding(node);
    if (held) return !exported.has(held.declaration);
    return ts.isExpressionStatement(climb(node).parent);
  };
  // A queue variable holds only what it was bound to: a construction (or the array built from them), a cache read, or
  // nothing (`null`, `undefined`). Any other write (`q = job.queue`, a destructuring or loop write) would make its
  // operations another value's.
  for (const declaration of queueVars.keys()) {
    const writes = writesTo(source, identifierFor(declaration));
    if (declaration.initializer) writes.push({ target: declaration.initializer, value: declaration.initializer });
    for (const { target, value } of writes) {
      if (!value || !(queueValues.has(value) || isNothing(value, source) ||
        (!arrayVars.has(declaration) && cacheRead(value)))) sites.push(target);
    }
  }
  // A `.map` callback parameter over a queue array holds one element; rewriting it would retarget its operations.
  // (A `for (const …)` loop variable cannot be rewritten.)
  for (const declaration of loopVars.keys()) {
    if (ts.isParameter(declaration)) for (const { target } of writesTo(source, identifierFor(declaration))) sites.push(target);
  }
  // A receiver the identifier rules below already police: a known queue, loop or map variable, or getter call.
  const knownQueue = receiver => {
    const value = stripValue(receiver);
    if (ts.isIdentifier(value)) {
      const declaration = bindingOf(value);
      return queueVars.has(declaration) || loopVars.has(declaration);
    }
    return ts.isCallExpression(value) && ts.isIdentifier(value.expression) && getters.has(bindingOf(value.expression));
  };
  const invoked = node => {
    const use = climb(node);
    return (ts.isCallExpression(use.parent) && use.parent.expression === use) ||
      (ts.isPropertyAccessExpression(use.parent) && use.parent.expression === use && ['apply', 'bind', 'call'].includes(use.parent.name.text));
  };
  // In a file that can hold a queue, every way of reaching a queue operation names its receiver: `.add`, `['add']` or a
  // constant key, an invoked member with a dynamic key, or a destructured `{ add }` (receiver null when unfollowable).
  const operationAccess = node => {
    if (ts.isPropertyAccessExpression(node)) return QUEUE_OPERATIONS.has(node.name.text) ? { receiver: node.expression } : null;
    if (ts.isElementAccessExpression(node)) {
      const key = literalKey(node.argumentExpression, context);
      if (key !== null) return QUEUE_OPERATIONS.has(key) ? { receiver: node.expression } : null;
      return !ts.isNumericLiteral(stripValue(node.argumentExpression)) && invoked(node) ? { receiver: node.expression } : null;
    }
    if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      const key = node.propertyName || node.name;
      const named = ts.isComputedPropertyName(key) ? literalKey(key.expression, context) : ts.isIdentifier(key) || ts.isStringLiteral(key) ? key.text : null;
      if (named !== null && !QUEUE_OPERATIONS.has(named)) return null;
      const owner = node.parent.parent;
      return { receiver: ts.isVariableDeclaration(owner) && owner.name === node.parent && owner.initializer || null };
    }
    return null;
  };
  // An extracted call resolves when S133 attributes it to queue records; any other access on a known queue is policed
  // by the identifier rules. Otherwise only a receiver provably not a queue is safe.
  const operationSafe = (node, receiver) => {
    if (!receiver) return false;
    const call = ts.isPropertyAccessExpression(node) && EXTRACTED_OPERATIONS.has(node.name.text) && ts.isCallExpression(node.parent) &&
      node.parent.expression === node ? node.parent : null;
    if (call ? recordsForOperation(call, context).length > 0 : knownQueue(receiver)) return true;
    return provablyNotQueue(receiver, context);
  };

  const visit = node => {
    if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && bullBindings.has(node.expression.text) &&
      !constructionUse(node)) sites.push(node);
    if (context.bullEvidence) {
      const access = operationAccess(node);
      if (access && !operationSafe(node, access.receiver)) sites.push(node);
    }
    if (ts.isIdentifier(node) && isReference(node)) {
      const expression = climb(node);
      let allowed = true;
      if (bullBindings.has(node.text)) {
        allowed = ts.isNewExpression(node.parent) && node.parent.expression === node;
      } else if (factoryBindings.has(node.text)) {
        const call = calledAs(expression);
        allowed = Boolean(call && ts.isExpressionStatement(call.parent));
      } else if (tracked.has(node.text)) {
        const declaration = bindingOf(node);
        if (getters.has(declaration)) {
          const call = calledAs(expression);
          allowed = Boolean(call && ((memberOf(call) && memberAllowed(memberOf(call))) || ts.isExpressionStatement(call.parent)));
        } else if (loopVars.has(declaration)) {
          allowed = Boolean(memberOf(expression) && memberAllowed(memberOf(expression))) || truthiness(expression);
        } else if (queueVars.has(declaration)) {
          allowed = queueUse(expression, declaration);
        }
      }
      if (!allowed) sites.push(node);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return sites.map(node => ({
    code: 'UNCLASSIFIED_QUEUE_SITE', service: serviceOf(context.file.path), queue: null, operation: 'escape',
    ...evidence(source, node),
  }));
}

function scanEvents(files, policy = {}) {
  const parsed = parseRoutePolicy(files);
  const eventRoutes = policy.eventRoutes || parsed.eventRoutes;
  const dedicatedEvents = policy.dedicatedEvents || parsed.dedicatedEvents;
  const unconsumedEvents = new Set(policy.unconsumedEvents || parsed.unconsumedEvents);
  const internalWorkQueues = policy.internalWorkQueues || [];
  const filePaths = new Set(files.map(file => file.path));
  const exported = exportedStringConstants(files);
  const contexts = files.map(file => prepareContext(file, filePaths, exported));
  const tamperedAnywhere = contexts.some(context => builtinsTampered(context.source));
  for (const context of contexts) programTamper.set(context.source, tamperedAnywhere);
  for (const context of contexts) collectQueues(context);
  const records = contexts.flatMap(context => context.records);
  // Transport identity comes from routes.ts (plus finite dispatcher fanout found below), never from a job name.
  const knownTransports = new Set([
    ...Object.values(eventRoutes).map(consumer => `karmyq-events-${consumer}`),
    ...Object.values(dedicatedEvents).map(definition => definition.queue),
  ]);

  const published = [];
  const subscribed = [];
  const dynamic = [];
  const queueNameLiterals = [];
  const foreignConsumerQueues = [];
  const unclassifiedQueueSites = contexts.flatMap(collectEscapes);
  const registered = {};
  const intercepted = new Set();
  const unresolvedPublishes = [];

  for (const context of contexts) {
    const filePath = context.file.path;
    const service = serviceOf(filePath);
    let hardcoded = false;
    const visit = node => {
      const publishForm = unresolvedPublishForm(node, context);
      if (publishForm) unresolvedPublishes.push({ path: filePath, form: publishForm, ...evidence(context.source, node) });
      if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && node.text.startsWith('karmyq-events')) hardcoded = true;
      if (ts.isTemplateExpression(node) && node.head.text.startsWith('karmyq-events')) hardcoded = true;

      if (ts.isCallExpression(node)) {
        const call = node;
        const callee = call.expression;
        const at = evidence(context.source, call);
        if (isRecognizedPublishCall(call, context)) {
          const name = call.arguments[0] && staticString(call.arguments[0], context);
          if (name) published.push({ service, path: filePath, name, via: 'router', transport: null, evidence: at });
          else dynamic.push(filePath);
        }
        if (boundTo(context.queueNameBindings, callee) || boundTo(context.consumerFactoryBindings, callee)) {
          const consumer = call.arguments[0] && staticString(call.arguments[0], context);
          if (consumer && `${consumer}-service` !== service) foreignConsumerQueues.push({ consumer, path: filePath, evidence: at });
        }
        if (boundTo(context.registerBindings, callee)) {
          const name = call.arguments[0] && staticString(call.arguments[0], context);
          if (name) {
            (registered[service] ??= []).push(name);
            subscribed.push({ service, name, transport: `karmyq-events-${service.replace(/-service$/, '')}`, path: filePath, evidence: at });
          }
        }
        if (ts.isPropertyAccessExpression(callee) && (callee.name.text === 'add' || callee.name.text === 'process')) {
          const operation = callee.name.text;
          const records = recordsForOperation(call, context);
          const name = call.arguments[0] && staticString(call.arguments[0], context);
          for (const record of records) {
            const safeAdapter = !name && ((operation === 'process' && isConsumerAdapterEvent(call, context)) ||
              (operation === 'add' && isPublisherAdapterEvent(call, context)));
            record.operations.push({ operation, name, evidence: at, safeAdapter });
            if (name) {
              if (operation === 'add') {
                published.push({ service, path: filePath, name, via: 'direct', transport: record.name, evidence: at });
              } else {
                const targets = fanoutTargets(call.arguments[1], name, context, record);
                if (targets.length) {
                  record.dispatcher = true;
                  // Only a resolved target name is transport evidence; an unresolved target stays unclassified.
                  for (const target of targets) if (target.name) knownTransports.add(target.name);
                } else subscribed.push({ service, name, transport: record.name, path: filePath, evidence: at });
              }
            }
          }
        }
      }

      if (filePath === INTERCEPTOR && ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken &&
        ts.isIdentifier(node.left) && node.left.text === 'type' && ts.isStringLiteral(node.right)) intercepted.add(node.right.text);
      ts.forEachChild(node, visit);
    };
    visit(context.source);
    if (hardcoded && filePath !== 'packages/shared/events/routes.ts') queueNameLiterals.push(filePath);
  }

  for (const record of records) {
    record.eventTransport = record.eventTransport || record.dynamicRouted || knownTransports.has(record.name);
    for (const operation of record.operations) {
      if ((operation.name && !record.eventTransport) || (!operation.name && record.eventTransport && !operation.safeAdapter)) {
        unclassifiedQueueSites.push({
          code: 'UNCLASSIFIED_QUEUE_SITE', service: record.service, queue: record.name,
          operation: operation.operation, ...operation.evidence,
        });
      }
    }
  }

  const internalQueues = [];
  const internalQueueViolations = [];
  const declarations = new Set();
  for (const declaration of internalWorkQueues) {
    declarations.add(`${declaration.service}\0${declaration.name}`);
    const matching = records.filter(record => record.name === declaration.name);
    const hasTransport = matching.some(record => record.eventTransport);
    const foreign = matching.filter(record => record.service !== declaration.service);
    const producers = matching.filter(record => record.service === declaration.service)
      .flatMap(record => record.operations.filter(operation => operation.operation === 'add' && !operation.name).map(operation => operation.evidence));
    const consumers = matching.filter(record => record.service === declaration.service)
      .flatMap(record => record.operations.filter(operation => operation.operation === 'process' && !operation.name).map(operation => operation.evidence));
    if (!matching.length) internalQueueViolations.push(`stale internal queue ${declaration.name} declared for ${declaration.service}`);
    if (hasTransport) internalQueueViolations.push(`internal queue ${declaration.name} overlaps event transport`);
    if (foreign.length) internalQueueViolations.push(`internal queue ${declaration.name} has cross-service sites`);
    if (!producers.length || !consumers.length) internalQueueViolations.push(`internal queue ${declaration.name} lacks same-service producer/consumer census`);
    if (matching.length && !hasTransport && !foreign.length && producers.length && consumers.length) {
      internalQueues.push({
        name: declaration.name,
        service: declaration.service,
        constructors: matching.map(record => record.constructorEvidence),
        producers,
        consumers,
      });
    }
  }

  for (const record of records) {
    const declaration = record.name && internalWorkQueues.find(item => item.name === record.name);
    const validInternal = declaration && internalQueues.some(item => item.name === record.name && item.service === record.service);
    if (validInternal) continue;
    if (record.eventTransport) {
      if (declaration) {
        unclassifiedQueueSites.push({ code: 'UNCLASSIFIED_QUEUE_SITE', service: record.service, queue: record.name,
          operation: 'internal-declaration', ...record.constructorEvidence });
      }
      continue;
    }
    if (!record.dynamicRouted) {
      unclassifiedQueueSites.push({ code: 'UNCLASSIFIED_QUEUE_SITE', service: record.service, queue: record.name,
        operation: 'constructor', ...record.constructorEvidence });
    }
    if (declaration && record.service !== declaration.service) {
      for (const operation of record.operations) {
        unclassifiedQueueSites.push({ code: 'UNCLASSIFIED_QUEUE_SITE', service: record.service, queue: record.name,
          operation: operation.operation, ...operation.evidence });
      }
    } else if (!declaration) {
      for (const operation of record.operations.filter(item => !item.name)) {
        unclassifiedQueueSites.push({ code: 'UNCLASSIFIED_QUEUE_SITE', service: record.service, queue: record.name,
          operation: operation.operation, ...operation.evidence });
      }
    }
  }

  const uniqueSites = Array.from(new Map(unclassifiedQueueSites.map(site => [
    [site.path, site.line, site.operation, site.queue].join('\0'), site,
  ])).values());
  for (const regs of Object.values(registered)) regs.sort();
  const observations = [...published, ...subscribed];
  const names = Array.from(new Set(observations.map(observation => observation.name))).sort();
  const classifications = names.flatMap(name => {
    let kind;
    let consumers;
    if (hasOwn(eventRoutes, name)) {
      kind = 'routed';
      consumers = [eventRoutes[name]];
    } else if (hasOwn(dedicatedEvents, name)) {
      kind = 'dedicated';
      consumers = [...dedicatedEvents[name].consumers].sort();
    } else if (unconsumedEvents.has(name)) {
      kind = 'dropped';
      consumers = [];
    } else {
      return [];
    }
    return [{
      name,
      kind,
      consumers,
      evidence: observations.filter(observation => observation.name === name).map(observation => observation.evidence),
    }];
  });

  return {
    published,
    subscribed,
    classifications,
    dynamic: Array.from(new Set(dynamic)),
    queueNameLiterals,
    foreignConsumerQueues,
    registered,
    intercepted,
    unresolvedPublishes: Array.from(new Map(unresolvedPublishes.map(site => [
      [site.path, site.line, site.form].join('\0'), site,
    ])).values()),
    internalQueues,
    internalQueueViolations,
    unclassifiedQueueSites: uniqueSites,
    coverage: {
      files: files.length,
      queueConstructors: records.length,
      queueOperations: records.reduce((sum, record) => sum + record.operations.length, 0),
      unresolvedQueueSites: uniqueSites.length,
    },
  };
}

module.exports = { INTERCEPTOR, parseRoutePolicy, scanEvents, serviceOf };
