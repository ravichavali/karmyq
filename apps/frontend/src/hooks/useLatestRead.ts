import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * A value that a panel reads for itself and then writes from (Sprint 162).
 *
 * `version` names what the value depends on, such as the number of writes that have ended: when it changes, the value
 * is read again. Until that answer is in, or if it fails, `value` stays on screen but `fresh` is false, and a control
 * that writes from it must be disabled. Only the newest read counts, whatever order the answers come in. `read` must
 * keep its identity between renders (useCallback).
 */
export function useLatestRead<T>(read: () => Promise<T>, version: string | number) {
  const [answer, setAnswer] = useState<{ value: T; version: string | number } | null>(null)
  const [failed, setFailed] = useState(false)
  const turn = useRef(0)

  const reload = useCallback(async () => {
    const mine = ++turn.current
    setFailed(false)
    try {
      const value = await read()
      if (mine === turn.current) setAnswer({ value, version })
    } catch {
      if (mine === turn.current) setFailed(true)
    }
  }, [read, version])

  useEffect(() => {
    void reload()
    return () => { turn.current += 1 }
  }, [reload])

  /** Show a change that was just saved. A read sent before it no longer counts, and the save's end brings a new one. */
  const amend = useCallback((change: (value: T) => T) => {
    turn.current += 1
    setAnswer((prev) => prev && { ...prev, value: change(prev.value) })
  }, [])

  return { value: answer?.value ?? null, fresh: answer?.version === version, failed, reload, amend }
}
