/**
 * Sprint 153 (ADR-111, R4): people-data responses are projected through a per-audience allowlist.
 * A field nobody allowed is dropped, so a column added to a query stays hidden until someone lists it.
 */
import {
  PERSON_AUDIENCES,
  PERSON_FIELD_ALLOWLISTS,
  PERSON_NESTED_TYPES,
  PERSON_ROW_TYPES,
  allowedPersonFields,
  audiencesFor,
  keysOutsideAllowlists,
  projectPersonRow,
  projectPersonRows,
  type PersonAudience,
  type PersonRowType,
} from '../personFields';

const everyField = (type: PersonRowType): Record<string, unknown> => {
  const row: Record<string, unknown> = {};
  for (const audience of PERSON_AUDIENCES) {
    for (const key of allowedPersonFields(type, [audience])) row[key] = `${key}-value`;
  }
  // A nested person field holds an object (a string there is dropped, see the nested tests).
  for (const key of Object.keys(PERSON_NESTED_TYPES[type] ?? {})) row[key] = { id: 'n1' };
  return row;
};

describe('person field allowlists (R4)', () => {
  it('defines an allowlist for every row type, with non_member as the narrowest audience', () => {
    for (const type of PERSON_ROW_TYPES) {
      expect(PERSON_FIELD_ALLOWLISTS[type]).toBeDefined();
      const narrow = allowedPersonFields(type, ['non_member']);
      for (const audience of PERSON_AUDIENCES) {
        const wider = allowedPersonFields(type, [audience]);
        for (const key of narrow) expect(wider).toContain(key);
      }
    }
  });

  it.each(PERSON_ROW_TYPES.flatMap((type) => PERSON_AUDIENCES.map((audience) => [type, audience] as const)))(
    '%s for %s returns exactly the allowlisted keys and drops an unknown key',
    (type, audience) => {
      const row = { ...everyField(type), unexpected_column: 'secret', user_email: 'x@example.test' };
      const allowed = allowedPersonFields(type, [audience]);
      const projected = projectPersonRow(type, [audience], row);
      expect(Object.keys(projected).sort()).toEqual(
        allowed.filter((key) => key in row).sort(),
      );
      expect(projected).not.toHaveProperty('unexpected_column');
      if (!allowed.includes('user_email')) expect(projected).not.toHaveProperty('user_email');
    },
  );

  it('an unknown audience gets the narrowest list', () => {
    for (const type of PERSON_ROW_TYPES) {
      const row = everyField(type);
      const unknown = projectPersonRow(type, ['stranger' as PersonAudience], row);
      expect(unknown).toEqual(projectPersonRow(type, ['non_member'], row));
      expect(projectPersonRow(type, [], row)).toEqual(projectPersonRow(type, ['non_member'], row));
    }
  });

  it('an unknown row type projects to an empty object', () => {
    expect(projectPersonRow('not_a_row' as PersonRowType, ['admin'], { id: '1', name: 'A' })).toEqual({});
  });

  it('several audiences combine as the union of their lists', () => {
    const row = everyField('member');
    const both = projectPersonRow('member', ['moderator', 'self'], row);
    for (const key of allowedPersonFields('member', ['moderator'])) expect(both).toHaveProperty(key);
    for (const key of allowedPersonFields('member', ['self'])) expect(both).toHaveProperty(key);
  });

  it('keeps a member\'s email and inviter from another ordinary member (red case)', () => {
    const row = {
      id: 'm1', user_id: 'u2', role: 'member', status: 'active', joined_at: 'now', user_name: 'Bea',
      layer: 'inner_circle', user_email: 'bea@example.test', invited_by: 'u3', invited_by_name: 'Cy',
      join_request_message: 'hi',
    };
    const asMember = projectPersonRow('member', ['member'], row);
    expect(asMember).toEqual({
      id: 'm1', user_id: 'u2', role: 'member', status: 'active', joined_at: 'now', user_name: 'Bea',
      layer: 'inner_circle',
    });
    const asModerator = projectPersonRow('member', ['moderator'], row);
    expect(asModerator).not.toHaveProperty('invited_by');
    expect(asModerator).not.toHaveProperty('invited_by_name');
    expect(asModerator).not.toHaveProperty('user_email');
    expect(projectPersonRow('member', ['admin'], row)).toEqual(row);
    expect(projectPersonRow('member', ['self'], row)).toEqual(row);
    expect(projectPersonRow('member', ['non_member'], row)).toEqual({});
  });

  it('keeps creator fields off a community row for a non-member', () => {
    const row = { id: 'c1', name: 'Garden', current_members: 12, creator_id: 'u1', creator_name: 'Ann' };
    expect(projectPersonRow('community', ['non_member'], row)).toEqual({ id: 'c1', name: 'Garden', current_members: 12 });
    expect(projectPersonRow('community', ['member'], row)).toEqual(row);
  });

  it('a dibs candidate never carries a trust or ranking score, and a non-member gets nothing', () => {
    const row = { providerId: 'p1', displayName: 'Ann', trustScore: 0.9, score: 12, trustPath: null, kind: 'neighbor' };
    expect(projectPersonRow('dibs_candidate', ['member'], row)).toEqual({ providerId: 'p1', displayName: 'Ann', trustPath: null, kind: 'neighbor' });
    expect(projectPersonRow('dibs_candidate', ['non_member'], row)).toEqual({});
  });

  it('a request card carries its requester and community names (P6) and drops unlisted fields', () => {
    const row = { request_id: 'r1', requester_name: 'Ann', community_name: 'Garden', requester_email: 'ann@example.test' };
    expect(projectPersonRow('request_card', ['member'], row)).toEqual({ request_id: 'r1', requester_name: 'Ann', community_name: 'Garden' });
    expect(projectPersonRow('request_card', ['non_member'], row)).toEqual({});
  });

  it('a path in context carries no score or cache fields, and its nodes no contact details', () => {
    const path = { degrees_of_separation: 2, path: [], connection_type: 'exchange', scope: 'community', cached: true, trust_score: 0.7 };
    expect(projectPersonRow('trust_path', ['member'], path)).toEqual({ degrees_of_separation: 2, path: [], connection_type: 'exchange', scope: 'community' });
    expect(projectPersonRow('trust_path_node', ['member'], { id: 'u1', name: 'Jo', email: 'jo@example.test', invited_at: 't' })).toEqual({ id: 'u1', name: 'Jo', invited_at: 't' });
  });

  describe('nested person fields', () => {
    it('cuts a nested object through its own row type', () => {
      const sent = projectPersonRow('invitation_sent', ['self'], {
        id: 'i1', invitee: { id: 'u2', name: 'Bo', email: 'bo@example.test', invited_by: 'u9' },
      });
      expect(sent).toEqual({ id: 'i1', invitee: { id: 'u2', name: 'Bo' } });
      const received = projectPersonRow('invitation_received', ['self'], {
        id: 'i2', inviter: { id: 'u3', name: 'Cy', karma: 80 },
      });
      expect(received).toEqual({ id: 'i2', inviter: { id: 'u3', name: 'Cy' } });
    });

    it('cuts each object in a nested array and drops items that are not objects', () => {
      const card = projectPersonRow('trust_card', ['member'], {
        targetUser: { id: 'u1', name: 'Jo', email: 'jo@example.test' },
        trustPath: [{ id: 'u1', name: 'Jo', karma: 9 }, 'raw', null],
        invitationPath: null,
        degrees: 1,
      });
      expect(card).toEqual({
        targetUser: { id: 'u1', name: 'Jo' },
        trustPath: [{ id: 'u1', name: 'Jo' }],
        invitationPath: null,
        degrees: 1,
      });
    });

    it('drops a nested field whose value is neither an object, an array nor null', () => {
      expect(projectPersonRow('invitation_sent', ['self'], { id: 'i1', invitee: 'u2' })).toEqual({ id: 'i1' });
    });

    it('reads nested rows at non_member when the parent is seen at non_member', () => {
      // A conversation is empty for a non-member; a nested projection never widens what the parent allows.
      expect(projectPersonRow('conversation', ['non_member'], { id: 'c1', last_message: { id: 'm1' } })).toEqual({});
      expect(projectPersonRow('conversation_message', ['member'], {
        id: 'm1', sender: { id: 'u1', name: 'Jo', email: 'jo@example.test' }, sender_email: 'jo@example.test',
      })).toEqual({ id: 'm1', sender: { id: 'u1', name: 'Jo' } });
    });

    it('names only row types that exist', () => {
      for (const nested of Object.values(PERSON_NESTED_TYPES)) {
        for (const inner of Object.values(nested ?? {})) expect(PERSON_ROW_TYPES).toContain(inner);
      }
    });
  });

  it('projectPersonRows maps each row with its own audiences', () => {
    const rows = [
      { user_id: 'u1', user_name: 'Ann', user_email: 'ann@example.test' },
      { user_id: 'u2', user_name: 'Bea', user_email: 'bea@example.test' },
    ];
    const out = projectPersonRows('member', rows, (row) => audiencesFor('member', row.user_id === 'u1'));
    expect(out[0]).toHaveProperty('user_email');
    expect(out[1]).not.toHaveProperty('user_email');
  });
});

describe('audiencesFor', () => {
  it('maps a live role to its audience and fails closed', () => {
    expect(audiencesFor(null, false)).toEqual(['non_member']);
    expect(audiencesFor(undefined, false)).toEqual(['non_member']);
    expect(audiencesFor('owner' as any, false)).toEqual(['non_member']);
    expect(audiencesFor('member', false)).toEqual(['member']);
    expect(audiencesFor('moderator', false)).toEqual(['moderator']);
    expect(audiencesFor('admin', false)).toEqual(['admin']);
    expect(audiencesFor('member', true)).toEqual(['member', 'self']);
    expect(audiencesFor(null, true)).toEqual(['non_member', 'self']);
  });
});

describe('keysOutsideAllowlists (Codex PR round 2: the response test helper)', () => {
  const ME = 'u-me';
  const member = { viewer: { id: ME, audiences: ['member'] as PersonAudience[] } };

  it('passes a response that carries only allowlisted and envelope keys', () => {
    const body = { success: true, data: { items: [{ id: 'i', name: 'Sam' }] } };
    expect(keysOutsideAllowlists(body, ['person_ref'], { ...member, envelope: ['items'] })).toEqual([]);
  });

  it('names every key no listed allowlist permits, at any depth (red case)', () => {
    const body = { success: true, data: [{ id: 'i', name: 'Sam', email: 'x@example.test', extra: { probe: 1 } }] };
    expect(keysOutsideAllowlists(body, ['person_ref'], member)).toEqual(['data[0].email', 'data[0].extra']);
  });

  it('walks nested row types and leaves opaque values alone', () => {
    const invitation = { inviter_id: ME, invitee: { id: 'u', name: 'Ana', email: 'leak@example.test' } };
    expect(keysOutsideAllowlists(invitation, ['invitation_sent'], { viewer: { id: ME, audiences: ['member', 'self'] } }))
      .toContain('invitee.email');
    const body = { data: { items: [{ request_id: 'r', payload: { anything: true }, requester_id: 'u' }] } };
    expect(keysOutsideAllowlists(body, ['request_card'], member)).toEqual([]);
  });

  it("passes a self-only field on the viewer's own row and fails it on another person's (red case)", () => {
    const body = { participants: [{ id: ME, name: 'Me', email: 'me@example.test' }, { id: 'u-them', name: 'Them', email: 'them@example.test' }] };
    expect(keysOutsideAllowlists(body, ['conversation'], member)).toEqual(['participants[1].email']);
  });

  it("checks the viewer's own audience, so an admin-only field fails for a member (red case)", () => {
    const row = { user_id: 'u-other', user_name: 'Other', user_email: 'other@example.test' };
    expect(keysOutsideAllowlists(row, ['member'], { viewer: { id: ME, audiences: ['admin'] } })).toEqual([]);
    expect(keysOutsideAllowlists(row, ['member'], member)).toEqual(['user_email']);
  });

  it('throws on an unknown row type, including a prototype key', () => {
    expect(() => keysOutsideAllowlists({}, ['nope' as never], member)).toThrow(/unknown row type/);
    expect(() => keysOutsideAllowlists({}, ['constructor' as never], member)).toThrow(/unknown row type/);
  });
});

