# ADR-115: Account Email and Signing Out Everywhere
**Nav group**: foundation
**Nav order**: 200

**Status**: Accepted
**Date**: 2027-01-02
**Sprint**: 164, PR A
**Deciders**: Karmyq maintainer
**Related**: [ADR-052](ADR-052-security-hardening.md), [ADR-076](ADR-076-founding-circle-intake.md), [ADR-101](ADR-101-per-consumer-event-queues.md), [ADR-102](ADR-102-live-membership-authorization.md)

## In plain words

We decided that Karmyq can send you email, and that it should send very little of it.

There are four kinds. Two are about your account: a link to confirm your address, and a link to choose a new password. Two are about people: someone offered to help you, or an offer was accepted. There is no weekly summary. One switch, and a link in each of the last two, turns those off.

Why it matters: until now, a forgotten password meant a lost account. Someone who wasn't looking at the app also missed an offer of help.

What it means for you: a new password signs the account out on every device. The next press there is refused, and a screen that is only open closes its connection within a minute. Opening a link in an email never does anything by itself. You press a button.

Karmyq only offers an email when it can send one right now. If email is off or broken, the page says so.

We also decided that our internal waiting lists carry only numbers that point at things. They never carry your name, your words or your address.

Does it still hold? Accepted for Sprint 164. Email stays off until the maintainer adds the settings of a mail service.

## For builders

### Context

- No code sent email, so there was no way back into an account, and `email_enabled` was stored but never read.
- A signature alone made an access token good. community-service handed out tokens that lasted seven days after a join, a leave or a new community, so "sign out everywhere" could not have worked.
- Queue jobs held titles, names, messages and addresses, and Redis kept failed ones for good.
- Two later parts of Sprint 164, leaving Karmyq and blocking, need one place that decides whether a message may still reach someone.

### Decision

1. **notification-service is the only sender.** Other services queue an id and a kind through `notifications.queue_email()`. The kinds are a closed list, held by the database. Any SMTP service works. TLS (an encrypted connection) is required.
2. **Nothing that could be used is stored.** The sender makes the one-time link just before it sends, and keeps its hash. The secret is in the part of the address after `#`, which a browser sends to no server. A page waits for a press before it uses a link.
3. **"Can this email be sent" has one answer:** `notifications.can_mail(kind)`. Somebody must be sending, and the day's limit must have room behind everything that is sent or waiting; its last fifth is kept for resets. `notifications.mail_ready()` holds the first half. It is true while the sender holds an advisory lock on its own database connection, which it takes only with complete settings and an open, signed-in connection to the mail server. When the sender stops for any reason, the lock goes with it. Every offer of an email asks the first function. `queue_email()`, the only way into the outbox, asks it for one caller at a time, so what is queued can be sent. Whoever promises an email speaks from the queue's answer, not from an earlier look. A refusal ends the promise only when it is about us: a member's title, a name or one bad address must not switch email off for everyone.
4. **Every token is checked against its account.** `auth.users.sessions_valid_from` refuses older tokens in every service, on each request. A password reset moves it, and so does a refresh token that comes back after its use. Each move is later than the one before, so a session that began in the same second ends too. An open socket or stream is asked again each minute. In production a service that has not installed the check refuses everyone. A failed lookup is a 500, never a 401.
5. **A token made from a token copies its times.** Only registration, sign-in, refresh and the demo session start a new issue time. Each takes the account row first, so it cannot cross a reset.
6. **One delivery gate.** A live notice, a push, an email and a chat message reach a person only through `deliver()`. It locks the accounts of the reader and of the person named, and the row that decides whether the message is still true or wanted. It reads the words, and hands over while it holds the locks. A hand-over over the network is cut off after ten seconds.
7. **Jobs hold ids.** `packages/shared/events/payloads.ts` lists what each event may carry. Consumers look words up when they run. A notice that names someone or quotes something stores the id of that person or thing.
8. **A member's switch is a veto.** With email off in general, no setting for one event turns it on. Account email ignores the switch, because the member asks for it. The off link needs no sign-in and never says whether its key was known.
9. **A cancelled exchange always reads the same**, whoever or whatever cancelled it, so the notice never gives the reason away.

### Consequences

- Positive: a forgotten password is no longer the end of an account, and a stolen session ends with the reset.
- Positive: leaving and blocking add their rule in one place, the gate, and find old notices by id.
- Negative: each signed-in request costs one read by primary key. It isn't cached, because a cache would bring the delay back.
- Negative: a notice, a push and a chat message each take a short transaction. At most one push and one email go out at a time from each process.
- Negative: a message may be sent twice after a crash between the send and the mark. It is never lost silently.
- Neutral: what a mail or push provider has accepted is on its way, and cannot be taken back.
- Existing members stay unconfirmed and get no message about it. Two old accounts whose addresses differ only by case both keep working.

### Alternatives considered

- **A settings check in each service**, to decide whether email works. Two services could disagree, and complete settings don't mean that the server lets us in.
- **A time window** ("the sender was seen in the last minute"). It promises email for up to a minute after the sender is gone.
- **Ending sessions by deleting `auth.sessions` rows.** No other service reads that table, and copies of a token would go on working.
- **A provider's own API.** It would tie the code to one company. SMTP is offered by all of them.
- **Cancelling the earlier link when a new one is made.** A retry after a lost answer would kill the link that did arrive.

### Verification

`tests/integration/sprint-164-*.integration.test.ts` run against real SQL, the running services and a local mail server with TLS. Four gates hold the closed lists: `tests/regression/sprint-164-session-gates.test.ts`, `sprint-164-delivery-gate.test.ts` and `sprint-164-ids-only-jobs.test.ts`, and `services/notification-service/tests/regression/sprint-164-notices.test.ts`. See the [Sprint 164 PR A spec](../superpowers/specs/2026-12-31-sprint-164-a-account-email-design.md).

### Code links

The sibling `ADR-115-account-email-and-signing-out-everywhere.realizes.json` records the implementation paths.
