/**
 * Sprint 163 PR A (BUG-152): one place says how a community is joined and how many it takes.
 *
 * The bug came back each time a page or a route read the config row's copy of those two. So: naming the copies is
 * allowed only in the files listed here, each with its reason; no screen names a setting that nothing applies; and a
 * service that inserts members locks the community first, or says here why it needn't.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { WITHDRAWN_CONFIG_FIELDS } from '../../services/community-service/src/services/communityConfig';

// The list is a constant; importing it must not open a database pool.
jest.mock('../../services/community-service/src/database/db', () => ({ withTransaction: jest.fn() }));

const root = path.resolve(__dirname, '../..');
type Rule = 'a copy of the join rule' | 'a setting nothing applies' | 'an unlocked admission';

const SCOPE: Record<Rule, RegExp> = {
  'a copy of the join rule': /^(?:services\/[^/]+\/src|apps\/frontend\/src|apps\/mobile|packages\/[^/]+)\/.*\.tsx?$/,
  'a setting nothing applies': /^apps\/(?:frontend\/src|mobile)\/.*\.tsx?$/,
  'an unlocked admission': /^services\/[^/]+\/src\/.*\.ts$/,
};
const BREAKS: Record<Rule, (body: string) => boolean> = {
  'a copy of the join rule': (body) => /\b(?:member_cap|join_approval_required)\b/.test(body),
  'a setting nothing applies': (body) => WITHDRAWN_CONFIG_FIELDS.some((field) => body.includes(field)),
  'an unlocked admission': (body) => /INSERT INTO communities\.members/i.test(body)
    && !/\blockCommunity\(|FROM communities\.communities[^`;]*(?:FOR NO KEY UPDATE|\$\{lock\})/.test(body),
};

const FRONTEND = 'apps/frontend/src';
const COMMUNITY = 'services/community-service/src';
const ALLOWED: Record<Rule, Record<string, string>> = {
  'a copy of the join rule': {
    [`${FRONTEND}/components/community/tabs/ProfileTab.tsx`]: 'Names them in the founder save; what it shows comes from the community.',
    [`${FRONTEND}/components/community/JoinRuleFields.tsx`]: 'The two controls themselves.',
    [`${FRONTEND}/components/CommunityConfigEditor.tsx`]: 'Leaves them out of the configuration it edits.',
    [`${FRONTEND}/lib/admission.ts`]: 'Reads a suggested rule out of a template or a set of answers.',
    [`${FRONTEND}/lib/config-validation.ts`]: 'Checks the cap a founder types.',
    [`${FRONTEND}/lib/trust-model.ts`]: 'Labels for the answers that propose them.',
    [`${FRONTEND}/pages/communities/new.tsx`]: 'Sends copies derived from the founder\'s own choice.',
    [`${FRONTEND}/pages/communities/config-templates.tsx`]: 'A template suggests a cap; no community is involved.',
    [`${FRONTEND}/pages/communities/configs/public.tsx`]: 'The listing\'s values, which the server takes from the community.',
    [`${FRONTEND}/types/community-config.ts`]: 'Types.',
    [`${COMMUNITY}/routes/communities.ts`]: 'Creation: a template\'s suggestion, and copies derived from the stored rule.',
    [`${COMMUNITY}/routes/config.ts`]: 'Saves both on the community and derives the copies from it.',
    [`${COMMUNITY}/services/communityConfig.ts`]: 'admissionMirrors, the one place that derives the copies.',
    [`${COMMUNITY}/services/config-validator.ts`]: 'Checks a cap before it is stored.',
    [`${COMMUNITY}/services/decaySettings.ts`]: 'Derives both in SQL from the community row when it makes a config row.',
  },
  'a setting nothing applies': {
    [`${FRONTEND}/types/community-config.ts`]: 'Optional, for the rows that still carry them.',
  },
  'an unlocked admission': {
    [`${COMMUNITY}/services/fissionService.ts`]: 'Moves existing members into a community the same transaction made.',
    [`${COMMUNITY}/services/fusionService.ts`]: 'Moves existing members into a community the same transaction made.',
    'services/simulation-service/src/fixtures/curatedDemo/baselineWriter.ts': 'Writes the demo\'s own fixture communities.',
  },
};

const RULES = Object.keys(SCOPE) as Rule[];
const breaks = (rule: Rule, file: string, body: string) => SCOPE[rule].test(file) && BREAKS[rule](body);

const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0')
  .filter((file) => RULES.some((rule) => SCOPE[rule].test(file)) && !/\/(?:tests|__tests__)\//.test(file));
const files = tracked.map((file) => ({ file, body: readFileSync(path.join(root, file), 'utf8') }));

it.each(RULES)('%s is only where its reason is written down, and every reason is still needed', (rule) => {
  expect(files.filter(({ file, body }) => breaks(rule, file, body)).map(({ file }) => file).sort()).toEqual(Object.keys(ALLOWED[rule]).sort());
  expect(Object.values(ALLOWED[rule]).every((reason) => reason.trim().length > 0)).toBe(true);
});

it.each<[Rule, string, string]>([
  ['a copy of the join rule', `${FRONTEND}/components/Badge.tsx`, '{config.join_approval_required && <span>Ask to join</span>}'],
  ['a copy of the join rule', 'services/feed-service/src/db.ts', 'SELECT cc.member_cap FROM communities.community_configs cc'],
  ['a setting nothing applies', `${FRONTEND}/pages/x.tsx`, 'label="Lockout" value={config.new_member_karma_lockout_days}'],
  ['an unlocked admission', 'services/auth-service/src/join.ts', 'await q(`INSERT INTO communities.members (community_id) VALUES ($1)`)'],
])('catches %s in %s', (rule, file, body) => expect(breaks(rule, file, body)).toBe(true));

it('accepts an admission that locks the community first', () => {
  expect(breaks('an unlocked admission', 'services/x/src/a.ts', 'await lockCommunity(q, id); q(`INSERT INTO communities.members (a)`)')).toBe(false);
});
