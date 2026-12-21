/**
 * The member screen's session rules (Sprint 158, Codex round 3), kept apart from React so tests can
 * drive them:
 * - A session belongs to the community that was on screen when it was started. If the member picked
 *   another community meanwhile, the new session is closed and dropped instead of shown.
 * - Every session that opens, and every reconnect, resends this community and epoch's messages that
 *   have no peer receipt yet. The exchange checks the gate and lease again before each send.
 * - Lists on screen are always read for one community and key epoch.
 */
import type { SignedInSnapshot } from "@/store/auth";
import type { MessageScope } from "./storage";

/** Retry a reply that may have used a different token, but only for the same member and pick. */
export async function readCurrentCommunity<T>(
  request: () => Promise<T>,
  snapshot: () => Promise<SignedInSnapshot>,
  initial: SignedInSnapshot,
  current: () => boolean,
): Promise<{ ok: true; value: T } | { ok: false; error: unknown } | null> {
  let at = initial;
  while (current() && !at.unreadable) {
    const reply = await request().then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => ({ ok: false as const, error }),
    );
    const now = await snapshot();
    if (!current() || now.unreadable || now.member !== initial.member)
      return null;
    if (now.writes === at.writes) return reply;
    at = now;
  }
  return null;
}

export interface SessionLike {
  scope: MessageScope;
  exchange: { retryPending(): Promise<number> };
  transport: {
    readonly kind: "ble" | "gateway";
    readonly isConnected: boolean;
    close(): Promise<void> | void;
    reconnect?: () => Promise<void>;
  };
  store: {
    outbox(scope: MessageScope): Promise<unknown[]>;
    inbox(scope: MessageScope): Promise<unknown[]>;
  };
}

/**
 * Numbers each community pick, and each time the saved preparation stops holding (Codex second narrow
 * check). Work started for an older pick, or on a preparation that has since been invalidated, is stale.
 */
export class CommunitySelection {
  private token = 0;
  private preparation = 0;
  select(): number {
    this.token += 1;
    return this.token;
  }
  isCurrent(token: number): boolean {
    return token === this.token;
  }
  /** The saved preparation no longer holds: radio work started on it is stale from now on. */
  invalidatePreparation(): void {
    this.preparation += 1;
  }
  /** A check that stays true only while both the pick and the preparation are the ones current now. */
  snapshot(): () => boolean {
    const token = this.token;
    const preparation = this.preparation;
    return () => token === this.token && preparation === this.preparation;
  }
}

/**
 * True when what the screen shows was loaded for another member than the one using it now: someone else
 * signed in, or the member signed out. A pick still finding out its member is dropped too, since it may
 * finish for the old one. The start-up check confirming the same member after a load finished is not a
 * change, so a radio connection opened after an offline cold start stays up (Codex fifth narrow check sweep).
 */
export function viewerChanged(
  loadedFor: string | null,
  viewerNow: string | null,
  loading: boolean,
): boolean {
  return loading || (loadedFor !== null && viewerNow !== loadedFor);
}

/**
 * Open a session for the pick that is current now. If the pick changed while opening, close it.
 * Otherwise hand it to the screen first (so a later community switch can close it) and only then resend
 * waiting messages; if the pick changed during the resend, the switch has closed it and it is dropped
 * (Codex narrow check).
 */
export async function adoptSession<T extends SessionLike>(
  open: () => Promise<T>,
  stillCurrent: () => boolean,
  install: (s: T) => void,
): Promise<T | null> {
  const s = await open();
  if (!stillCurrent()) {
    await Promise.resolve(s.transport.close()).catch(() => undefined);
    return null;
  }
  install(s);
  // A failed resend leaves the messages waiting for the next reconnect; the session stays open.
  await s.exchange.retryPending().catch(() => 0);
  return stillCurrent() ? s : null;
}

/** Bring a dropped Bluetooth link back, then resend what is waiting. A gateway reconnects by opening again. */
export async function resumeSession(s: SessionLike): Promise<void> {
  if (!s.transport.reconnect)
    throw new Error("Open the gateway connection again");
  await s.transport.reconnect();
  await s.exchange.retryPending();
}

/** The sent and received lists for the session's own community and epoch. */
export async function listsFor<T extends SessionLike>(s: T) {
  return {
    sent: await s.store.outbox(s.scope),
    received: await s.store.inbox(s.scope),
  };
}
