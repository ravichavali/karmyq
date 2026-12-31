import { useEffect, useRef } from 'react'

/** The phases of a split or merge proposal, in order. Only a merge waits to be accepted. */
const PHASES = ['pending_acceptance', 'discussion', 'voting', 'approved', 'rejected', 'executed']

/**
 * Where a proposal is, from the community's summary of it and from the detail its panel read. It only moves forward, so
 * the further of the two is the newer. When the panel is ahead (its vote ran out, or someone else took a step), the
 * page reads the community again too, or its tabs and menus would go on showing the earlier phase.
 */
export function useProposalPhase(
  summary: string | undefined, detail: string | undefined, onRefresh: (how: { unasked: true }) => unknown,
): string | undefined {
  const phase = PHASES.indexOf(summary ?? '') >= PHASES.indexOf(detail ?? '') ? summary : detail
  const refresh = useRef(onRefresh)
  useEffect(() => { refresh.current = onRefresh })
  useEffect(() => {
    if (summary && phase !== summary) void refresh.current({ unasked: true })
  }, [summary, phase])
  return phase
}
