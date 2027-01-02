/**
 * Sprint 164: a notice that names someone stores that person's id, and one that quotes something stores the id of what
 * it quotes. Leaving (PR B) and blocking (PR C) find it by those, so a notice without them could never be taken back.
 */
const mockQuery = jest.fn();
const mockRelease = jest.fn();
jest.mock('../../src/database/db', () => ({
  query: (...args: unknown[]) => mockQuery(...args),
  getClient: async () => ({ query: (...args: unknown[]) => mockQuery(...args), release: mockRelease }),
}));
import { createNotification, notificationEmitter, updateGlobalPreferences } from '../../src/services/notificationService';
import { notificationTemplates, type NotificationType } from '../../src/templates/notificationTemplates';

const types = Object.keys(notificationTemplates) as NotificationType[];

/** The fields that a template's words read, whichever way it goes. */
function wordsOf(type: NotificationType): string[] {
  const read = new Set<string>();
  const { title, body } = notificationTemplates[type];
  for (const filled of [true, false]) {
    const data = new Proxy({}, {
      get: (_target, name) => {
        if (typeof name !== 'string') return undefined;
        read.add(name);
        return filled ? '2027-01-07T15:04:00.000Z' : undefined;
      },
    });
    for (const write of [title, body]) try { write(data); } catch { /* it needs the field that it has just read */ }
  }
  return [...read].sort();
}

const PERSON = /^(?:actor|requester|responder|provider|user|inviter|sender|reviewer|proposer|commenter|from|helper)\w*name$/;
/** Whose words each field is. A new field that holds someone's words has to be added here, with the id of its source. */
const QUOTED: Record<string, string> = {
  request_title: 'request_id', review_excerpt: 'review_id', message: 'membership_id',
};

// Whoever or whatever cancelled it: a word that depends on anything could give the cause away.
it('a cancelled exchange has one set of words, which reads nothing', () => {
  expect(wordsOf('match_cancelled')).toEqual([]);
});

it.each(types)('%s says whom it names and what it quotes', (type) => {
  const words = wordsOf(type);
  const { names, quotes } = notificationTemplates[type];
  // The dibs notices carry a line that the handler writes, with the person's name in it.
  const named = words.some((word) => PERSON.test(word)) || /^dibs_(?:submitted|accepted|declined)$/.test(type);
  const quoted = type.startsWith('dibs_') ? [] : words.flatMap((word) => QUOTED[word] ?? []);
  expect({ type, names, quotes: [...quotes].sort() }).toEqual({ type, names: named ? 'actor' : 'nobody', quotes: [...new Set(quoted)].sort() });
});

it('no template can send an email: that is decided by the kinds in src/email/messages.ts', () => {
  expect(types.filter((type) => notificationTemplates[type].channels.email)).toEqual([]);
});

describe('createNotification', () => {
  beforeEach(() => {
    mockQuery.mockReset().mockImplementation(async (sql: string) => ({ rows: /INSERT INTO notifications\.notifications/.test(sql) ? [{ id: 'n' }] : [] }));
    mockRelease.mockReset();
  });
  const notice = { user_id: 'U', type: 'match_created' as const, actor_id: 'H', data: { match_id: 'm', request_id: 'r', request_title: 't', responder_name: 'Ben' } };
  const statements = () => mockQuery.mock.calls.map(([sql]) => String(sql).replace(/\s+/g, ' ').trim());

  it.each([
    ['names someone without saying who', { ...notice, actor_id: null }],
    ['says who, though its words name nobody', { ...notice, type: 'match_cancelled' as const }],
    ['quotes a title without saying whose', { ...notice, data: { ...notice.data, request_id: undefined } }],
  ])('refuses a notice that %s, before it touches the database', async (_name, wrong) => {
    await expect(createNotification(wrong as any)).rejects.toThrow(/actor_id|request_id/);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('does everything in one transaction, and says so only after the commit', async () => {
    const said: string[] = [];
    const listen = () => { said.push(statements()[statements().length - 1]); };
    notificationEmitter.on('notification', listen);
    await createNotification({ ...notice, email: { kind: 'offer_received', subject_id: 'm' } });
    notificationEmitter.off('notification', listen);
    const order = statements();
    expect([order[0], order[order.length - 1]]).toEqual(['BEGIN', 'COMMIT']);
    expect(order.filter((sql) => /INSERT INTO notifications\.notifications|notifications\.queue_email\(/.test(sql))).toHaveLength(2);
    expect(said).toEqual(['COMMIT']);
    const [, values] = mockQuery.mock.calls.find(([sql]) => /INSERT INTO notifications\.notifications/.test(sql))!;
    expect(JSON.parse(values[4])).toMatchObject({ actor_id: 'H', request_id: 'r' });
    expect(mockRelease).toHaveBeenCalledTimes(1);
  });

  it('tells nobody when it is rolled back', async () => {
    const heard = jest.fn();
    notificationEmitter.on('notification', heard);
    mockQuery.mockImplementation(async (sql: string) => {
      if (sql === 'COMMIT') throw new Error('connection lost');
      return { rows: /INSERT INTO notifications\.notifications/.test(sql) ? [{ id: 'n' }] : [] };
    });
    await expect(createNotification(notice)).rejects.toThrow('connection lost');
    notificationEmitter.off('notification', heard);
    expect(heard).not.toHaveBeenCalled();
    expect(statements()).toContain('ROLLBACK');
  });
});

it('a first save of one switch leaves the others on, email included', async () => {
  mockQuery.mockReset().mockResolvedValue({ rows: [{}] });
  await updateGlobalPreferences('U', { push_enabled: false });
  const [sql, values] = mockQuery.mock.calls[0];
  expect(values).toEqual(['U', null, false, null]);
  expect(sql).toMatch(/COALESCE\(\$4::boolean, true\)/);
  expect(sql).toMatch(/email_enabled = COALESCE\(\$4::boolean, mine\.email_enabled\)/);
});
