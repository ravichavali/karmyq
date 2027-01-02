/**
 * Sprint 164: what is queued stays in Redis for weeks, and what is logged stays for longer, both out of reach of anyone
 * who leaves. So a job holds ids, and a log line of a subscriber holds the event's name and the job's id.
 */
import * as ts from 'typescript';
import { DEDICATED_EVENTS, EVENT_PAYLOADS, EVENT_ROUTES } from '@karmyq/shared';
import { callsIn, insideCallTo, read, sourceFiles, where } from './sourceCalls';

const calls = sourceFiles().flatMap((file) => callsIn(file));

it('every routed and every dedicated event says what it may carry, and nothing else does', () => {
  expect(Object.keys(EVENT_PAYLOADS).sort()).toEqual([...Object.keys(EVENT_ROUTES), ...Object.keys(DEDICATED_EVENTS)].sort());
});

it('no field is one for words: only ids, times, numbers, and words that the database itself limits', () => {
  const schema = read('infrastructure/postgres/init.sql');
  const allowed = [
    schema.match(/CREATE TYPE public\.request_type_enum AS ENUM \(([^)]*)\)/)![1],
    schema.match(/CONSTRAINT chk_help_requests_urgency CHECK \((.*)\)/)![1],
  ].map((text) => [...text.matchAll(/'([a-z]+)'/g)].map(([, word]) => word).sort());
  for (const [event, fields] of Object.entries(EVENT_PAYLOADS)) {
    for (const [field, kind] of Object.entries(fields)) {
      if (Array.isArray(kind)) expect({ event, field, words: allowed.some((words) => words.join() === [...kind].sort().join()) }).toEqual({ event, field, words: true });
      else expect({ event, field, kind }).toEqual({ event, field, kind: expect.stringMatching(/^(?:id|ids|number|time|job)$/) });
    }
  }
});

it('every place that puts a job on a queue passes its payload through the list', () => {
  const adds = calls.filter(({ callee, file }) => /\.add$/.test(callee) && /'bull'|createPublisher/.test(read(file)));
  const queueAdds = adds.filter(({ callee }) => /queue|dispatch/i.test(callee));
  expect(queueAdds.map(where).sort()).toEqual([
    'packages/shared/events/publisher.ts publishEvent',
    'services/auth-service/src/events/endorsementEvents.ts publishEndorsementChanged',
    'services/reputation-service/src/services/trustEvolutionService.ts evaluateUserEvolution', // { communityId }, below
    'services/request-service/src/events/completionEvents.ts dispatch.process match_completed', // the job that publishCompletion queued
    'services/request-service/src/events/completionEvents.ts publishCompletionEvent',
    'services/request-service/src/events/directedNotifications.ts publishDirectedNotification',
  ]);
  const listed = queueAdds.filter(({ node }) => /\bqueuedPayload\(/.test(node.getText())).map(where).sort();
  expect(queueAdds.map(where).filter((place) => !listed.includes(place)).sort()).toEqual([
    'services/reputation-service/src/services/trustEvolutionService.ts evaluateUserEvolution',
    'services/request-service/src/events/completionEvents.ts dispatch.process match_completed',
  ]);
  const evolution = queueAdds.find(({ file }) => file.endsWith('trustEvolutionService.ts'))!;
  expect(evolution.node.arguments[0].getText()).toBe('{ communityId }');
});

it('no log line holds a payload, a job or a request body', () => {
  const LOG = /(?:console|log|logger)\W*\.(?:log|info|warn|error|debug)$/i;
  const held = (node: ts.Node): boolean => {
    let found = false;
    const visit = (at: ts.Node): void => {
      // `job.data` and `req.body` whole. One field of them that is an id is fine, and the code says which.
      if (ts.isPropertyAccessExpression(at) && /^(?:job\.data(?:\.payload)?|req\.body)$/.test(at.getText())
        && !(ts.isPropertyAccessExpression(at.parent) && at.parent.expression === at)) found = true;
      if (ts.isIdentifier(at) && at.text === 'payload' && !(ts.isPropertyAccessExpression(at.parent) && at.parent.expression === at)
        && !(ts.isPropertyAssignment(at.parent) && at.parent.name === at)) found = true;
      ts.forEachChild(at, visit);
    };
    visit(node);
    return found;
  };
  const lines = calls.filter(({ callee, node }) => LOG.test(callee) && node.arguments.some(held) && !insideCallTo(node, 'expect'));
  expect(lines.map(where)).toEqual([
    'services/auth-service/src/events/endorsementEvents.ts publishEndorsementChanged', // two user ids and the job's own id
  ]);
});
