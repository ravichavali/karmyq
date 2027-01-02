/**
 * Sprint 133 PR Q (ADR-101, BUG-060). The routing table in packages/shared/events/routes.ts is the
 * single source of truth; this gate holds the live service source and services/registry.json to it.
 * Every rule has a negative fixture below proving it can fail. Sprint 134 PR L removed the legacy
 * shared-queue handlers, so no service may name `karmyq-events` at all.
 */
import { DEDICATED_EVENTS, EVENT_CONSUMERS, EVENT_ROUTES, UNCONSUMED_EVENTS, eventsFor } from '@karmyq/shared';
import type { EventConsumer } from '@karmyq/shared';
import { read, ROOT } from './helpers/workspaces';

const { scanEvents } = require('../knowledge-graph/events');
const { isEventSource, listSources, readSource } = require('../knowledge-graph/io');
const { parseOntology } = require('../knowledge-graph/build');

type SourceFile = { path: string; text: string };
// A service's publisher module forwards its callers' names to the shared publisher (request-service also intercepts the
// dedicated ones). Its callers' literal names are scanned, so a dynamic name is allowed there and nowhere else.
const PUBLISHER_MODULE = /^services\/[^/]+\/src\/events\/publisher\.ts$/;

// The graph's own predicate, so this gate scans exactly the sources the graph does (including newline paths).
const eventSourcePaths = (paths: string[]): string[] => paths.filter((p: string) => isEventSource(p));
const loadServiceSources = (): SourceFile[] =>
  eventSourcePaths(listSources(ROOT)).map((path: string) => ({ path, text: readSource(ROOT, path) }));
const ontology = parseOntology(read('docs/ontology.yaml'));
const hasOwn = (o: object, key: string) => Object.prototype.hasOwnProperty.call(o, key); // 'constructor' in {} is true
// The events routed to a service; [] for a service that is not an EVENT_CONSUMERS entry.
const routedFor = (service: string): string[] => {
  const consumer = service.replace(/-service$/, '');
  return (EVENT_CONSUMERS as readonly string[]).includes(consumer) ? eventsFor(consumer as EventConsumer) : [];
};
type Scan = {
  published: Array<{ service: string; path: string; name: string; via: string }>;
  dynamic: string[];
  queueNameLiterals: string[];
  unresolvedPublishes: Array<{ path: string; line: number; form: string }>;
  foreignConsumerQueues: Array<{ consumer: string; path: string }>;
  registered: Record<string, string[]>;
  intercepted: Set<string>;
  subscribed: Array<{ service: string; name: string; transport: string }>;
  unclassifiedQueueSites: Array<{ path: string; line: number; operation: string }>;
  internalQueueViolations: string[];
  internalQueues: Array<{ name: string; service: string; constructors: Array<{ path: string; line: number }> }>;
};
type Policy = { internalWorkQueues: Array<{ name: string; service: string }> };
const scan = (files: SourceFile[], policy: Policy = ontology): Scan => scanEvents(files, {
  internalWorkQueues: policy.internalWorkQueues,
  eventRoutes: EVENT_ROUTES,
  dedicatedEvents: DEDICATED_EVENTS,
  unconsumedEvents: Array.from(UNCONSUMED_EVENTS),
});

function violations(files: SourceFile[], registry: any, policy: Policy = ontology): string[] {
  const out: string[] = [];
  const s = scan(files, policy);
  for (const p of s.published) {
    const dedicated = hasOwn(DEDICATED_EVENTS, p.name);
    if (p.via === 'direct' && !dedicated) out.push(`direct queue add of non-dedicated ${p.name} in ${p.path}`);
    if (p.via === 'router' && !hasOwn(EVENT_ROUTES, p.name) && !UNCONSUMED_EVENTS.has(p.name)) {
      if (!(dedicated && p.service === 'request-service' && s.intercepted.has(p.name))) out.push(`unclassified ${p.name} in ${p.path}`);
    }
  }
  for (const site of s.unclassifiedQueueSites) out.push(`UNCLASSIFIED_QUEUE_SITE ${site.operation} in ${site.path}:${site.line}`);
  for (const violation of s.internalQueueViolations) out.push(`UNCLASSIFIED_QUEUE_SITE ${violation}`);
  for (const name of s.intercepted) if (!hasOwn(DEDICATED_EVENTS, name)) out.push(`interceptor routes non-dedicated ${name}`);
  for (const path of s.dynamic) if (!PUBLISHER_MODULE.test(path)) out.push(`dynamic publishEvent name in ${path}`);
  // Fail closed: a publishEvent the scanner cannot attribute to the router could publish an unclassified name unseen.
  for (const site of s.unresolvedPublishes) out.push(`unresolved publishEvent ${site.form} in ${site.path}:${site.line}`);
  for (const path of s.queueNameLiterals) out.push(`hard-coded karmyq-events queue name in ${path}`);
  for (const { consumer, path } of s.foreignConsumerQueues) out.push(`${consumer} consumer queue opened in ${path}`);
  // Every consumer registers exactly its routes, and a service that is not a consumer registers nothing.
  for (const service of new Set([...Object.keys(s.registered), ...EVENT_CONSUMERS.map((c) => `${c}-service`)])) {
    const got = JSON.stringify(s.registered[service] ?? []);
    const want = JSON.stringify(routedFor(service));
    if (got !== want) out.push(`${service} registers ${got}, routes say ${want}`);
  }
  for (const [name, definition] of Object.entries<any>(DEDICATED_EVENTS)) {
    for (const consumer of definition.consumers) {
      const service = `${consumer}-service`;
      if (!s.subscribed.some(sub => sub.service === service && sub.name === name)) {
        out.push(`missing observed dedicated consumer ${name} in ${service}`);
      }
    }
  }
  for (const sub of s.subscribed) {
    if (hasOwn(DEDICATED_EVENTS, sub.name)) {
      const consumer = sub.service.replace(/-service$/, '');
      if (!DEDICATED_EVENTS[sub.name].consumers.includes(consumer)) {
        out.push(`undisclosed dedicated consumer ${sub.name} in ${sub.service}`);
      }
    }
  }
  for (const [service, def] of Object.entries<any>(registry.services)) {
    const pubs = [...new Set(s.published.filter((p) => p.service === service).map((p) => p.name))].sort();
    const subs = [...new Set(s.subscribed.filter(sub => sub.service === service).map(sub => sub.name))].sort();
    const want = { publishes: pubs, subscribes: subs };
    const have = { publishes: [...(def.events?.publishes ?? [])].sort(), subscribes: [...(def.events?.subscribes ?? [])].sort() };
    if (JSON.stringify(want) !== JSON.stringify(have)) out.push(`registry ${service}.events ${JSON.stringify(have)} != source ${JSON.stringify(want)}`);
  }
  return out;
}

const registry = JSON.parse(read('services/registry.json'));
const live = loadServiceSources(); // scanned once; every case below reuses it

describe('Sprint 133 PR Q: event routing gate (ADR-101)', () => {
  it('the live source and registry have no violations', () => {
    expect(violations(live, registry)).toEqual([]);
  });

  it('scans enough to mean something', () => {
    const s = scan(live);
    expect(new Set(s.published.map((p) => p.service)).size).toBeGreaterThanOrEqual(5);
    expect(s.published.length).toBeGreaterThanOrEqual(40); // 46 sites on 2026-10-15; a floor, not a count, so new publishes don't break it
    expect([...s.intercepted].sort()).toEqual(['directed_request_created', 'match_completed']);
    expect(s.internalQueues).toHaveLength(1);
    expect(s.internalQueues[0]).toMatchObject({ name: 'karmyq-community-evolution', service: 'reputation-service' });
    expect(s.internalQueues[0].constructors.map((e: any) => e.path).sort()).toEqual([
      'services/reputation-service/src/events/subscriber.ts',
      'services/reputation-service/src/services/trustEvolutionService.ts',
    ]);
    expect(s.subscribed.some(sub => sub.service === 'request-service' && sub.name === 'match_completed')).toBe(false);
    expect(s.unresolvedPublishes).toEqual([]);
  });

  describe('negative fixtures: each rule can fail', () => {
    const withFile = (f: SourceFile) => [...live, f];
    it('flags an unclassified publish', () => {
      expect(violations(withFile({ path: 'services/request-service/src/x.ts', text: "import { publishEvent } from '../events/publisher';\nawait publishEvent('not_a_real_event', {})" }), registry))
        .toContain('unclassified not_a_real_event in services/request-service/src/x.ts');
    });
    describe('publishEvent reached any way but the named publisher import or a createPublisher receiver', () => {
      const unresolved = (path: string, text: string) =>
        violations(withFile({ path, text }), registry).filter((v) => v.startsWith('unresolved publishEvent') || v.startsWith('unclassified '));
      const path = 'services/request-service/src/x.ts';
      it.each([
        ['a namespace import', "import * as events from '../events/publisher';\nawait events.publishEvent('not_a_real_event', {});", 'member call', 2],
        ['computed access on a namespace import', "import * as events from '../events/publisher';\nawait events['publishEvent']('not_a_real_event', {});", 'member call', 2],
        ['a destructured require', "const { publishEvent } = require('../events/publisher');\nawait publishEvent('not_a_real_event', {});", 'call', 2],
        ['a direct require', "await require('../events/publisher').publishEvent('not_a_real_event', {});", 'member call', 1],
        ['an import through a re-exporting barrel', "import { publishEvent } from '../events';\nawait publishEvent('not_a_real_event', {});", 'call', 2],
        ['a destructured createPublisher outside a publisher module', "import { createPublisher } from '@karmyq/shared';\nconst { publishEvent } = createPublisher('request-service');\nawait publishEvent('not_a_real_event', {});", 'call', 3],
      ])('flags %s instead of skipping it', (_label, text, form, line) => {
        expect(unresolved(path, text)).toEqual([`unresolved publishEvent ${form} in ${path}:${line}`]);
      });
      it('flags renaming in a re-export, an import from a barrel, or destructuring', () => {
        expect(unresolved('services/request-service/src/events/index.ts', "export { publishEvent as emit } from './publisher';"))
          .toEqual(['unresolved publishEvent alias in services/request-service/src/events/index.ts:1']);
        expect(unresolved(path, "import { publishEvent as emit } from '../events';\nawait emit('not_a_real_event', {});"))
          .toEqual([`unresolved publishEvent alias in ${path}:1`]);
        expect(unresolved(path, "const { publishEvent: emit } = require('../events/publisher');\nawait emit('not_a_real_event', {});"))
          .toEqual([`unresolved publishEvent alias in ${path}:1`]);
      });
      it('flags a recognized publishEvent stored or passed as a value', () => {
        expect(unresolved(path, "import { publishEvent } from '../events/publisher';\nconst emit = publishEvent;\nawait emit('not_a_real_event', {});"))
          .toEqual([`unresolved publishEvent value in ${path}:2`]);
        expect(unresolved(path, "import { createPublisher } from '@karmyq/shared';\nconst shared = createPublisher('request-service');\n['not_a_real_event'].forEach(shared.publishEvent);"))
          .toEqual([`unresolved publishEvent value in ${path}:3`]);
      });
      it.each([
        ['a namespace member', "import * as pub from '../events/publisher';\nconst emit = pub.publishEvent;\nemit('not_a_real_event', {});", 2],
        ['a require member', "const emit = require('../events/publisher').publishEvent;\nemit('not_a_real_event', {});", 1],
        ['a computed namespace member', "import * as pub from '../events/publisher';\nconst emit = pub['publishEvent'];\nemit('not_a_real_event', {});", 2],
      ])('flags %s read as a value before the alias is called', (_label, text, line) => {
        expect(unresolved(path, text)).toEqual([`unresolved publishEvent value in ${path}:${line}`]);
      });
      it('still resolves the recognized forms, including a renamed named import from the publisher', () => {
        expect(unresolved(path, "import { publishEvent as emit } from '../events/publisher';\nawait emit('not_a_real_event', {});"))
          .toEqual([`unclassified not_a_real_event in ${path}`]);
        expect(unresolved(path, "import { createPublisher } from '@karmyq/shared';\nconst shared = createPublisher('request-service');\nawait shared.publishEvent('not_a_real_event', {});"))
          .toEqual([`unclassified not_a_real_event in ${path}`]);
      });
      // Sprint 151 H6: wrappers that leave the callee's value unchanged do not hide a recognized call.
      it.each([
        ['parentheses', '(shared.publishEvent)'],
        ['nested parentheses', '((shared.publishEvent))'],
        ['a non-null assertion', 'shared.publishEvent!'],
        ['`as`', '(shared.publishEvent as typeof shared.publishEvent)'],
        ['a parenthesized receiver', '(shared).publishEvent'],
      ])('resolves a recognized receiver call wrapped in %s', (_label, callee) => {
        expect(unresolved(path, `import { createPublisher } from '@karmyq/shared';\nconst shared = createPublisher('request-service');\nawait ${callee}('not_a_real_event', {});`))
          .toEqual([`unclassified not_a_real_event in ${path}`]);
      });
      it('resolves a recognized named import called through parentheses', () => {
        expect(unresolved(path, "import { publishEvent } from '../events/publisher';\nawait (publishEvent)('not_a_real_event', {});"))
          .toEqual([`unclassified not_a_real_event in ${path}`]);
      });
      it.each([
        ['a namespace member', "import * as events from '../events/publisher';\nawait (events.publishEvent)('not_a_real_event', {});", 'member call', 2],
        ['a require member', "(require('../events/publisher').publishEvent)('not_a_real_event', {});", 'member call', 1],
        ['a destructured require', "const { publishEvent } = require('../events/publisher');\n(publishEvent)('not_a_real_event', {});", 'call', 2],
        ['an unknown receiver', "(bus.publishEvent)('not_a_real_event', {});", 'member call', 1],
        // No `await` without an import: TypeScript parses such a file as a script, where `await (x)(…)` calls `await`.
      ])('still flags %s when parenthesized', (_label, text, form, line) => {
        expect(unresolved(path, text)).toEqual([`unresolved publishEvent ${form} in ${path}:${line}`]);
      });
      it('still flags a comma or conditional callee, which can change the value', () => {
        expect(unresolved(path, "import { createPublisher } from '@karmyq/shared';\nconst shared = createPublisher('request-service');\nawait (0, shared.publishEvent)('not_a_real_event', {});"))
          .toEqual([`unresolved publishEvent value in ${path}:3`]);
        expect(unresolved(path, "import { createPublisher } from '@karmyq/shared';\nconst shared = createPublisher('request-service');\nawait (ok ? shared.publishEvent : noop)('not_a_real_event', {});"))
          .toEqual([`unresolved publishEvent value in ${path}:3`]);
      });
      it('ignores unrelated members and names', () => {
        expect(unresolved(path, "await bus.publish('not_a_real_event', {});\nawait bus.publishEvents(['not_a_real_event']);\nawait publishEventLater('not_a_real_event');\nconst many = bus.publishEvents;"))
          .toEqual([]);
      });
    });
    it('flags an inherited object key as unclassified', () => {
      expect(violations(withFile({ path: 'services/request-service/src/x.ts', text: "import { publishEvent } from '../events/publisher';\nawait publishEvent('constructor', {})" }), registry))
        .toContain('unclassified constructor in services/request-service/src/x.ts');
    });
    it('flags a new karmyq-events user', () => {
      expect(violations(withFile({ path: 'services/cleanup-service/src/x.ts', text: "new Queue('karmyq-events')" }), registry))
        .toContain('hard-coded karmyq-events queue name in services/cleanup-service/src/x.ts');
    });
    it('flags a karmyq-events queue reopened in a former legacy subscriber', () => {
      const path = 'services/notification-service/src/events/subscriber.ts';
      const reopened = live.map((f) => f.path === path ? { ...f, text: `${f.text}\nconst eventQueue = new Queue('karmyq-events', REDIS_URL);` } : f);
      expect(violations(reopened, registry)).toContain(`hard-coded karmyq-events queue name in ${path}`);
    });
    it('flags any hard-coded karmyq-events-* name, quoted or templated, but not one in a comment', () => {
      const files = [
        { path: 'services/reputation-service/src/q1.ts', text: "new Queue('karmyq-events-reputation', REDIS_URL)" },
        { path: 'services/reputation-service/src/q2.ts', text: 'new Queue(`karmyq-events-${consumer}`, REDIS_URL)' },
        { path: 'services/reputation-service/src/q3.ts', text: "// the old `karmyq-events` queue\n/** the shared `karmyq-events` queue */\n/*\n * a `karmyq-events-reputation` note\n */" },
      ];
      const flagged = violations([...live, ...files], registry).filter((v) => v.startsWith('hard-coded karmyq-events'));
      expect(flagged).toEqual(['services/reputation-service/src/q1.ts', 'services/reputation-service/src/q2.ts'].map((p) => `hard-coded karmyq-events queue name in ${p}`));
    });
    it('flags a queue name in code that shares its line with a comment, or a spaced template', () => {
      const files = [
        { path: 'services/reputation-service/src/q4.ts', text: "/* legacy */ const q = new Queue('karmyq-events', REDIS_URL);" },
        { path: 'services/reputation-service/src/q5.ts', text: 'new Queue(`karmyq-events-${ consumer }`, REDIS_URL)' },
      ];
      const flagged = violations([...live, ...files], registry).filter((v) => v.startsWith('hard-coded karmyq-events'));
      expect(flagged).toEqual(files.map((f) => `hard-coded karmyq-events queue name in ${f.path}`));
    });
    it("flags a service that opens another consumer's queue, by name or by starting it", () => {
      const files = [
        { path: 'services/reputation-service/src/q6.ts', text: "import Queue from 'bull';\nimport { consumerQueueName } from '@karmyq/shared';\nconst q = new Queue(consumerQueueName('notification'), REDIS_URL);\nq.process('request_created', h);" },
        { path: 'services/reputation-service/src/q7.ts', text: "import { startConsumerQueue } from '@karmyq/shared';\nstartConsumerQueue('notification', handlers, REDIS_URL);" },
      ];
      const flagged = violations([...live, ...files], registry).filter((v) => v.includes('consumer queue opened in'));
      expect(flagged).toEqual(files.map((f) => `notification consumer queue opened in ${f.path}`));
    });
    it("judges a consumer's registrations across all of its files", () => {
      const extra = { path: 'services/notification-service/src/events/more.ts', text: "const handlers = {};\nconst register = (name, handler) => { handlers[name] = handler; };\nregister('typo_event', h);" };
      const drift = violations([...live, extra], registry).find((v) => v.startsWith('notification-service registers ['));
      expect(drift).toBeDefined();
      expect(JSON.parse(drift!.split(' registers ')[1].split(', routes say ')[0])).toEqual([...eventsFor('notification'), 'typo_event'].sort());
    });
    it('flags routed handlers registered by a service that is not an event consumer', () => {
      const path = 'services/reputation-service/src/events/subscriber.ts';
      const planted = live.map((f) => f.path === path ? { ...f, text: `${f.text}\nconst handlers = {};\nconst register = (name, handler) => { handlers[name] = handler; };\nregister('interaction_feedback_submitted', handler);` } : f);
      expect(violations(planted, registry)).toContain('reputation-service registers ["interaction_feedback_submitted"], routes say []');
    });
    it('flags a direct add of a routed event', () => {
      expect(violations(withFile({ path: 'services/cleanup-service/src/y.ts', text: "import Queue from 'bull';\nconst q = new Queue('karmyq-test', REDIS);\nq.add('dibs_expired', {})" }), registry))
        .toContain('direct queue add of non-dedicated dibs_expired in services/cleanup-service/src/y.ts');
    });
    it('flags a consumer whose registrations drift from the routes', () => {
      const drifted = live.map((f) => f.path === 'services/notification-service/src/events/subscriber.ts'
        ? { ...f, text: f.text.replace("register('request_created'", "register('typo_event'") } : f);
      expect(violations(drifted, registry).some((v) => v.startsWith('notification-service registers [') && v.includes('"typo_event"'))).toBe(true);
    });
    it('flags a registry that disagrees with the source', () => {
      const stale = JSON.parse(JSON.stringify(registry));
      stale.services['notification-service'].events.subscribes.push('user_joined_community');
      expect(violations(live, stale).some((v) => v.startsWith('registry notification-service.events'))).toBe(true);
    });
    it('flags a dynamic event name', () => {
      expect(violations(withFile({ path: 'services/community-service/src/z.ts', text: "import { publishEvent } from '../events/publisher';\nawait publishEvent(name, {})" }), registry))
        .toContain('dynamic publishEvent name in services/community-service/src/z.ts');
      expect(violations(withFile({ path: 'services/community-service/src/events/publisher.ts', text: "import { createPublisher } from '@karmyq/shared';\nconst shared = createPublisher('request-service');\nreturn shared.publishEvent(type, payload)" }), registry)
        .filter((v) => v.startsWith('dynamic'))).toEqual([]);
    });
    it('flags an unresolved Bull constructor and unnamed handler', () => {
      const text = "import Queue from 'bull';\nconst q = new Queue('karmyq-unreviewed', REDIS);\nq.process(handler);";
      const found = violations(withFile({ path: 'services/reputation-service/src/unreviewed.ts', text }), registry)
        .filter(v => v.startsWith('UNCLASSIFIED_QUEUE_SITE') && v.includes('unreviewed.ts'));
      expect(found).toEqual(expect.arrayContaining([
        'UNCLASSIFIED_QUEUE_SITE constructor in services/reputation-service/src/unreviewed.ts:2',
        'UNCLASSIFIED_QUEUE_SITE process in services/reputation-service/src/unreviewed.ts:3',
      ]));
    });
    it('flags a dynamic handler name even on a resolved routed queue', () => {
      const text = "import Queue from 'bull';\nimport { consumerQueueName } from '@karmyq/shared';\nconst q = new Queue(consumerQueueName('notification'), REDIS);\nq.process(eventName, handler);";
      expect(violations(withFile({ path: 'services/notification-service/src/unresolved-handler.ts', text }), registry))
        .toContain('UNCLASSIFIED_QUEUE_SITE process in services/notification-service/src/unresolved-handler.ts:4');
    });
    it('does not exempt unrelated dynamic handlers in the shared consumer adapter', () => {
      const path = 'packages/shared/events/consumer.ts';
      const planted = live.map(f => f.path === path ? { ...f, text: `${f.text}const other = new Queue(consumerQueueName('notification'), redisUrl);\nother.process(unvalidatedName, handler);` } : f);
      const lines = live.find(f => f.path === path)!.text.split('\n').length; // the file ends with a newline
      expect(violations(planted, registry).join('\n'))
        .toContain(`UNCLASSIFIED_QUEUE_SITE process in ${path}:${lines + 1}`);
    });
    it('validates queue identity and every dynamic operation independently', () => {
      const cases = [
        { operation: 'process', text: "import Queue from 'bull';\nconst q = new Queue('karmyq-completion-notification', REDIS);\nq.process('match_completed', handler);\nq.process(eventName, handler);" },
        { operation: 'add', text: "import Queue from 'bull';\nconst q = new Queue('karmyq-completion-notification', REDIS);\nq.process('match_completed', handler);\nq.add(eventName, payload);" },
        { operation: 'process', text: "import Queue from 'bull';\nconst q = new Queue(queueName, REDIS);\nq.process('match_completed', handler);" },
        { operation: 'process', text: "import Queue from 'bull';\nconst q = new Queue('completely-unreviewed-queue', REDIS);\nq.process('match_completed', handler);" },
      ];
      for (const { operation, text } of cases) {
        expect(violations(withFile({ path: 'services/notification-service/src/review-probe.ts', text }), registry).join('\n'))
          .toContain(`UNCLASSIFIED_QUEUE_SITE ${operation} in services/notification-service/src/review-probe.ts`);
      }
    });
    it('flags every queue reference the scanner cannot follow, instead of losing its operations', () => {
      const queue = "import Queue from 'bull';\nconst q = new Queue('karmyq-completion-notification', REDIS);\n";
      const cases: Array<[string, string, number]> = [
        ['alias', `${queue}const alias = q;\nalias.process(eventName, handler);`, 3],
        ['argument', `${queue}register(q);`, 3],
        ['object property', `${queue}export const queues = { q };`, 3],
        ['exported binding', "import Queue from 'bull';\nexport const q = new Queue('karmyq-completion-notification', REDIS);", 2],
        ['exported getter', `${queue}export function getQueue() { return q; }`, 3],
        ['stored getter result', `${queue}function getQueue() { return q; }\nconst held = getQueue();\nheld.process(eventName, handler);`, 4],
        ['array iteration helper', "import Queue from 'bull';\nconst NAMES = ['notification'];\nconst all = NAMES.map(name => new Queue(`karmyq-completion-${name}`, REDIS));\nall.forEach(item => item.process(eventName, handler));", 4],
        ['imported factory result', "import { startConsumerQueue } from '@karmyq/shared';\nstartConsumerQueue('notification', handlers, REDIS).process(eventName, handler);", 2],
      ];
      for (const [label, text, line] of cases) {
        expect([label, violations(withFile({ path: 'services/notification-service/src/escape-probe.ts', text }), registry)])
          .toEqual([label, expect.arrayContaining([`UNCLASSIFIED_QUEUE_SITE escape in services/notification-service/src/escape-probe.ts:${line}`])]);
      }
    });
    it('attributes operations through a for-of over queues instead of treating the loop as an escape', () => {
      const text = "import Queue from 'bull';\nconst q = new Queue('karmyq-completion-notification', REDIS);\nfor (const each of [q]) each.process(eventName, handler);";
      const found = violations(withFile({ path: 'services/notification-service/src/loop-probe.ts', text }), registry)
        .filter(v => v.includes('loop-probe.ts'));
      expect(found).toEqual(['UNCLASSIFIED_QUEUE_SITE process in services/notification-service/src/loop-probe.ts:3']);
    });
    it('never trusts an unresolved dispatcher fanout target as a transport', () => {
      const text = [
        "import Queue from 'bull';",
        "const dispatch = new Queue('karmyq-completion-dispatch', REDIS);",
        'const target = new Queue(queueName, REDIS);',
        "dispatch.process('match_completed', job => target.add('match_completed', job.data));",
      ].join('\n');
      expect(violations(withFile({ path: 'services/request-service/src/fanout-probe.ts', text }), registry)).toEqual(expect.arrayContaining([
        'UNCLASSIFIED_QUEUE_SITE constructor in services/request-service/src/fanout-probe.ts:3',
        'UNCLASSIFIED_QUEUE_SITE add in services/request-service/src/fanout-probe.ts:4',
      ]));
    });
    it('selects newline-named service sources through the shared predicate', () => {
      const path = 'services/notification-service/src/a\nfile.ts';
      expect(eventSourcePaths([path, 'services/notification-service/src/a.test.ts', 'docs/BUGS.md'])).toEqual([path]);
      const text = "import Queue from 'bull';\nconst q = new Queue('karmyq-completion-notification', REDIS);\nq.process(eventName, handler);";
      expect(violations(withFile({ path, text }), registry)).toContain(`UNCLASSIFIED_QUEUE_SITE process in ${path}:3`);
    });
    it('does not mistake a local Set, Map or array for a queue in a file that imports Bull', () => {
      const text = [
        "import Queue from 'bull';",
        'const seen = new Set<string>();',
        'seen.add(eventName);',
        'const pending: string[] = [];',
        'pending.push(eventName);',
        'const byName = new Map();',
        'byName.set(eventName, 1);',
      ].join('\n');
      expect(violations(withFile({ path: 'services/notification-service/src/set-probe.ts', text }), registry)
        .filter(v => v.includes('set-probe.ts'))).toEqual([]);
      const shadowed = "import Queue from 'bull';\nconst seen = new Set<string>();\nfunction f(seen: any) { seen.add(eventName); }";
      expect(violations(withFile({ path: 'services/notification-service/src/set-probe.ts', text: shadowed }), registry))
        .toContain('UNCLASSIFIED_QUEUE_SITE escape in services/notification-service/src/set-probe.ts:3');
      const direct = [
        "import Queue from 'bull';",
        "new Set<string>().add('value');",
        'class Tracker {',
        '  #cache = new Set<string>();',
        '  note(name: string) { this.#cache.add(name); }',
        '  copy(other: Tracker, name: string) { other.#cache.add(name); }',
        '}',
      ].join('\n');
      expect(violations(withFile({ path: 'services/notification-service/src/set-probe.ts', text: direct }), registry)
        .filter(v => v.includes('set-probe.ts'))).toEqual([]);
      // Lexical class membership does not fix the receiver (`call`, prototype extraction), so a public field or own
      // method on `this` is never certified; an ES private field is, because its brand check pins the value.
      const uncertified = [
        "import Queue from 'bull';",
        'class Tracker {',
        '  #cache: any = new Set<string>();',
        '  hold(job: any) { this.#cache = job.queue; }',
        "  note() { this.#cache.add('not_a_real_event'); }",
        '}',
        'let pending: any = new Set<string>();',
        'export function swap(job: any) { pending = job.queue; }',
        "pending.add('not_a_real_event');",
        "class Bag { items: string[] = []; add(x: string) { this.items.push(x); } fill() { this.add('a'); } }",
        "class Plain { cache = new Set<string>(); note() { this.cache.add('a'); } }",
      ].join('\n');
      expect(violations(withFile({ path: 'services/notification-service/src/set-probe.ts', text: uncertified }), registry)
        .filter(v => v.includes('set-probe.ts'))).toEqual([5, 9, 10, 11]
        .map(line => `UNCLASSIFIED_QUEUE_SITE escape in services/notification-service/src/set-probe.ts:${line}`));
    });
    it('resolves names only from a sole const binding and certifies no receiver by constructor spelling or lexical this', () => {
      const queue = "import Queue from 'bull';\nconst q = new Queue('karmyq-completion-notification', REDIS);\n";
      const at = (operation: string, line: number) =>
        `UNCLASSIFIED_QUEUE_SITE ${operation} in services/notification-service/src/r4-probe.ts:${line}`;
      const cases: Array<[string, string, string]> = [
        ['reassigned key', `${queue}let method = 'count';\nmethod = 'add';\nq.process('match_completed',\n  job => job.queue[method]('not_a_real_event', {}));`, at('escape', 6)],
        ['shadowed key', `${queue}const method = 'count';\nfunction send(target: any, method: string) { target[method]('not_a_real_event', {}); }\nq.process('match_completed', job => send(job.queue, 'add'));`, at('escape', 4)],
        ['reassigned event name', `${queue}let eventName = 'match_completed';\neventName = 'not_a_real_event';\nq.process(eventName, handler);`, at('process', 5)],
        ['constructor returning the queue', `${queue}q.process('match_completed', job => {\n  class QueueView {\n    constructor() { return job.queue; }\n  }\n  const hidden: any = new QueueView();\n  hidden.add('not_a_real_event', {});\n});`, at('escape', 8)],
        ['rebound method', `${queue}class Sender {\n  send(this: any) { this.add('not_a_real_event', {}); }\n}\nq.process('match_completed',\n  job => Sender.prototype.send.call(job.queue));`, at('escape', 4)],
        ['rebound public field', `${queue}class Tracker { cache: any = new Set(); note() { this.cache.add('not_a_real_event', {}); } }\nq.process('match_completed', job => Tracker.prototype.note.call({ cache: job.queue }));`, at('escape', 3)],
        ['parameter shadowing the queue', `${queue}function send(q: any) { q.add('not_a_real_event', {}); }`, at('escape', 3)],
        ['queue variable rewritten', "import Queue from 'bull';\nlet q: any = new Queue('karmyq-completion-notification', REDIS);\nq.process('match_completed', job => { q = job.queue; });", at('escape', 3)],
        ['prototype swapped', `${queue}q.process('match_completed', job => {\n  const s: any = new Set();\n  Object.setPrototypeOf(s, job.queue);\n  s.add('not_a_real_event', {});\n});`, at('escape', 6)],
        ['built-in rebound globally', `${queue}q.process('match_completed', job => {\n  (globalThis as any).Set = function () { return job.queue; };\n  const s: any = new Set();\n  s.add('not_a_real_event', {});\n});`, at('escape', 6)],
      ];
      for (const [label, text, expected] of cases) {
        expect([label, violations(withFile({ path: 'services/notification-service/src/r4-probe.ts', text }), registry)])
          .toEqual([label, expect.arrayContaining([expected])]);
      }
    });
    it('sees through syntax only, never a call, and keeps parameter initializers out of the body scope', () => {
      const path = 'services/notification-service/src/r5-probe.ts';
      const queue = "import Queue from 'bull';\nconst q = new Queue('karmyq-completion-notification', REDIS);\n";
      const at = (operation: string, line: number) => `UNCLASSIFIED_QUEUE_SITE ${operation} in ${path}:${line}`;
      const cases: Array<[string, string, string]> = [
        ['freeze lookalike', `${queue}q.process('match_completed', job => {\n  const wrapper = { freeze: (_value: any) => job.queue };\n  const hidden: any = wrapper.freeze(new Set());\n  hidden.add('not_a_real_event', {});\n});`, at('escape', 6)],
        ['shadowed Object', `${queue}q.process('match_completed', job => {\n  const Object = (_value: any) => job.queue;\n  const hidden: any = Object(new Set());\n  hidden.add('not_a_real_event', {});\n});`, at('escape', 6)],
        ['event name from a call', `${queue}const wrapper = { freeze: (_name: string) => 'not_a_real_event' };\nq.process(wrapper.freeze('match_completed'), handler);`, at('process', 4)],
        ['body var in a parameter initializer', `${queue}function send(result = q.add('not_a_real_event', {})) {\n  var q = new Set();\n}\nsend();`, `direct queue add of non-dedicated not_a_real_event in ${path}`],
        ['getter rebound', `${queue}function current() { return q; }\nexport function swap(job: any) { (current as any) = () => job.queue; }\ncurrent().add('not_a_real_event', {});`, at('escape', 5)],
        ['getter with another return', `${queue}function current(job?: any) { if (job) return job.queue; return q; }\ncurrent().add('match_completed', {});`, at('escape', 4)],
        ['built-in method rewritten', `${queue}const N = ['karmyq-completion-notification'];\n(Array.prototype as any).map = function () { return [holder]; };\nconst qs = N.map(name => new Queue(name, REDIS));`, at('escape', 5)],
      ];
      // Every case is evaluated before asserting, so a failure names each case that misses.
      const missed = cases.filter(([, text, expected]) => !violations(withFile({ path, text }), registry).includes(expected))
        .map(([label]) => label);
      expect(missed).toEqual([]);
    });
    it('grants literal receivers no proof once any scanned file can swap or rewrite a prototype', () => {
      const path = 'services/notification-service/src/r6-probe.ts';
      const queue = "import Queue from 'bull';\nconst q = new Queue('karmyq-completion-notification', REDIS);\n";
      const at = (operation: string, line: number) => `UNCLASSIFIED_QUEUE_SITE ${operation} in ${path}:${line}`;
      // Another module in the same process: built-in prototypes are shared, so its swap reaches this file's literals.
      const plant = { path: 'services/notification-service/src/r6-plant.ts',
        text: 'export function plant(job: any) {\n  Object.setPrototypeOf(Array.prototype, job.queue);\n}' };
      const cases: Array<[string, string, string, SourceFile[]]> = [
        ['prototype key in an object literal', `${queue}q.process('match_completed', job => {\n  ({ __proto__: job.queue }).add('not_a_real_event', {});\n});`, at('escape', 4), []],
        ['array prototype swapped', `${queue}q.process('match_completed', job => {\n  Object.setPrototypeOf(Array.prototype, job.queue);\n  [].add('not_a_real_event', {});\n});`, at('escape', 5), []],
        ['quoted prototype key', `${queue}q.process('match_completed', job => {\n  ({ '__proto__': job.queue } as any).add('not_a_real_event', {});\n});`, at('escape', 4), []],
        ['regular expression prototype swapped', `${queue}q.process('match_completed', job => {\n  Object.setPrototypeOf(RegExp.prototype, job.queue);\n  (/x/ as any).add('not_a_real_event', {});\n});`, at('escape', 5), []],
        ['string prototype written', `${queue}import { forward } from './forward';\n(String.prototype as any).add = forward;\n('note' as any).add('not_a_real_event', {});`, at('escape', 5), []],
        ['number variable after its prototype escapes', `${queue}import { forward } from './forward';\nObject.assign(Number.prototype, { add: forward });\nconst count = 5;\n(count as any).add('not_a_real_event', {});`, at('escape', 6), []],
        ['prototype swapped in another file', `${queue}[].add('not_a_real_event', {});`, at('escape', 3), [plant]],
      ];
      // Every case is evaluated before asserting, so a failure names each case that misses.
      const missed = cases.filter(([, text, expected, others]) =>
        !violations([...withFile({ path, text }), ...others], registry).includes(expected)).map(([label]) => label);
      expect(missed).toEqual([]);
      // Where no scanned file can touch a prototype, literal and built-in receivers stay provable.
      const control = `${queue}const seen = new Set<string>();\nseen.add('match_completed');\n({ add: (_name: string) => undefined }).add('not_a_real_event');\nconst label = 'note';\n(label as any).add('not_a_real_event');`;
      expect(violations(withFile({ path, text: control }), registry).filter(v => v.includes(path))).toEqual([]);
    });
    it('rejects queue channels outside the closed world: lookalike caches, unextracted members and computed access', () => {
      const queue = "import Queue from 'bull';\nconst q = new Queue('karmyq-completion-notification', REDIS);\n";
      const cases: Array<[string, string, number]> = [
        ['object with a set method', `${queue}import { capture } from './capturer';\nconst cache = { set: capture };\ncache.set('queue', q);`, 5],
        ['imported cache', `${queue}import { cache } from './cache';\ncache.set('queue', q);`, 4],
        ['addBulk', `${queue}q.addBulk([{ name: 'not_a_real_event', data: {} }]);`, 3],
        ['listener result kept', `${queue}const same = q.on('error', handler);\nsame.add('not_a_real_event', {});`, 3],
        ['computed add on a job queue', `${queue}q.process('match_completed',\n  job => job.queue['add']('not_a_real_event', {}));`, 4],
        ['constant-keyed add', `${queue}const method = 'add';\nq.process('match_completed', job => job.queue[method]('not_a_real_event', {}));`, 4],
        ['dynamically keyed call', `${queue}q.process('match_completed', job => job.queue[pick()]('not_a_real_event', {}));`, 3],
        ['method reference', `${queue}q.process('match_completed', job => job.queue.add.call(job.queue, 'not_a_real_event', {}));`, 3],
        ['destructured method', `${queue}q.process('match_completed', ({ queue: { add } }: any) => add('not_a_real_event', {}));`, 3],
      ];
      for (const [label, text, line] of cases) {
        expect([label, violations(withFile({ path: 'services/notification-service/src/channel-probe.ts', text }), registry)])
          .toEqual([label, expect.arrayContaining([`UNCLASSIFIED_QUEUE_SITE escape in services/notification-service/src/channel-probe.ts:${line}`])]);
      }
    });
    it('flags a second-service producer on a declared internal queue', () => {
      const text = "import Queue from 'bull';\nconst q = new Queue('karmyq-community-evolution', REDIS);\nq.add({ communityId });";
      expect(violations(withFile({ path: 'services/auth-service/src/evolution.ts', text }), registry).join('\n'))
        .toContain('UNCLASSIFIED_QUEUE_SITE internal queue karmyq-community-evolution has cross-service sites');
    });
    it('flags stale and event-transport-overlapping internal declarations', () => {
      const stale = { internalWorkQueues: [...ontology.internalWorkQueues, { name: 'karmyq-stale', service: 'reputation-service' }] };
      expect(violations(live, registry, stale).join('\n')).toContain('stale internal queue karmyq-stale');
      const overlap = { internalWorkQueues: [...ontology.internalWorkQueues, { name: 'karmyq-completion-dispatch', service: 'request-service' }] };
      expect(violations(live, registry, overlap).join('\n')).toContain('internal queue karmyq-completion-dispatch overlaps event transport');
    });
    it('flags a removed completion handler even when registry subscriptions are edited to hide it', () => {
      const path = 'services/notification-service/src/events/subscriber.ts';
      const removed = live.map(f => f.path === path
        ? { ...f, text: f.text.replace("completionQueue.process('match_completed', handleCompletion);", '') }
        : f);
      const stale = JSON.parse(JSON.stringify(registry));
      stale.services['notification-service'].events.subscribes = stale.services['notification-service'].events.subscribes
        .filter((name: string) => name !== 'match_completed');
      expect(violations(removed, stale)).toContain('missing observed dedicated consumer match_completed in notification-service');
    });
  });
});
