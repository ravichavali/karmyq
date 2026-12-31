/** What the Split and Fusion panels say about a load, a step and the vote's closing date (Sprint 163). */

export function LoadFailure({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="py-3 px-4 bg-red-50 border border-red-200 text-red-700 rounded text-sm flex items-center justify-between gap-4">
      <span>{message}</span>
      <button onClick={onRetry} className="font-medium underline shrink-0">Try again</button>
    </div>
  )
}

export function StepFailure({ message }: { message: string }) {
  if (!message) return null
  return <div role="alert" className="py-3 px-4 bg-red-50 border border-red-200 text-red-700 rounded text-sm">{message}</div>
}

/** The closing instant on this device's calendar and clock. Notices name the same instant in UTC. */
export const localDateTime = (instant: string) =>
  new Date(instant).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function timeLeft(seconds: number): string {
  for (const [unit, size] of [['day', 86400], ['hour', 3600], ['minute', 60]] as const) {
    const count = Math.floor(seconds / size)
    if (count > 0) return `${count} ${unit}${count === 1 ? '' : 's'} left`
  }
  return 'less than a minute left'
}

/**
 * When the vote closes. Once the time is up the page no longer offers a vote and asks for the result; it doesn't guess
 * it, because the vote may have passed at the last moment.
 */
export function VoteDeadline({ endsAt, secondsLeft, onRetry }: { endsAt: string | null; secondsLeft: number | null; onRetry: () => void }) {
  if (!endsAt) return null
  if (secondsLeft === 0) return <LoadFailure message="Voting time is over, and the result is not in yet." onRetry={onRetry} />
  return (
    <p className="text-xs text-gray-500 text-center">
      Voting closes {localDateTime(endsAt)}{secondsLeft !== null && ` (${timeLeft(secondsLeft)})`}
    </p>
  )
}

/** A vote that reached its date without passing. */
export function VoteClosed({ what, endsAt }: { what: string; endsAt: string }) {
  return (
    <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700">
      <p className="font-semibold mb-1">Voting closed — rejected</p>
      <p>{what} did not pass by {localDateTime(endsAt)}.</p>
    </div>
  )
}

/** The server refused this proposal, rather than failing to answer: asking again won't help. */
export const isUnavailable = (failure: any): boolean => [403, 404].includes(failure?.response?.status)

/** For a notice whose proposal this member can't open: it is gone, or it isn't one of this community's. */
export function ProposalUnavailable() {
  return <div className="text-center py-8 text-gray-500 text-sm">This proposal is not available to you.</div>
}

export function CurrentProposalLink({ onOpen }: { onOpen: () => void }) {
  return (
    <div className="text-center">
      <button onClick={onOpen} className="text-sm font-medium text-blue-600 underline">See the current proposal</button>
    </div>
  )
}
