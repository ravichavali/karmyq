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
import { EXPLORE_LINK, ROUTES } from '../../src/lib/landingRoutes';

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
    phrase: /shows how each step looks/i,
    why: 'The demo shows one neighbor-help story and one provider story, not every step (frontend pages/demo.tsx).',
  },
  {
    phrase: /keeps everyone|keeps every member/i,
    why: 'A merger keeps the active members of both communities (fusionService.ts selects status = active).',
  },
  {
    phrase: /members can propose a split|its members can propose a split/i,
    why: 'Only an admin can open a split proposal; members vote (community-service routes/splits.ts).',
  },
  {
    phrase: /full trust history of its members/i,
    why: 'A split carries karma and within-group bonds, with a sister link across (fissionService.ts).',
  },
  {
    phrase: /built enough trust across their boundary/i,
    why: 'Admins of both communities propose a merger; there is no cross-boundary trust test (routes/fusions.ts).',
  },
  {
    phrase: /No one sees a number\./,
    why: 'You can opt in to see your own score (frontend profile.tsx).',
  },
  {
    phrase: /must meet a minimum trust score before they can offer|cannot arrive and immediately offer paid work|let trusted members offer paid work/i,
    why: 'Anyone can create a provider profile; the floor (0 by default) gates who a community shows (providerReachService.ts).',
  },
  {
    phrase: /Karma records are never deleted/i,
    why: 'A user\'s karma records are deleted with the user (karma_records_user_id_fkey ON DELETE CASCADE).',
  },
  {
    phrase: /cannot hold a governance role before/i,
    why: 'Admins can assign roles by hand (community-service utils/staffTransitions.ts).',
  },
  {
    phrase: /The system, over time, learns the difference/i,
    why: 'Trust calibration is a design aim, not a guarantee.',
  },
  {
    phrase: /never broadcast to the community|acts are never broadcast/i,
    why: 'The community pulse can name recent helpers and show counts without showing private feedback.',
  },
  {
    phrase: /if it passes, two daughter communities form|if both pass they become one|if both pass, the merged community/i,
    why: 'Successful split or fusion votes approve proposals; an admin must execute them.',
  },
  {
    phrase: /ratify it while they are still members/i,
    why: 'Ratifiers must be active members of the original electorate, not merely still members.',
  },
  {
    phrase: /fading never deletes a karma record, but each act contributes less/i,
    why: 'A community can disable karma fading; weight then stays constant.',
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

  test('the how-it-works description does not say there are no scores at all', () => {
    const howItWorks = ROUTES.find((r) => r.key === 'how-it-works');
    expect(howItWorks?.description).toContain('trust without public scores');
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
