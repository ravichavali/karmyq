import { decodeJwtPayload } from '@/lib/jwt'

const GENERATION_KEY = 'karmyq_session_generation'
function newGeneration(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), value => value.toString(16).padStart(8, '0')).join('-')
}

/** The signed-in account as stored at sign-in, or null when signed out or unreadable. */
export function readStoredUser(): any | null {
  if (typeof window === 'undefined') return null
  try {
    return JSON.parse(localStorage.getItem('user') ?? 'null')
  } catch {
    return null
  }
}

/** Coordination only: token rotations preserve the login generation; account selection replaces it. */
export function getAuthSessionGeneration(): string | null {
  if (typeof window === 'undefined' || !localStorage.getItem('token')) return null
  let generation = localStorage.getItem(GENERATION_KEY)
  if (!generation) {
    generation = newGeneration()
    localStorage.setItem(GENERATION_KEY, generation)
  }
  return generation
}

export function persistMembershipToken(token: string): any | undefined {
  localStorage.setItem('token', token)
  try {
    const payload = decodeJwtPayload<any>(token)
    if (!payload?.communities) return undefined
    const stored = localStorage.getItem('user')
    if (!stored) return undefined
    const updatedUser = { ...JSON.parse(stored), communities: payload.communities }
    localStorage.setItem('user', JSON.stringify(updatedUser))
    return updatedUser
  } catch {
    return undefined
  }
}

/** Which sign-in is in this browser now. The guided demo keeps the generation, so the account and the demo count too. */
const signedInSession = () => JSON.stringify([getAuthSessionGeneration(), readStoredUser()?.id, Boolean(localStorage.getItem('demoContext'))])

const last: Record<string, Promise<unknown>> = {}
/** One at a time for each name. Never ask for a name again from inside its own work: that waits for itself. */
export function inTurn<T>(name: 'membership' | 'refresh', work: () => Promise<T>): Promise<T> {
  // Across tabs where the browser has locks (https, localhost), and within this page everywhere else.
  if (navigator.locks) return navigator.locks.request(`karmyq_${name}`, work) as Promise<T>
  const turn = (last[name] ?? Promise.resolve()).then(work)
  last[name] = turn.catch(() => {})
  return turn
}

/** `current` is false once the sign-in that asked is over: what follows a membership change is not for the next one. */
export type MembershipChange<T> =
  | { current: true; response: T; updatedUser?: any; /** Ask again after waiting for anything more, such as a reload. */ isCurrent: () => boolean }
  | { current: false; /** Why it was not made, or not sent. Absent when it was made. */ failure?: unknown }

/**
 * Sprint 162 — the ONE way to send a change that answers with a new membership token (join, leave, create).
 *
 * Each token lists every community its account is in at that moment, so two changes in flight together can land in
 * the wrong order and the older list would win: they are sent one at a time. `accountId` is the account the page
 * shows. A change is not sent from any other sign-in, neither at once nor after waiting its turn, and once the sign-in
 * has changed, even to the same person again, no token is kept and the answer is not `current`. The type makes every
 * caller check that before it shows, stores or opens anything. A failure in the same sign-in rejects.
 */
export function changeMembership<T extends { data?: any }>(
  accountId: string, send: () => Promise<T>, { keepToken = true }: { keepToken?: boolean } = {},
): Promise<MembershipChange<T>> {
  const session = signedInSession()
  const sameSignIn = () => signedInSession() === session && readStoredUser()?.id === accountId
  return inTurn('membership', async () => {
    if (!sameSignIn()) return { current: false, failure: new Error('The sign-in changed before this was sent') }
    let response: T
    try {
      response = await send()
    } catch (failure) {
      if (!sameSignIn()) return { current: false, failure }
      throw failure
    }
    if (!sameSignIn()) return { current: false }
    const token = response?.data?.token
    return { current: true, response, updatedUser: token && keepToken ? persistMembershipToken(token) : undefined, isCurrent: sameSignIn }
  })
}

/** Said on a page whose sign-in has changed under it, when it is asked for something. */
export const SIGN_IN_CHANGED = 'Your sign-in changed, so this page is out of date. Reload it to continue.'

/**
 * Sprint 119 — the ONE write sequence for a real authenticated session, shared by every
 * real-auth site (login, register, invite). Storage only: the API clients' request interceptor
 * reads the token from localStorage per request (#140), so no ApiClient plumbing belongs here.
 *
 * demo.tsx is deliberately NOT a caller — the demo tour stores `demoContext` and REMOVES the
 * refreshToken so the read-only session expires (apps/frontend/CONTEXT.md).
 */
export function setAuthSession(data: { token: string; refreshToken?: string; user: unknown }): void {
  localStorage.setItem(GENERATION_KEY, newGeneration())
  localStorage.setItem('token', data.token)
  if (data.refreshToken) {
    localStorage.setItem('refreshToken', data.refreshToken)
  } else {
    // Auth responses always carry a refreshToken today — but if one ever doesn't, a PREVIOUS
    // account's leftover refreshToken must not survive under the new session (the 401 refresh
    // interceptor would silently re-issue the OLD identity). Fail safe: refresh fails → login.
    localStorage.removeItem('refreshToken')
  }
  localStorage.setItem('user', JSON.stringify(data.user))
  // A real sign-in ends any leftover read-only demo state.
  localStorage.removeItem('demoContext')
}

/** Remove every trace of the session — logout, or stored auth state found missing/corrupt. */
export function clearAuthSession(): void {
  localStorage.removeItem(GENERATION_KEY)
  localStorage.removeItem('token')
  localStorage.removeItem('refreshToken')
  localStorage.removeItem('user')
  localStorage.removeItem('demoContext')
}

/**
 * Has this member completed (or skipped) the /welcome arrival moment? Honors the legacy
 * global key so pre-S118 accounts never re-arrive.
 */
export function hasOnboarded(userId: string): boolean {
  return Boolean(
    localStorage.getItem(`karmyq_onboarded:${userId}`) || localStorage.getItem('karmyq_onboarded')
  )
}

/**
 * A join is a FIRST-EVER join when the member belongs to nothing yet and has never been through
 * arrival. Evaluate BEFORE the join call — a successful join refreshes the stored JWT.
 */
export function isFirstEverJoin(user: { id: string; communities?: unknown[] }): boolean {
  return (user.communities ?? []).length === 0 && !hasOnboarded(user.id)
}

/** The sessionStorage key /welcome reads its arrival context from. */
export const ARRIVAL_KEY = 'karmyq_arrival'

export interface ArrivalContext {
  path: 'open' | 'invite'
  /** The account the context belongs to — /welcome drops a context stamped for another login. */
  userId?: string
  communityId?: string
  communityName?: string
  inviterId?: string
  inviterName?: string
}

/**
 * Hand arrival context to /welcome (S118/ADR-085) — the ONE writer for every arrival path.
 * /welcome owns writing the onboarded key on completion/skip; never pre-set it here.
 */
export function beginArrival(ctx: ArrivalContext): void {
  sessionStorage.setItem(ARRIVAL_KEY, JSON.stringify(ctx))
}
