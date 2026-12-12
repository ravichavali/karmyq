'use strict';

// Sprint 152 B6 (ADR-110, P4): the demo link file `docs/demo/curated-stories.demonstrates.json`, a map from each
// curated demo expectation key to the concepts and ADRs it shows. Dependency-free like the ADR link-file reader; no
// runtime or simulation code reads it. Problems carry a code, a type, a line and a fixed field label, never input text.

const { TARGET } = require('./describes');
const { jsonErrorLine } = require('./json-error-line');
const { isObject, locator, reviewProblems, unknownKeyProblems } = require('./realizes');

const DEMONSTRATES_PATH = 'docs/demo/curated-stories.demonstrates.json';
const KEYS = ['stories', 'owner', 'checked', 'review_by'];
// The curated manifest's expectation keys (services/simulation-service/src/fixtures/curatedDemo/manifest.ts), such as
// `onehop.maria`; whether a key names a story is the graph's check (DEMONSTRATES_STORY_UNKNOWN), not this one.
const STORY_KEY = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/;

/**
 * Reads the demo link file. Returns `{ links, problems }`: `links` is the parsed record when there are no problems,
 * else null. Each problem is `{ code, type, line, field }`.
 */
function parseDemonstrates(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return { links: null, problems: [{ code: 'KG_DEMONSTRATES_JSON_INVALID', type: 'json.SYNTAX', line: jsonErrorLine(text), field: null }] };
  }
  const problem = (field, line) => ({ code: 'KG_DEMONSTRATES_INVALID', type: 'schema.DEMONSTRATES', line, field });
  if (!isObject(value)) return { links: null, problems: [problem(null, 1)] };

  const where = locator(text);
  const problems = [];
  const stories = value.stories;
  const storyOk = ([key, targets]) => STORY_KEY.test(key) && Array.isArray(targets) && targets.length > 0 &&
    new Set(targets).size === targets.length && targets.every(t => typeof t === 'string' && TARGET.test(t));
  if (!isObject(stories) || Object.keys(stories).length === 0 || !Object.entries(stories).every(storyOk)) {
    problems.push(problem('stories', where.keyLine('stories')));
  }
  problems.push(...reviewProblems(value, where, problem));
  problems.push(...unknownKeyProblems(value, KEYS, where, problem));
  if (problems.length) return { links: null, problems };

  let cursor = where.keyIndex('stories');
  const parsed = Object.entries(stories).map(([key, targets]) => {
    const index = where.keyIndex(key, cursor);
    cursor = index < 0 ? cursor : index;
    const lines = where.sequence(targets, cursor);
    return { key, line: where.lineAt(cursor), targets: targets.map((t, i) => ({ value: t, line: lines[i].line })) };
  });
  return { links: { stories: parsed, owner: value.owner, checked: value.checked, review_by: value.review_by }, problems: [] };
}

module.exports = { DEMONSTRATES_PATH, KEYS, STORY_KEY, parseDemonstrates };
