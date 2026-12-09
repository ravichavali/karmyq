'use strict';

const path = require('path');
const ts = require('typescript');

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
    const error = new Error(`KG_EVENT_SOURCE_INVALID ${file.path}:${line}`);
    error.code = 'KG_EVENT_SOURCE_INVALID';
    throw error;
  }
  return source;
}

function unwrap(expression) {
  let current = expression;
  for (;;) {
    if (ts.isParenthesizedExpression(current) || ts.isAsExpression(current) || ts.isSatisfiesExpression(current)) {
      current = current.expression;
    } else if (ts.isCallExpression(current) && ts.isPropertyAccessExpression(current.expression) === false &&
      ts.isIdentifier(current.expression) && current.expression.text === 'Object' && current.arguments.length === 1) {
      current = current.arguments[0];
    } else if (ts.isCallExpression(current) && ts.isPropertyAccessExpression(current.expression) &&
      current.expression.name.text === 'freeze' && current.arguments.length === 1) {
      current = current.arguments[0];
    } else {
      return current;
    }
  }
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
      const initial = unwrap(node.initializer);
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
    bullBindings: new Set(),
    publishBindings: new Set(),
    sharedPublisherBindings: new Set(),
    sharedConsumerBindings: new Set(),
    eventsForBindings: new Set(),
    publisherReceivers: new Set(),
    registerBindings: new Set(),
    constants: new Map(),
    constantExpressions: new Map(),
    arrays: new Map(),
    queueVars: new Map(),
    arrayVars: new Set(),
    functionReturns: new Map(),
    // Bull evidence: the file can construct or receive a queue, so every add/process in it must resolve.
    bullEvidence: false,
    factoryBindings: new Set(),
    unsupportedBull: [],
    records: [],
  };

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
          if (imported === 'publishEvent' && /(?:^|\/)publisher$/.test(specifier)) context.publishBindings.add(local);
          if (imported === 'createPublisher' && specifier === '@karmyq/shared') context.sharedPublisherBindings.add(local);
          if (imported === 'startConsumerQueue' && specifier === '@karmyq/shared') {
            context.factoryBindings.add(local);
            context.bullEvidence = true;
          }
          if ((imported === 'consumerQueueName' && (specifier === '@karmyq/shared' || /(?:^|\/)routes$/.test(specifier))) ||
            (imported === 'startConsumerQueue' && specifier === '@karmyq/shared')) {
            context.sharedConsumerBindings.add(local);
          }
          if (imported === 'eventsFor' && (specifier === '@karmyq/shared' || /(?:^|\/)routes$/.test(specifier))) {
            context.eventsForBindings.add(local);
          }
          if (/^[A-Z][A-Z0-9_]*$/.test(imported)) {
            const resolved = resolveModule(file.path, specifier, filePaths);
            if (resolved) context.constants.set(local, { module: resolved, name: imported });
          }
        }
      }
    }
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
      const name = node.name.text;
      if (node.initializer) {
        context.constantExpressions.set(name, node.initializer);
        const initial = unwrap(node.initializer);
        if (ts.isStringLiteral(initial) || ts.isNoSubstitutionTemplateLiteral(initial)) context.constants.set(name, initial.text);
        if (ts.isArrayLiteralExpression(initial) && initial.elements.every(element => ts.isStringLiteral(unwrap(element)))) {
          context.arrays.set(name, initial.elements.map(element => unwrap(element).text));
        }
        if (ts.isCallExpression(initial) && ts.isIdentifier(initial.expression) && context.sharedPublisherBindings.has(initial.expression.text)) {
          context.publisherReceivers.add(name);
        }
        if ((ts.isArrowFunction(initial) || ts.isFunctionExpression(initial)) && name === 'register') context.registerBindings.add(name);
      }
    }
    if (ts.isFunctionDeclaration(node) && node.name && node.name.text === 'register') context.registerBindings.add(node.name.text);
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

  for (const [name, target] of Array.from(context.constants.entries())) {
    if (typeof target !== 'string') {
      const constants = exportedConstants.get(target.module);
      if (constants && constants.has(target.name)) context.constants.set(name, constants.get(target.name));
    }
  }
  return context;
}

function exportedStringConstants(files) {
  const result = new Map();
  for (const file of files) {
    const source = parseSource(file);
    const constants = new Map();
    const visit = node => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
        const initial = unwrap(node.initializer);
        if (ts.isStringLiteral(initial) || ts.isNoSubstitutionTemplateLiteral(initial)) constants.set(node.name.text, initial.text);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    result.set(file.path, constants);
  }
  return result;
}

function staticString(expression, context, bindings = {}) {
  if (!expression) return null;
  const initial = unwrap(expression);
  if (ts.isStringLiteral(initial) || ts.isNoSubstitutionTemplateLiteral(initial)) return initial.text;
  if (ts.isIdentifier(initial)) {
    if (hasOwn(bindings, initial.text)) return bindings[initial.text];
    return context.constants.get(initial.text) || null;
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
  if (ts.isCallExpression(initial) && ts.isIdentifier(initial.expression) && context.sharedConsumerBindings.has(initial.expression.text) && initial.expression.text !== 'startConsumerQueue') {
    const consumer = initial.arguments[0] && staticString(initial.arguments[0], context, bindings);
    return consumer ? `karmyq-events-${consumer}` : null;
  }
  return null;
}

function isRoutedExpression(expression, context, seen = new Set()) {
  if (!expression) return false;
  const initial = unwrap(expression);
  if (ts.isCallExpression(initial) && ts.isIdentifier(initial.expression) &&
    initial.expression.text === 'consumerQueueName' && context.sharedConsumerBindings.has(initial.expression.text)) return true;
  if (ts.isIdentifier(initial) && context.constantExpressions.has(initial.text) && !seen.has(initial.text)) {
    seen.add(initial.text);
    return isRoutedExpression(context.constantExpressions.get(initial.text), context, seen);
  }
  return false;
}

function isConsumerAdapterEvent(call, context) {
  if (context.file.path !== CONSUMER_ADAPTER || !call.arguments[0]) return false;
  const event = unwrap(call.arguments[0]);
  if (!ts.isIdentifier(event)) return false;
  let current = call.parent;
  while (current && !ts.isFunctionLike(current)) {
    if (ts.isForOfStatement(current) && ts.isVariableDeclarationList(current.initializer) &&
      current.initializer.declarations.length === 1 && ts.isIdentifier(current.initializer.declarations[0].name) &&
      current.initializer.declarations[0].name.text === event.text && ts.isIdentifier(current.expression)) {
      const expression = context.constantExpressions.get(current.expression.text);
      const initial = expression && unwrap(expression);
      return Boolean(initial && ts.isCallExpression(initial) && ts.isIdentifier(initial.expression) &&
        context.eventsForBindings.has(initial.expression.text));
    }
    current = current.parent;
  }
  return false;
}

function isPublisherAdapterEvent(call, context) {
  if (context.file.path !== PUBLISHER_ADAPTER || !call.arguments[0]) return false;
  const event = unwrap(call.arguments[0]);
  const receiver = unwrap(call.expression.expression);
  if (!ts.isIdentifier(event) || !ts.isCallExpression(receiver) || !ts.isIdentifier(receiver.expression) ||
    receiver.expression.text !== 'queueFor' || !receiver.arguments[0] || !ts.isIdentifier(receiver.arguments[0])) return false;
  const consumer = context.constantExpressions.get(receiver.arguments[0].text);
  if (!consumer) return false;
  let guarded = false;
  const checkGuard = node => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'hasOwn' &&
      node.arguments.length === 2 && ts.isIdentifier(node.arguments[0]) && node.arguments[0].text === 'EVENT_ROUTES' &&
      ts.isIdentifier(node.arguments[1]) && node.arguments[1].text === event.text) guarded = true;
    ts.forEachChild(node, checkGuard);
  };
  checkGuard(consumer);
  if (!guarded) return false;
  let current = call.parent;
  while (current && !ts.isFunctionLike(current)) current = current.parent;
  return Boolean(current && ts.isFunctionDeclaration(current) && current.name && current.name.text === 'publishEvent' &&
    current.parameters.length > 0 && ts.isIdentifier(current.parameters[0].name) && current.parameters[0].name.text === event.text);
}

function templateBindings(node, context) {
  let current = node.parent;
  while (current) {
    if ((ts.isArrowFunction(current) || ts.isFunctionExpression(current)) && current.parameters.length === 1 &&
      ts.isIdentifier(current.parameters[0].name) && current.parent && ts.isCallExpression(current.parent) &&
      ts.isPropertyAccessExpression(current.parent.expression) && current.parent.expression.name.text === 'map' &&
      ts.isIdentifier(current.parent.expression.expression)) {
      const sourceName = current.parent.expression.expression.text;
      if (context.arrays.has(sourceName)) return { parameter: current.parameters[0].name.text, values: context.arrays.get(sourceName) };
    }
    current = current.parent;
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

// The identifier an expression is bound to by `const x = e` or `x = e`, if any.
function boundName(expression) {
  const parent = expression.parent;
  if (ts.isVariableDeclaration(parent) && parent.initializer === expression && ts.isIdentifier(parent.name)) return parent.name.text;
  if (ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken && parent.right === expression &&
    ts.isIdentifier(parent.left)) return parent.left.text;
  return null;
}

// `array` marks a queue held inside a call result (e.g. `NAMES.map(n => new Queue(n))`), not bound directly.
function assignedQueueVariable(node) {
  const direct = boundName(climb(node));
  if (direct) return { name: direct, array: false };
  let current = node.parent;
  while (current && !ts.isVariableDeclaration(current)) current = current.parent;
  if (current && ts.isIdentifier(current.name) && current.initializer && ts.isCallExpression(unwrap(current.initializer))) {
    return { name: current.name.text, array: true };
  }
  return null;
}

function collectQueues(context) {
  const addRecord = (variable, name, node, dynamicRouted = false) => {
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
    if (variable) {
      const existing = context.queueVars.get(variable) || [];
      existing.push(record);
      context.queueVars.set(variable, existing);
    }
  };

  const visit = node => {
    if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && context.bullBindings.has(node.expression.text)) {
      const assigned = assignedQueueVariable(node);
      const variable = assigned && assigned.name;
      if (assigned && assigned.array) context.arrayVars.add(variable);
      const binding = templateBindings(node, context);
      if (binding) {
        for (const value of binding.values) {
          addRecord(variable, staticString(node.arguments[0], context, { [binding.parameter]: value }), node);
        }
      } else {
        addRecord(variable, staticString(node.arguments[0], context), node, isRoutedExpression(node.arguments[0], context));
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(context.source);

  const returns = node => {
    if ((ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)) && node.name && ts.isIdentifier(node.name) && node.body) {
      const returned = new Set();
      const find = child => {
        if (ts.isReturnStatement(child) && child.expression && ts.isIdentifier(child.expression)) returned.add(child.expression.text);
        ts.forEachChild(child, find);
      };
      find(node.body);
      if (returned.size === 1) context.functionReturns.set(node.name.text, Array.from(returned)[0]);
    }
    ts.forEachChild(node, returns);
  };
  returns(context.source);
}

function queueRecordsForReceiver(expression, context) {
  const receiver = stripValue(expression);
  if (ts.isIdentifier(receiver)) return context.queueVars.get(receiver.text) || [];
  if (ts.isCallExpression(receiver) && ts.isIdentifier(receiver.expression)) {
    const returned = context.functionReturns.get(receiver.expression.text);
    return returned ? context.queueVars.get(returned) || [] : [];
  }
  return [];
}

function receiverMapBinding(call, context) {
  if (!ts.isPropertyAccessExpression(call.expression) || call.expression.name.text !== 'map') return null;
  const receiver = call.expression.expression;
  if (!ts.isIdentifier(receiver)) return null;
  const records = context.queueVars.get(receiver.text);
  const callback = call.arguments[0];
  if (!records || !callback || (!ts.isArrowFunction(callback) && !ts.isFunctionExpression(callback)) || callback.parameters.length !== 1 ||
    !ts.isIdentifier(callback.parameters[0].name)) return null;
  return { parameter: callback.parameters[0].name.text, records };
}

// `for (const x of q)` or `for (const x of [q, ...queues])`: every element must be a known queue, else null.
function forOfRecords(statement, context) {
  const list = statement.initializer;
  if (!ts.isVariableDeclarationList(list) || list.declarations.length !== 1 || !ts.isIdentifier(list.declarations[0].name)) return null;
  const iterable = unwrap(statement.expression);
  const elements = ts.isArrayLiteralExpression(iterable) ? iterable.elements : [iterable];
  const records = [];
  for (const element of elements) {
    const item = ts.isSpreadElement(element) ? unwrap(element.expression) : unwrap(element);
    const found = ts.isIdentifier(item) ? context.queueVars.get(item.text) || [] : [];
    if (!found.length) return null;
    records.push(...found);
  }
  return { name: list.declarations[0].name.text, records };
}

function recordsForOperation(call, context) {
  const receiver = stripValue(call.expression.expression);
  const direct = queueRecordsForReceiver(receiver, context);
  if (direct.length) return direct;
  let current = call.parent;
  while (current) {
    if (ts.isForOfStatement(current) && ts.isIdentifier(receiver)) {
      const loop = forOfRecords(current, context);
      if (loop && loop.name === receiver.text) return loop.records;
    }
    if ((ts.isArrowFunction(current) || ts.isFunctionExpression(current)) && current.parameters.length === 1 &&
      ts.isIdentifier(current.parameters[0].name) && ts.isIdentifier(receiver) &&
      current.parameters[0].name.text === receiver.text && current.parent && ts.isCallExpression(current.parent)) {
      const binding = receiverMapBinding(current.parent, context);
      if (binding) return binding.records;
    }
    current = current.parent;
  }
  return [];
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
  ts.isImportEqualsDeclaration, ts.isImportSpecifier, ts.isEnumDeclaration];
const VALUE_ASSIGNMENTS = new Set([ts.SyntaxKind.EqualsToken, ts.SyntaxKind.QuestionQuestionEqualsToken,
  ts.SyntaxKind.BarBarEqualsToken, ts.SyntaxKind.AmpersandAmpersandEqualsToken]);
const REFLECTIVE_OBJECT_WRITES = new Set(['assign', 'defineProperties', 'defineProperty', 'setPrototypeOf']);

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

// The values written to every node `matches` selects: the assigned expression, or null for a destructuring or loop
// write whose value cannot be followed. Compound arithmetic assignments write numbers or strings and are skipped.
function writesTo(source, matches) {
  const values = [];
  const visit = node => {
    if (matches(node)) {
      const target = climb(node);
      let current = target;
      while (ts.isArrayLiteralExpression(current.parent) || ts.isObjectLiteralExpression(current.parent) ||
        ts.isSpreadElement(current.parent) || ts.isSpreadAssignment(current.parent) || ts.isParenthesizedExpression(current.parent) ||
        (ts.isPropertyAssignment(current.parent) && current.parent.initializer === current) ||
        (ts.isShorthandPropertyAssignment(current.parent) && current.parent.name === current)) current = current.parent;
      const parent = current.parent;
      if (isAssignment(parent) && parent.left === current) {
        if (current !== target) values.push(null);
        else if (VALUE_ASSIGNMENTS.has(parent.operatorToken.kind)) values.push(parent.right);
      } else if ((ts.isForOfStatement(parent) || ts.isForInStatement(parent)) && parent.initializer === current) values.push(null);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return values;
}

// A computed key's string value, or null when it is not a resolved string (an unresolved import stays dynamic).
function literalKey(expression, context) {
  const key = staticString(expression, context);
  return typeof key === 'string' ? key : null;
}

function hasReflectiveWrite(source) {
  let found = false;
  const visit = node => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && ts.isIdentifier(node.expression.expression) &&
      (node.expression.expression.text === 'Reflect' ||
        (node.expression.expression.text === 'Object' && REFLECTIVE_OBJECT_WRITES.has(node.expression.name.text)))) found = true;
    if (!found) ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

// True when a value can be shown never to be a Bull queue: a literal, a non-Bull `new X()`, or a variable or class field
// whose every declaration and write is itself provable. A queue can only enter such a place through a position
// collectEscapes already reports. `seen` makes the proof a greatest fixpoint over mutually assigned names.
function provablyNotQueue(expression, context, seen = new Set()) {
  const value = stripValue(expression);
  if (ts.isArrayLiteralExpression(value) || ts.isObjectLiteralExpression(value) || ts.isStringLiteralLike(value) ||
    ts.isTemplateExpression(value) || ts.isNumericLiteral(value) || ts.isRegularExpressionLiteral(value)) return true;
  if (ts.isNewExpression(value)) return ts.isIdentifier(value.expression) && !context.bullBindings.has(value.expression.text);
  if (ts.isIdentifier(value)) return provableVariable(value.text, context, seen);
  if (value.kind === ts.SyntaxKind.ThisKeyword) return Boolean(instanceClassOf(value));
  if (ts.isPropertyAccessExpression(value) && value.expression.kind === ts.SyntaxKind.ThisKeyword) {
    return provableField(value, context, seen);
  }
  return false;
}

// The class whose instance `this` is at `node`: an instance member of a class without `extends`, reached through arrow
// functions only (`this` changes meaning at any other function boundary). A subclass of Bull is already an escape.
function instanceClassOf(node) {
  let member = node.parent;
  while (member && !(member.parent && ts.isClassLike(member.parent) && ts.isClassElement(member))) {
    if ((ts.isFunctionLike(member) && !ts.isArrowFunction(member)) || ts.isSourceFile(member)) return null;
    member = member.parent;
  }
  if (!member || ts.isClassStaticBlockDeclaration(member) || hasModifier(member, ts.SyntaxKind.StaticKeyword)) return null;
  const owner = member.parent;
  return (owner.heritageClauses || []).some(clause => clause.token === ts.SyntaxKind.ExtendsKeyword) ? null : owner;
}

// Every binding of the name is a plain `let`/`const`/`var` with a provable initializer (or none), and every write is provable.
function provableVariable(name, context, seen) {
  const key = `variable:${name}`;
  if (seen.has(key)) return true;
  seen.add(key);
  const declarations = declarationsOf(name, context.source);
  return declarations.length > 0 && declarations.every(node => ts.isVariableDeclaration(node) && (node.initializer
    ? provablyNotQueue(node.initializer, context, seen)
    : ts.isVariableDeclarationList(node.parent) && ts.isVariableStatement(node.parent.parent))) &&
    writesTo(context.source, node => ts.isIdentifier(node) && node.text === name)
      .every(written => written !== null && provablyNotQueue(written, context, seen));
}

// `this.x` on an instance of a class (instanceClassOf) where every member named x is a field with a provable initializer
// (or none) and every write anywhere in the file to a member named x is provable.
function provableField(access, context, seen) {
  const name = access.name.text;
  const owner = instanceClassOf(access.expression);
  if (!owner) return false;
  const key = `field:${owner.pos}:${name}`;
  if (seen.has(key)) return true;
  seen.add(key);
  if (owner.members.some(element => element.name && ts.isComputedPropertyName(element.name))) return false;
  const parameterProperty = owner.members.some(element => ts.isConstructorDeclaration(element) &&
    element.parameters.some(parameter => ts.isIdentifier(parameter.name) && parameter.name.text === name &&
      (ts.getModifiers(parameter) || []).length > 0));
  const named = owner.members.filter(element => element.name && element.name.text === name);
  if (parameterProperty || !named.length || !named.every(element => ts.isPropertyDeclaration(element) &&
    !hasModifier(element, ts.SyntaxKind.StaticKeyword) &&
    (!element.initializer || provablyNotQueue(element.initializer, context, seen)))) return false;
  if (hasReflectiveWrite(context.source)) return false;
  const writes = writesTo(context.source, node => (ts.isPropertyAccessExpression(node) && node.name.text === name) ||
    (ts.isElementAccessExpression(node) && !ts.isNumericLiteral(stripValue(node.argumentExpression)) &&
      [name, null].includes(literalKey(node.argumentExpression, context))));
  return writes.every(written => written !== null && provablyNotQueue(written, context, seen));
}
const singleParamCallback = fn => Boolean(fn && (ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) &&
  fn.parameters.length === 1 && ts.isIdentifier(fn.parameters[0].name));

// Closed world for Bull values (N1): a queue may only be constructed, bound, returned, tested, iterated or used as
// the receiver of a reviewed member, where every operation stays visible to this scanner. Any other position is an
// `escape` site, so an alias, argument, export, container or unextracted member can never hide an operation from S133.
// In a file that can hold a queue, every access that can reach an operation (`.add`, `['add']`, `{ add }`, an invoked
// dynamic key) must resolve to a known queue or a receiver provably not a queue.
function collectEscapes(context) {
  const { source, queueVars, arrayVars, functionReturns, bullBindings, factoryBindings } = context;
  const exported = new Set();
  for (const statement of source.statements) {
    if (!isExported(statement)) continue;
    if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) if (ts.isIdentifier(declaration.name)) exported.add(declaration.name.text);
    } else if (statement.name && ts.isIdentifier(statement.name)) exported.add(statement.name.text);
  }
  const getters = new Set(Array.from(functionReturns).filter(([, returned]) => queueVars.has(returned)).map(([name]) => name));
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
    let fn = expression.parent;
    while (fn && !ts.isFunctionLike(fn)) fn = fn.parent;
    return Boolean(fn && ts.isFunctionDeclaration(fn) && fn.name && getters.has(fn.name.text) &&
      (!isExported(fn) || (context.file.path === CONSUMER_ADAPTER && fn.name.text === 'startConsumerQueue')));
  };
  // A Map that only caches queues: its one binding is a non-exported `const m = new Map()` over the global Map, and every
  // use is `m.set(k, queue)` or `queue = m.get(k)`. A lookalike with its own `set` (an object, an import) is not a cache.
  const cacheOnly = name => {
    const declarations = declarationsOf(name, source);
    const declaration = declarations.length === 1 ? declarations[0] : null;
    const value = declaration && ts.isVariableDeclaration(declaration) && declaration.initializer && stripValue(declaration.initializer);
    if (exported.has(name) || !value || !(ts.getCombinedNodeFlags(declaration) & ts.NodeFlags.Const) ||
      !ts.isNewExpression(value) || !ts.isIdentifier(value.expression) || value.expression.text !== 'Map' ||
      declarationsOf('Map', source).length) return false;
    let safe = true;
    const visit = node => {
      if (ts.isIdentifier(node) && node.text === name && isReference(node)) {
        const member = memberOf(node);
        const call = member && member.parent;
        const writes = member && member.name.text === 'set' && ts.isCallExpression(call) && call.arguments[1] &&
          ts.isIdentifier(unwrap(call.arguments[1])) && queueVars.has(unwrap(call.arguments[1]).text);
        const reads = member && member.name.text === 'get' && ts.isCallExpression(call) && queueVars.has(boundName(climb(call)));
        if (!writes && !reads) safe = false;
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    return safe;
  };
  const cacheWrite = expression => {
    const call = expression.parent;
    return ts.isCallExpression(call) && call.arguments[1] === expression && ts.isPropertyAccessExpression(call.expression) &&
      call.expression.name.text === 'set' && ts.isIdentifier(call.expression.expression) && cacheOnly(call.expression.expression.text);
  };
  const queueUse = (expression, name) => {
    const member = memberOf(expression);
    if (member) {
      if (!arrayVars.has(name)) return memberAllowed(member);
      return member.name.text === 'map' && ts.isCallExpression(member.parent) && member.parent.expression === member &&
        singleParamCallback(member.parent.arguments[0]);
    }
    if (truthiness(expression) || forOfIterable(expression)) return true;
    if (ts.isReturnStatement(expression.parent)) return returnsFromGetter(expression);
    return cacheWrite(expression);
  };
  const constructionUse = node => {
    const expression = climb(node);
    const name = boundName(expression);
    if (name) return !exported.has(name);
    if (ts.isExpressionStatement(expression.parent)) return true;
    let fn = null;
    if (ts.isArrowFunction(expression.parent) && expression.parent.body === expression) fn = expression.parent;
    else if (ts.isReturnStatement(expression.parent)) {
      fn = expression.parent;
      while (fn && !ts.isFunctionLike(fn)) fn = fn.parent;
    }
    if (!fn || !(ts.isArrowFunction(fn) || ts.isFunctionExpression(fn))) return false;
    const call = fn.parent;
    if (!ts.isCallExpression(call) || call.arguments[0] !== fn || !ts.isPropertyAccessExpression(call.expression) ||
      call.expression.name.text !== 'map') return false;
    const arrayName = boundName(climb(call));
    return Boolean(arrayName && !exported.has(arrayName));
  };

  // Loop variables and `.map` callback parameters bound to queues are tracked within their own bodies.
  const scoped = [];
  const findScopes = node => {
    if (ts.isForOfStatement(node)) {
      const loop = forOfRecords(node, context);
      if (loop) scoped.push({ name: loop.name, scope: node.statement });
    }
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'map' &&
      ts.isIdentifier(node.expression.expression) && arrayVars.has(node.expression.expression.text) &&
      singleParamCallback(node.arguments[0])) {
      scoped.push({ name: node.arguments[0].parameters[0].name.text, scope: node.arguments[0].body });
    }
    ts.forEachChild(node, findScopes);
  };
  findScopes(source);
  const within = (node, scope) => {
    for (let current = node; current; current = current.parent) if (current === scope) return true;
    return false;
  };
  // A receiver the identifier rules below already police: a known queue, loop/map variable or getter call.
  const knownQueue = receiver => {
    const value = stripValue(receiver);
    if (ts.isIdentifier(value)) return queueVars.has(value.text) || scoped.some(item => item.name === value.text && within(value, item.scope));
    return ts.isCallExpression(value) && ts.isIdentifier(value.expression) && getters.has(value.expression.text);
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
      const name = node.text;
      const expression = climb(node);
      const loopBound = scoped.some(item => item.name === name && within(node, item.scope));
      let allowed = true;
      if (bullBindings.has(name)) {
        allowed = ts.isNewExpression(node.parent) && node.parent.expression === node;
      } else if (factoryBindings.has(name)) {
        const call = calledAs(expression);
        allowed = Boolean(call && ts.isExpressionStatement(call.parent));
      } else if (getters.has(name)) {
        const call = calledAs(expression);
        allowed = Boolean(call && ((memberOf(call) && memberAllowed(memberOf(call))) || ts.isExpressionStatement(call.parent)));
      } else if (loopBound) {
        allowed = Boolean(memberOf(expression) && memberAllowed(memberOf(expression))) || truthiness(expression);
      } else if (queueVars.has(name)) {
        allowed = queueUse(expression, name);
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

  for (const context of contexts) {
    const filePath = context.file.path;
    const service = serviceOf(filePath);
    let hardcoded = false;
    const visit = node => {
      if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && node.text.startsWith('karmyq-events')) hardcoded = true;
      if (ts.isTemplateExpression(node) && node.head.text.startsWith('karmyq-events')) hardcoded = true;

      if (ts.isCallExpression(node)) {
        const call = node;
        const callee = call.expression;
        const at = evidence(context.source, call);
        if (ts.isIdentifier(callee) && context.publishBindings.has(callee.text)) {
          const name = call.arguments[0] && staticString(call.arguments[0], context);
          if (name) published.push({ service, path: filePath, name, via: 'router', transport: null, evidence: at });
          else dynamic.push(filePath);
        }
        if (ts.isPropertyAccessExpression(callee) && callee.name.text === 'publishEvent' &&
          ts.isIdentifier(callee.expression) && context.publisherReceivers.has(callee.expression.text)) {
          const name = call.arguments[0] && staticString(call.arguments[0], context);
          if (name) published.push({ service, path: filePath, name, via: 'router', transport: null, evidence: at });
          else dynamic.push(filePath);
        }
        if (ts.isIdentifier(callee) && context.sharedConsumerBindings.has(callee.text)) {
          const consumer = call.arguments[0] && staticString(call.arguments[0], context);
          if (consumer && `${consumer}-service` !== service) foreignConsumerQueues.push({ consumer, path: filePath, evidence: at });
        }
        if (ts.isIdentifier(callee) && context.registerBindings.has(callee.text)) {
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
