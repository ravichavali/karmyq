import { useEffect, useRef, useSyncExternalStore } from 'react'

/**
 * One write of a kind at a time for one account in one community, and one rule for what may follow it (Sprint 162).
 *
 * The lock belongs to the page, not to the panel that took it: a panel closes with its section, its tab or its
 * community while its write is still on its way, and the one opened in its place must not start a second write
 * beside it. So the lock lives here, outside React, and every panel reads the same one.
 *
 * What follows a write belongs to the view that asked for it. `run` decides whether that view is still there, so no
 * caller has to remember to: if it is gone, the page reads again what the write changed, and only then does the lock
 * open.
 */
export type WriteKind = 'membership' | 'settings' | 'split' | 'fusion'

/** The write is done, but the sign-in that asked for it is over, so what follows it is not for this one. */
export const UNSEEN = 'unseen'

let running: ReadonlySet<string> = new Set()
const finishedCounts = new Map<string, number>()
const readers = new Set<() => void>()
type UnseenListener = (key: string) => unknown
const unseenListeners = new Set<UnseenListener>()

const notify = () => readers.forEach((reader) => reader())
const subscribe = (reader: () => void) => { readers.add(reader); return () => { readers.delete(reader) } }

export const writeKey = (kind: WriteKind, accountId: string, communityId: string) => JSON.stringify([kind, accountId, communityId])

/** Hear about writes that finished with nobody left to show it; the lock waits for the answer. Returns the unsubscribe. */
export function onUnseenWrite(listener: UnseenListener): () => void {
  unseenListeners.add(listener)
  return () => { unseenListeners.delete(listener) }
}

interface Write {
  /** Sends the change. It answers UNSEEN when the sign-in that asked is over, whatever is on screen. */
  write: () => Promise<unknown>
  /** What follows a success, only for a view that is still on screen. Ask `onScreen` again after waiting for a reload. */
  done: (onScreen: () => boolean) => unknown
  /** A failure, and whether the view that asked is still on screen. Without it `run` rejects. */
  failed?: (err: any, onScreen: boolean) => void
}

/** `isCurrentVisit`: is the page still on the community and account this was rendered for (useCommunityData)? */
export function useExclusiveWrite(
  kind: WriteKind, accountId: string, communityId: string, isCurrentVisit: () => boolean = () => true,
) {
  const key = writeKey(kind, accountId, communityId)
  const busy = useSyncExternalStore(subscribe, () => running.has(key), () => false)
  /**
   * How many of these writes have ended, well or not. What a panel reads for itself depends on it: a value read
   * before the last one ended may be old (useLatestRead).
   */
  const finished = useSyncExternalStore(subscribe, () => finishedCounts.get(key) ?? 0, () => 0)

  const open = useRef(false)
  useEffect(() => {
    open.current = true
    return () => { open.current = false }
  }, [])

  /**
   * Hold the lock until the write and what follows it have settled. Does nothing while another write holds it: the
   * controls are disabled then, and this covers a second press before they are.
   */
  const run = async ({ write, done, failed }: Write): Promise<void> => {
    if (running.has(key)) return
    running = new Set([...running, key])
    notify()
    const onScreen = () => open.current && isCurrentVisit()
    try {
      let outcome: unknown
      try {
        outcome = await write()
      } catch (err) {
        if (!failed) throw err
        failed(err, onScreen())
        return
      }
      if (outcome !== UNSEEN && onScreen()) await done(onScreen)
      else await Promise.allSettled([...unseenListeners].map(async (listener) => listener(key)))
    } finally {
      running = new Set([...running].filter((k) => k !== key))
      finishedCounts.set(key, (finishedCounts.get(key) ?? 0) + 1)
      notify()
    }
  }

  return { busy, finished, run }
}
