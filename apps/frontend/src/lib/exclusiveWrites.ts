import { useCallback, useSyncExternalStore } from 'react'

/**
 * One write of a kind at a time for one account in one community (Sprint 162).
 *
 * The lock belongs to the page, not to the panel that took it: a panel closes with its section, its tab or its
 * community while its write is still on its way, and the one opened in its place must not start a second write
 * beside it. So the lock lives here, outside React, and every panel reads the same one.
 */
export type WriteKind = 'membership' | 'settings' | 'split'

/** The write is done, but the view that asked for it is gone or shows something newer, so nobody reloaded. */
export const UNSEEN = 'unseen'

let running: ReadonlySet<string> = new Set()
const finishedCounts = new Map<string, number>()
const readers = new Set<() => void>()
const unseenListeners = new Set<(key: string) => void>()

const notify = () => readers.forEach((reader) => reader())
const subscribe = (reader: () => void) => { readers.add(reader); return () => { readers.delete(reader) } }

export const writeKey = (kind: WriteKind, accountId: string, communityId: string) => JSON.stringify([kind, accountId, communityId])

/** Hear about writes that finished with nobody left to show it. Returns the unsubscribe. */
export function onUnseenWrite(listener: (key: string) => void): () => void {
  unseenListeners.add(listener)
  return () => { unseenListeners.delete(listener) }
}

export function useExclusiveWrite(kind: WriteKind, accountId: string, communityId: string) {
  const key = writeKey(kind, accountId, communityId)
  const busy = useSyncExternalStore(subscribe, () => running.has(key), () => false)
  /**
   * How many of these writes have ended, well or not. What a panel reads for itself depends on it: a panel opened
   * while an earlier one's write was on its way has read the values from before it.
   */
  const finished = useSyncExternalStore(subscribe, () => finishedCounts.get(key) ?? 0, () => 0)

  /**
   * Hold the lock until `write` settles, its reload included. Does nothing while another write holds it: the
   * controls are disabled then, and this covers a second press before they are. `write` answers UNSEEN when the view
   * it came from can no longer show the result, and the page then reads the community again.
   */
  const run = useCallback(async (write: () => Promise<typeof UNSEEN | void>): Promise<void> => {
    if (running.has(key)) return
    running = new Set([...running, key])
    notify()
    let outcome: typeof UNSEEN | void
    try {
      outcome = await write()
    } finally {
      running = new Set([...running].filter((k) => k !== key))
      finishedCounts.set(key, (finishedCounts.get(key) ?? 0) + 1)
      notify()
    }
    if (outcome === UNSEEN) unseenListeners.forEach((listener) => listener(key))
  }, [key])

  return { busy, finished, run }
}
