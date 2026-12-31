import { useEffect, useRef, useState } from 'react'

/** Look again at least this often, so a page that slept notices the time on waking. */
const LOOK_EVERY_MS = 30_000

/** How long a vote had left when the server answered, and the moment on this device when that runs out. */
export interface VotingTime { secondsLeft: number; runsOutAt: number }

/** Call it when the answer arrives. Null when no vote is open. */
export const votingTimeOf = (secondsLeft: number | null | undefined): VotingTime | null =>
  secondsLeft == null ? null : { secondsLeft, runsOutAt: Date.now() + secondsLeft * 1000 }

/**
 * Seconds left in a vote, counted down on this device from what the server's clock said (Sprint 163), so a wrong clock
 * here can't open or close a vote. When the count runs out, `onEnd` is called once, to read the result. Zero means that
 * voting is over as far as this page knows; only the server says how it ended.
 */
export function useVoteClock(time: VotingTime | null, onEnd: () => void): number | null {
  const [clock, setClock] = useState<{ time: VotingTime | null; left: number }>({ time: null, left: 0 })
  const end = useRef(onEnd)
  useEffect(() => { end.current = onEnd })

  useEffect(() => {
    if (!time || time.secondsLeft <= 0) return
    let timer: ReturnType<typeof setTimeout>
    const wait = (left: number) => { timer = setTimeout(look, Math.min(LOOK_EVERY_MS, Math.ceil(left * 1000))) }
    const look = () => {
      const left = Math.max(0, (time.runsOutAt - Date.now()) / 1000)
      setClock({ time, left })
      if (left === 0) end.current()
      else wait(left)
    }
    wait(time.secondsLeft)
    return () => clearTimeout(timer)
  }, [time])

  if (!time) return null
  return clock.time === time ? clock.left : time.secondsLeft
}
