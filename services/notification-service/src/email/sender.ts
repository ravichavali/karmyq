import { deliver } from '@karmyq/shared';
import pool, { query } from '../database/db';
import { MailFailure } from './connection';
import { MailHealth, MailLease } from './lease';
import { composeEmail, Dropped, isActivity, loadMessage, OutboxRow, personNamed } from './messages';
import { claimNext, finish, hadEnough, Outcome, tidy } from './outbox';

const LOOK_EVERY_MS = 5_000;
const TIDY_EVERY_MS = 60_000;

/** Who was refused for a policy since the last message that went. */
const forbidden = new Set<string>();
/**
 * Does this refusal mean that email doesn't work, for anyone? A refused recipient or an unwanted text doesn't: a member
 * writes the title and the name that an activity email shows, and must not be able to switch email off for everyone with
 * them. An account email has only our own words, so when its text is refused, it is us. And a policy that refuses three
 * people in a row is about us too.
 */
function endsThePromise(row: OutboxRow, { about, code }: MailFailure): boolean {
  if (about === 'message') return !isActivity(row.kind);
  if (code !== 'address_forbidden') return about === 'service';
  return forbidden.add(row.user_id).size >= 3;
}

/** Send one claimed message through the delivery gate, and say what became of it. */
async function sendOne(lease: MailLease, row: OutboxRow): Promise<Outcome> {
  const held = lease.current;
  if (!held) return { state: 'queued', code: 'not_sender' };
  if (!isActivity(row.kind) && await hadEnough(query, row)) return { state: 'dropped', code: 'had_enough' };

  let dropped = 'account_gone';
  try {
    const actor = await personNamed(query, row);
    if (isActivity(row.kind) && !actor) return { state: 'dropped', code: 'no_longer_true' };
    const sent = await deliver(pool, {
      channel: 'email',
      recipient: row.user_id,
      actor,
      load: async (q) => {
        try {
          const message = await loadMessage(q, row, held.settings);
          return { to: message.to, raw: await composeEmail(row, message, held.settings) };
        } catch (error) {
          if (!(error instanceof Dropped)) throw error;
          dropped = error.message;
          return undefined;
        }
      },
    }, ({ to, raw }, signal) => held.mail.send({ from: held.settings.fromAddress, to, raw }, signal));
    if (!sent) return { state: 'dropped', code: dropped };
    lease.messageSent();
    forbidden.clear();
    return { state: 'sent' };
  } catch (error) {
    if (!(error instanceof MailFailure)) throw error;
    if (error.about === 'connection') await lease.reconnect();
    else if (endsThePromise(row, error)) await lease.giveUp(error);
    return { state: error.permanent ? 'failed' : 'queued', code: error.code };
  }
}

/** Everything that is due, one message at a time, for as long as this process is the sender. */
export async function sendDue(lease: MailLease, stopping = () => false): Promise<void> {
  while (lease.current && !stopping()) {
    const row = await claimNext(query, lease.current.settings.dailyLimit);
    if (!row) return;
    let outcome: Outcome;
    try {
      outcome = await sendOne(lease, row);
    } catch (error) {
      console.error(`Email ${row.id} (${row.kind}) could not be sent:`, error instanceof Error ? error.message : 'unknown');
      outcome = { state: 'queued', code: 'our_error' };
    }
    await finish(query, row, outcome);
    console.log(`Email ${row.id} (${row.kind}): ${outcome.state}${'code' in outcome ? `, ${outcome.code}` : ''}`);
  }
}

export interface MailSender {
  state(): MailHealth;
  /** Waits for the pass under way, then gives the lease up. */
  stop(): Promise<void>;
}

/** The only code that sends email (Sprint 164). With no settings it starts, says `off` and does nothing else. */
export function startMailSender(lease = new MailLease()): MailSender {
  lease.start();
  let underWay: Promise<unknown> | undefined;
  let tidiedAt = 0;
  let stopping = false;
  const pass = async () => {
    if (Date.now() - tidiedAt > TIDY_EVERY_MS) { tidiedAt = Date.now(); await tidy(query); }
    await sendDue(lease, () => stopping);
  };
  const timer = setInterval(() => {
    underWay ??= pass()
      .catch((error) => console.error('Email pass failed:', error))
      .finally(() => { underWay = undefined; });
  }, LOOK_EVERY_MS);
  timer.unref();
  return {
    state: () => lease.state,
    stop: async () => {
      stopping = true;
      clearInterval(timer);
      await underWay;
      await lease.stop();
    },
  };
}
