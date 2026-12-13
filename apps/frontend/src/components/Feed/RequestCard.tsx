import { useState } from 'react'
import { useRouter } from 'next/router'
import { requestService } from '@/lib/api'
import RequestPayloadRenderer from '@/components/Feed/RequestPayloadRenderer'
import TrustPathBadge, { TrustPathBadgeSkeleton } from '@/components/TrustPathBadge'
import { useTrustPath } from '@/hooks/useTrustPath'
import { isBoostActive } from '@/utils/boost'
import { describeMatchSignal } from '@/utils/matchSignal'
import { getOfferActionLabel, getOfferErrorFallback } from '@/lib/requestActionCopy'
import { getRequestStatusDisplay, getRequestUrgencyDisplay } from '@/lib/requestDisplay'
import type { RequestCardData } from '@/types/unified-feed'

/**
 * The ONE canonical request card (Sprint 85 / ADR-066). Used wherever a help request is shown —
 * absorbs the trust-path + Karma signals, the canonical status token, the explainable match
 * score, the polymorphic payload (commitment legibility), and the inline Offer-to-Help action.
 */

const TYPE_LABELS: Record<string, string> = {
  generic: 'Everyday help',
  ride: 'Ride',
  service: 'Service',
  event: 'Event',
  borrow: 'Borrow',
}

function RequestTrustBadge({ requestId, communityId, enabled }: { requestId: string; communityId?: string; enabled: boolean }) {
  // Sprint 153 (ADR-111, R3 C2): the path to the requester is read in the request's context;
  // request-service picks the community scope among the request's communities the viewer is active
  // in, preferring the card's community so the badge matches the surface (BUG-098-001); otherwise platform.
  const { trustPath, loading } = useTrustPath({ kind: 'request', requestId, communityId }, { enabled })
  if (loading) return <TrustPathBadgeSkeleton compact />
  if (!trustPath) return null
  return <TrustPathBadge trustPath={trustPath} compact presentation="feed" />
}

interface RequestCardProps {
  data: RequestCardData
  currentUserId?: string | null
  /** Called after a successful offer so the container can optimistically remove the card. */
  onOffered?: (requestId: string) => void
  /** Sprint 100 / F2 — browse-only surfaces (the community open-asks view) render the card with no
   *  Offer action. Own + already-offered asks are shown for reachability, but not actioned here. */
  readOnly?: boolean
}

export default function RequestCard({ data, currentUserId, onOffered, readOnly = false }: RequestCardProps) {
  const router = useRouter()
  const [offering, setOffering] = useState(false)
  const [offered, setOffered] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isOwnRequest = !!currentUserId && data.requester_id === currentUserId
  const matchSignal = describeMatchSignal(data.match_score, data.match_reason)
  const askerName = data.author_name ?? 'a community member'
  const statusDisplay = getRequestStatusDisplay(data.status)
  const urgencyDisplay = data.urgency ? getRequestUrgencyDisplay(data.urgency) : null

  // Sprint 100 / F4 — the whole card opens the request detail. Interactive descendants (the Offer
  // button, the offer-sent link, the trust badge) stopPropagation so they keep their own behaviour.
  const openRequest = () => router.push(`/requests/${data.request_id}`)
  const stop = (e: React.MouseEvent) => e.stopPropagation()

  const handleOffer = async () => {
    if (!currentUserId) return
    setOffering(true)
    setError(null)
    try {
      await requestService.createMatch({ request_id: data.request_id, responder_id: currentUserId })
      setOffered(true)
      onOffered?.(data.request_id)
    } catch (err: any) {
      setError(err?.response?.data?.message ?? getOfferErrorFallback(data.request_type))
    } finally {
      setOffering(false)
    }
  }

  return (
    <article
      className="kq-card cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      role="link"
      tabIndex={0}
      aria-label={`Open request: ${data.title}`}
      onClick={openRequest}
      onKeyDown={(e) => {
        // Only the card itself activates on Enter/Space — a key press while focus is on an inner
        // control (the Offer button, a link) bubbles here too, and must NOT also navigate away.
        if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
          e.preventDefault()
          openRequest()
        }
      }}
    >
      {data.requester_id && (
        <div className="mb-3 flex items-center gap-2" onClick={stop}>
          <RequestTrustBadge requestId={data.request_id} communityId={data.community_id} enabled={!isOwnRequest} />
        </div>
      )}

      <div className="flex items-start gap-3 mb-3">
        {/* Sprint 100 / F5 — the colored-initial avatar is the asker; label it so it isn't unexplained. */}
        <div
          className="w-9 h-9 rounded-full bg-primary text-white flex items-center justify-center text-sm font-semibold shrink-0"
          role="img"
          aria-label={`Asked by ${askerName}`}
          title={`Asked by ${askerName}`}
        >
          {data.author_name?.charAt(0).toUpperCase() ?? '?'}
        </div>
        <div className="min-w-0">
          <span className="text-sm font-medium text-text block truncate">{data.author_name ?? 'Community member'}</span>
          {data.community_name && <span className="kq-quiet-meta block">{data.community_name}</span>}
        </div>
      </div>

      <h3 className="mb-2 text-[22px] leading-snug font-semibold text-text" style={{ fontFamily: "'Fraunces', Georgia, serif" }}>
        {data.title}
      </h3>

      {isBoostActive(data) && (
        <span className="kq-pill border border-warn bg-warn-light text-warn font-medium mb-3">
          Community Pick
        </span>
      )}

      {data.description && (
        <p className="text-sm text-text-muted mb-4 line-clamp-2">{data.description}</p>
      )}

      {/* ADR-067: render payload off the fine `payload_type` (from DB category), not the coarse
          `request_type` enum. Renderer no-ops on an unmapped type / empty payload (safe fallback). */}
      {data.payload_type && data.payload && (
        <RequestPayloadRenderer
          type={data.payload_type}
          payload={data.payload}
          requirements={data.requirements}
          preferredStartDate={data.preferred_start_date}
          className="mb-3"
        />
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-center gap-2 flex-wrap">
          {data.request_type && (
            <span className="kq-pill">
              {TYPE_LABELS[data.request_type] ?? data.request_type}
            </span>
          )}
          {urgencyDisplay && (
            <span className={`kq-pill border ${urgencyDisplay.className}`}>
              {urgencyDisplay.label}
            </span>
          )}
          <span className={`kq-pill border ${statusDisplay.className}`} title={data.status}>
            {statusDisplay.label}
          </span>
        </div>
        {!isOwnRequest && !readOnly && (
          offered ? (
            <a
              href="/dashboard?tab=helping"
              onClick={stop}
              className="text-sm font-medium text-primary underline underline-offset-2 hover:no-underline shrink-0"
            >
              Offer sent → Track in Helping
            </a>
          ) : (
            <button
              onClick={(e) => { stop(e); handleOffer() }}
              disabled={offering}
              className="btn-primary text-sm py-1.5 px-4 disabled:opacity-50 shrink-0"
            >
              {getOfferActionLabel(data.request_type, offering ? 'pending' : 'idle')}
            </button>
          )
        )}
      </div>

      {matchSignal && <p className="kq-quiet-meta mt-3">{matchSignal}</p>}
      {error && <p className="text-xs text-error mt-2">{error}</p>}
    </article>
  )
}
