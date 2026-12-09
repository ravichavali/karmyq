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
    functionReturns: new Map(),
    records: [],
  };

  const visit = node => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const specifier = node.moduleSpecifier.text;
      const clause = node.importClause;
      if (specifier === 'bull' && clause) {
        if (clause.name) context.bullBindings.add(clause.name.text);
        if (clause.namedBindings && ts.isNamespaceImport(clause.namedBindings)) context.bullBindings.add(clause.namedBindings.name.text);
      }
      if (clause && clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
        for (const element of clause.namedBindings.elements) {
          const imported = element.propertyName ? element.propertyName.text : element.name.text;
          const local = element.name.text;
          if (imported === 'publishEvent' && /(?:^|\/)publisher$/.test(specifier)) context.publishBindings.add(local);
          if (imported === 'createPublisher' && specifier === '@karmyq/shared') context.sharedPublisherBindings.add(local);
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

function assignedQueueVariable(node) {
  if (ts.isVariableDeclaration(node.parent) && ts.isIdentifier(node.parent.name)) return node.parent.name.text;
  if (ts.isBinaryExpression(node.parent) && node.parent.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isIdentifier(node.parent.left)) {
    return node.parent.left.text;
  }
  let current = node.parent;
  while (current && !ts.isVariableDeclaration(current)) current = current.parent;
  if (current && ts.isIdentifier(current.name) && current.initializer && ts.isCallExpression(unwrap(current.initializer))) {
    return current.name.text;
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
      const variable = assignedQueueVariable(node);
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

function queueRecordsForReceiver(receiver, context) {
  if (ts.isIdentifier(receiver)) return context.queueVars.get(receiver.text) || [];
  if (ts.isCallExpression(receiver) && ts.isIdentifier(receiver.expression)) {
    const returned = context.functionReturns.get(receiver.expression.text);
    return returned ? context.queueVars.get(returned) || [] : [];
  }
  if ((ts.isArrowFunction(receiver) || ts.isFunctionExpression(receiver))) return [];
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

function recordsForOperation(call, context) {
  const property = call.expression;
  const direct = queueRecordsForReceiver(property.expression, context);
  if (direct.length) return direct;
  let current = call.parent;
  while (current) {
    if ((ts.isArrowFunction(current) || ts.isFunctionExpression(current)) && current.parameters.length === 1 &&
      ts.isIdentifier(current.parameters[0].name) && ts.isIdentifier(property.expression) &&
      current.parameters[0].name.text === property.expression.text && current.parent && ts.isCallExpression(current.parent)) {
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
  const unclassifiedQueueSites = [];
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
                  for (const target of targets) {
                    target.eventTransport = true;
                    knownTransports.add(target.name);
                  }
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
