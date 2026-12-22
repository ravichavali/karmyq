/**
 * Sprint 160 PR B — visitor copy must not say more than the code does.
 *
 * Codex round 1 on PR 367 found the public pages promising behavior the platform
 * doesn't have. Each phrase below is a claim that was on karmyq.org and is false
 * today, with the code that shows it. If the code changes so that a claim becomes
 * true, change the code first, then this list. Pure data contract, no React.
 */

import * as fs from 'fs';
import * as path from 'path';
import { allRouteText } from '../../src/lib/landingContent';
import { EXPLORE_LINK } from '../../src/lib/landingRoutes';

const OVERSTATED: Array<{ phrase: RegExp; why: string }> = [
  {
    phrase: /try all of it in the live demo/i,
    why: 'The demo is read-only (landingRoutes EXPLORE_LINK, frontend demo session); visitors can only see it.',
  },
  {
    phrase: /ratified by existing role-holders/i,
    why: 'Ratification is an equal vote of the other active members (community-service governanceDb.ts).',
  },
  {
    phrase: /starts from a portion of what you've built elsewhere/i,
    why: 'Carried trust is a conditional floor: carry enabled, no recent local interactions (reputation-service karmaService.ts).',
  },
  {
    phrase: /sovereign — up to 150 members/i,
    why: 'The 150 cap applies at creation; a merger keeps every member (community-service fusionService.ts).',
  },
  {
    phrase: /communities divide rather than swell/i,
    why: 'Splitting is a member vote, and a merged community can pass 150 (fusionService.ts).',
  },
  {
    phrase: /interaction details expire|not a ledger of them/i,
    why: 'Forgetting anonymizes the words of an exchange; the match and karma stay (cleanup-service memoryRetentionJob.ts).',
  },
  {
    phrase: /no star ratings to optimize|void filled by a star rating/i,
    why: 'Provider profiles show client star reviews (frontend pages/providers/[id].tsx).',
  },
];

describe('Sprint 160 — visitor copy matches what is built', () => {
  const text = allRouteText();

  test.each(OVERSTATED)('does not claim: $phrase', ({ phrase, why }) => {
    const match = text.match(phrase);
    expect({ found: match ? match[0] : null, why }).toEqual({ found: null, why });
  });

  test('the join form sends visitors to the read-only demo by its pinned link and label', () => {
    const form = fs.readFileSync(
      path.join(__dirname, '../../src/components/landing/JoinForm.tsx'),
      'utf8',
    );
    expect(form).not.toMatch(/Try the live demo/);
    expect(form).toContain('href={EXPLORE_LINK.href}');
    expect(form).toContain('{EXPLORE_LINK.label}');
    expect(EXPLORE_LINK.label).toBe('Explore the live demo');
  });
});
