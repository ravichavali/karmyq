import { createHash, randomBytes } from 'node:crypto';
import MailComposer from 'nodemailer/lib/mail-composer';
import { neverWriteTo, type Query } from '@karmyq/shared';
import { allowsActivityEmail, holdSwitches } from '../services/preferences';
import type { MailSettings } from './settings';

/** Every kind of email. The database holds the same list (email_outbox_kind_check), so no other kind can be queued. */
export const ACCOUNT_KINDS = ['confirm_email', 'reset_password'] as const;
export const ACTIVITY_KINDS = ['offer_received', 'offer_accepted'] as const;
export type EmailKind = typeof ACCOUNT_KINDS[number] | ActivityKind;
export type ActivityKind = typeof ACTIVITY_KINDS[number];
export const isActivity = (kind: EmailKind): kind is ActivityKind => (ACTIVITY_KINDS as readonly string[]).includes(kind);

export interface OutboxRow { id: string; user_id: string; kind: EmailKind; subject_id: string | null }

export interface EmailMessage { to: string; subject: string; lines: Array<string | { text: string; url: string }>; offKey?: string }

/** Why a queued message isn't sent after all. */
export class Dropped extends Error {}

const LINKS = {
  confirm_email: { page: 'confirm-email', lasts: '7 days' },
  reset_password: { page: 'reset-password', lasts: '1 hour' },
} as const;

interface Exchange { ask_id: string; title: string; is_directed: boolean; requester_id: string; helper_id: string; status: string }

/**
 * The exchange that an activity message is about: an ordinary match, or a provider's offer. With `hold`, its state can't
 * change until the transaction ends: withdrawing an offer then waits for the message that is leaving, or comes first.
 */
async function exchangeOf(q: Query, id: string | null, hold = ''): Promise<Exchange | undefined> {
  for (const [table, helper] of [['requests.matches', 'responder_id'], ['provider.offers', 'provider_user_id']]) {
    const { rows } = await q(
      `SELECT ask.id AS ask_id, ask.title, ask.is_directed, ask.requester_id, found.${helper} AS helper_id, found.status
       FROM ${table} AS found JOIN requests.help_requests AS ask ON ask.id = found.request_id
       WHERE found.id = $1 ${hold && 'FOR SHARE OF found'}`,
      [id]
    );
    if (rows.length) return rows[0];
  }
  return undefined;
}
/** The states in which each message is still true. */
const STILL_TRUE: Record<ActivityKind, readonly string[]> = {
  offer_received: ['proposed', 'pending'],
  offer_accepted: ['matched', 'accepted'],
};

/** The other person of the exchange, who the message will name. Null for account email, or when the exchange is gone. */
export async function personNamed(q: Query, row: OutboxRow): Promise<string | null> {
  if (!isActivity(row.kind)) return null;
  const subject = await exchangeOf(q, row.subject_id);
  if (!subject) return null;
  return subject.requester_id === row.user_id ? subject.helper_id : subject.requester_id;
}

interface Account { stored: string; email: string; email_confirmed_at: Date | null }

/** Read what the message needs, under the delivery gate's locks, or throw Dropped when it may no longer go. */
export async function loadMessage(q: Query, row: OutboxRow, settings: MailSettings): Promise<EmailMessage> {
  // An old account may hold its address with a space around it. Links are tied to the address as it is stored.
  const { rows: [account] } = await q(
    'SELECT email AS stored, btrim(email) AS email, email_confirmed_at FROM auth.users WHERE id = $1', [row.user_id]);
  if (neverWriteTo(account.email)) throw new Dropped('never_written_to');
  return isActivity(row.kind)
    ? activityMessage(q, { ...row, kind: row.kind }, account, settings)
    : accountMessage(q, { ...row, kind: row.kind }, account, settings);
}

async function accountMessage(
  q: Query, row: OutboxRow & { kind: keyof typeof LINKS }, account: Account, { site }: MailSettings
): Promise<EmailMessage> {
  if (row.kind === 'confirm_email' && account.email_confirmed_at) throw new Dropped('already_confirmed');
  // The link is made here, just before it is sent: it exists in this process and in the email, and only its hash is kept.
  // An earlier link stays good, because a retry may follow a message that did arrive.
  const token = randomBytes(32).toString('hex');
  const { page, lasts } = LINKS[row.kind];
  await q(
    `INSERT INTO auth.account_tokens (user_id, purpose, token_hash, email, expires_at)
     VALUES ($1, $2, $3, $4, now() + $5::interval)`,
    [row.user_id, row.kind, createHash('sha256').update(token).digest('hex'), account.stored, lasts]
  );
  const url = `${site}/${page}#${token}`;
  return row.kind === 'confirm_email' ? {
    to: account.email,
    subject: 'Confirm your email for Karmyq',
    lines: [
      `Please confirm that ${account.email} is yours. Then you can get back in if you forget your password.`,
      { text: 'Confirm your email', url },
      `This link works for ${lasts}. If you didn't sign up for Karmyq, you can ignore this message.`,
    ],
  } : {
    to: account.email,
    subject: 'Reset your Karmyq password',
    lines: [
      `Someone asked to reset the password of the Karmyq account ${account.email}. If it was you, choose a new one here:`,
      { text: 'Choose a new password', url },
      `This link works for ${lasts} and can be used once. If it wasn't you, you can ignore this message: nothing has changed.`,
    ],
  };
}

async function activityMessage(
  q: Query, row: OutboxRow & { kind: ActivityKind }, account: Account, { site }: MailSettings
): Promise<EmailMessage> {
  if (!account.email_confirmed_at) throw new Dropped('not_confirmed');
  const offKey = await holdSwitches(q, row.user_id);
  if (!(await allowsActivityEmail(q, row.user_id, row.kind))) throw new Dropped('switched_off');
  const subject = await exchangeOf(q, row.subject_id, 'hold');
  if (!subject || !STILL_TRUE[row.kind].includes(subject.status)) throw new Dropped('no_longer_true');

  const mine = subject.requester_id === row.user_id;
  const { rows: [other] } = await q('SELECT name FROM auth.users WHERE id = $1', [mine ? subject.helper_id : subject.requester_id]);
  if (!other) throw new Dropped('no_longer_true');
  const name = oneLine(other.name);
  const ask = subject.is_directed ? `${mine ? 'your' : 'their'} private ask` : `“${oneLine(subject.title)}”`;

  const url = `${site}/requests/${subject.ask_id}`;
  const words = row.kind === 'offer_received'
    ? { subject: 'Someone offered to help you', line: `${name} offered to help with ${ask}.`, link: 'See the offer' }
    : mine
      ? { subject: 'Someone will help you', line: `${name} agreed to help with ${ask}.`, link: 'See the exchange' }
      : { subject: 'Your offer was accepted', line: `${name} accepted your offer to help with ${ask}.`, link: 'See the exchange' };
  return { to: account.email, subject: words.subject, lines: [words.line, { text: words.link, url }], offKey };
}

/** A name or a title goes into one line, whatever was typed. */
const oneLine = (words: string): string => words.replace(/\s+/g, ' ').trim();
const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The bytes to send: plain text, and the same words as simple HTML. */
export async function composeEmail(row: OutboxRow, message: EmailMessage, settings: MailSettings): Promise<Buffer> {
  const offPage = message.offKey && `${settings.site}/email-off#${message.offKey}`;
  const lines: EmailMessage['lines'] = [...message.lines, ...(offPage
    ? ['You get this because someone is waiting for you on Karmyq.', { text: 'Turn off emails like this', url: offPage }] : [])];
  const mail = new MailComposer({
    from: settings.from,
    to: message.to,
    subject: message.subject,
    messageId: `<${row.id}@${settings.fromAddress.split('@')[1]}>`,
    text: `${lines.map((line) => (typeof line === 'string' ? line : `${line.text}:\n${line.url}`)).join('\n\n')}\n`,
    html: `<!doctype html><html lang="en"><body>${lines.map((line) => `<p>${typeof line === 'string'
      ? escapeHtml(line) : `<a href="${escapeHtml(line.url)}">${escapeHtml(line.text)}</a>`}</p>`).join('')}</body></html>`,
    headers: {
      'Auto-Submitted': 'auto-generated',
      // One press in the mail program (RFC 8058). The provider posts to this address, so the key has to be in it: it can
      // only turn one member's email off.
      ...(message.offKey && {
        'List-Unsubscribe': `<${settings.site}/api/notifications/email-off?key=${message.offKey}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      }),
    },
    // Nothing in a message may make this server read a file or fetch an address.
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  return mail.compile().build();
}
