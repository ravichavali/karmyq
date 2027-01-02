import { Router, Request, Response } from 'express';
import { AuthenticatedRequest } from '@karmyq/shared/middleware/auth';
import { query, withTransaction } from '../database/db';
import { closeProposals, lockRequest, lockRequestForCommitment, reconcileRequestStatus, releaseOffer } from '../db/requestStatus';
import { getRequestReachability } from '../db/eligibility';
import { findOwnOffer } from '../db/helpOffersDb';
import { matchParticipantSql } from '../db/directedAudience';
import { publishEvent } from '../events/publisher';
import {
  sendSuccess,
  sendInternalError,
  HTTP_STATUS
} from '@karmyq/shared/utils/response';

const router = Router();

// Sprint 126: re-completing a completed match is idempotent. Both the pre-read fast path and the race path
// (the guarded UPDATE finds the row already completed) answer with this body.
const ALREADY_COMPLETED = {
  success: true,
  data: { fully_completed: true, waiting_for: null },
  message: 'Match already completed',
} as const;

// POST /matches: one live offer per responder per request. Read on the pool as a fast path, then again under the request
// lock, where it is exact (BUG-084).
const LIVE_OFFER_BY_RESPONDER = `SELECT 1 FROM requests.matches
        WHERE request_id = $1 AND responder_id = $2 AND status IN ('proposed', 'matched')
        LIMIT 1`;
const ALREADY_OFFERED = {
  success: false,
  message: 'You have already offered to help on this request',
  error: 'ALREADY_OFFERED',
} as const;
// ADR-074: the error code is additive; the message is the one the fast path always sent.
const OFFER_NOT_ACTIVE = { success: false, message: 'Offer is not active', error: 'OFFER_NOT_ACTIVE' } as const;
// The fast path's 400 and the lock's 409 send the same body.
const REQUEST_NOT_OPEN = { success: false, message: 'Request is not open', error: 'REQUEST_NOT_OPEN' } as const;

// BUG-057: a match (and the request/emails it carries) is visible only to its participants, the
// requester or the responder, which is the same definition the accept/reject/complete/delete handlers
// use. Always bound to the JWT caller, never a client-supplied id. Services connect as the table owner,
// so the RLS policy on requests.matches does not enforce this.

// GET /matches - The caller's matches (request_id / offer_id / status narrow further)
router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  const callerId = req.user!.userId;

  try {
    // `user_id` is accepted for backward compatibility but ignored: the caller is always the subject.
    const { request_id, offer_id, status, limit = 50, offset = 0 } = req.query;

    let queryText = `
      SELECT
        m.id, m.request_id, m.offer_id, m.responder_id, m.status, m.created_at, m.completed_at,
        m.requester_done_at, m.responder_done_at,
        m.scheduled_at, m.travel_time_minutes, m.admin_proposed,
        r.title as request_title, r.description as request_description, r.category as request_category,
        r.request_type, r.payload, r.is_directed,
        r.requester_id, req_user.name as requester_name,
        o.title as offer_title,
        o.offerer_id, help_user.name as helper_name,
        resp_user.name as responder_name
      FROM requests.matches m
      LEFT JOIN requests.help_requests r ON m.request_id = r.id
      LEFT JOIN requests.help_offers o ON m.offer_id = o.id
      LEFT JOIN auth.users req_user ON r.requester_id = req_user.id
      LEFT JOIN auth.users help_user ON o.offerer_id = help_user.id
      LEFT JOIN auth.users resp_user ON m.responder_id = resp_user.id
      WHERE ${matchParticipantSql('r', 'm', '$1')}
    `;

    const params: any[] = [callerId];
    let paramCount = 2;

    if (request_id) {
      queryText += ` AND m.request_id = $${paramCount}`;
      params.push(request_id);
      paramCount++;
    }

    if (offer_id) {
      queryText += ` AND m.offer_id = $${paramCount}`;
      params.push(offer_id);
      paramCount++;
    }

    if (status) {
      queryText += ` AND m.status = $${paramCount}`;
      params.push(status);
      paramCount++;
    }

    queryText += ` ORDER BY m.created_at DESC LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
    params.push(limit, offset);

    const result = await query(queryText, params);

    sendSuccess(res, {
      matches: result.rows,
      count: result.rowCount,
      total: result.rowCount,
    }, HTTP_STATUS.OK, { requestId: (req as any).id });
  } catch (error: any) {
    (req as any).logger?.error('Error fetching matches', error instanceof Error ? error : new Error(String(error)), { service: 'request-service' });
    sendInternalError(res, 'Failed to fetch matches', error instanceof Error ? error : undefined, { requestId: (req as any).id });
  }
});

// GET /matches/:id - A match the caller participates in (404 otherwise, so existence is not leaked)
router.get('/:id', async (req: AuthenticatedRequest, res: Response) => {
  const callerId = req.user!.userId;

  try {
    const { id } = req.params;

    const result = await query(
      `SELECT
        m.id, m.request_id, m.offer_id, m.responder_id, m.status,
        m.scheduled_at, m.travel_time_minutes,
        m.created_at, m.completed_at,
        r.title as request_title, r.description as request_description,
        r.category as request_category, r.request_type, r.payload, r.requester_id,
        req_user.name as requester_name, req_user.email as requester_email,
        o.title as offer_title, o.description as offer_description,
        o.offerer_id,
        help_user.name as helper_name, help_user.email as helper_email
      FROM requests.matches m
      LEFT JOIN requests.help_requests r ON m.request_id = r.id
      LEFT JOIN requests.help_offers o ON m.offer_id = o.id
      LEFT JOIN auth.users req_user ON r.requester_id = req_user.id
      LEFT JOIN auth.users help_user ON o.offerer_id = help_user.id
      WHERE m.id = $1 AND ${matchParticipantSql('r', 'm', '$2')}`,
      [id, callerId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'Match not found',
      });
    }

    sendSuccess(res, result.rows[0]);
  } catch (error: any) {
    (req as any).logger?.error('Error fetching match', error instanceof Error ? error : new Error(String(error)), { service: 'request-service' });
    sendInternalError(res, 'Failed to fetch match', error instanceof Error ? error : undefined);
  }
});

// POST /matches - Create a member's offer to help (self-offer).
//
// Eligibility-to-offer follows the request's feed VISIBILITY boundary (can the feed ever show this
// ask to this viewer?), shared with the read path via getRequestReachability(): a member of a request
// community (community scope), any viewer for trust_network/platform scope, or a viewer reachable via
// an active sister-community link. That boundary is deterministic; the feed's stochastic explore/
// exploit RANKING within the visible set is NOT re-gated here. On top of visibility, the mutation
// enforces the lifecycle invariants that must hold however the user reached the ask: verified JWT
// identity (ADR-064, never a body responder_id), open + unexpired, not the user's own, no duplicate.
// Admin-proposed matches use POST /requests/:id/propose-match (adminActions), not this route.
router.post('/', async (req: Request, res: Response) => {
  try {
    const responder_id = (req as any).user?.userId;
    const { request_id, offer_id } = req.body;

    if (!responder_id) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    if (!request_id) {
      return res.status(400).json({ success: false, message: 'request_id is required' });
    }

    const reachability = await getRequestReachability(request_id, responder_id);

    if (!reachability.exists) {
      return res.status(404).json({
        success: false,
        message: 'Request not found',
      });
    }

    // Request must be open and unexpired (expired-open asks are not actionable).
    if (reachability.status !== 'open' || reachability.expired === true) {
      return res.status(400).json(REQUEST_NOT_OPEN);
    }

    // Self-match guard: a requester cannot offer on their own request.
    if (reachability.requesterId === responder_id) {
      return res.status(400).json({
        success: false,
        message: 'You cannot offer on your own request',
        error: 'OWN_REQUEST',
      });
    }

    // Visibility boundary: the ask must be within the viewer's feed-visibility audience. A
    // community-scoped ask the viewer can't see (non-member, no sister link) is not offerable even
    // with a direct id — that would leak past the request's chosen audience.
    if (!reachability.reachable) {
      return res.status(403).json({
        success: false,
        message: 'This request is not available to you',
        error: reachability.isDirected ? 'NOT_IN_AUDIENCE' : 'REQUEST_NOT_REACHABLE',
      });
    }

    // Duplicate guard, fast path: one live offer per responder per request (matches has no unique
    // (request_id, responder_id)). The exact check runs again under the request lock below.
    const dupeCheck = await query(LIVE_OFFER_BY_RESPONDER, [request_id, responder_id]);
    if (dupeCheck.rowCount! > 0) {
      return res.status(409).json(ALREADY_OFFERED);
    }

    // Verify the offer is the responder's own (if provided) and active. A foreign offer answers
    // exactly like a missing one (BUG-064), so only its owner ever reaches the status check.
    if (offer_id) {
      const offerCheck = await findOwnOffer(offer_id, responder_id);

      if (offerCheck.rowCount === 0) {
        return res.status(404).json({
          success: false,
          message: 'Offer not found',
        });
      }

      if (offerCheck.rows[0].status !== 'active' || offerCheck.rows[0].expired === true) {
        return res.status(400).json(OFFER_NOT_ACTIVE);
      }
    }

    // BUG-084: the proposal is written under the request lock, so an ask that closed (or expired, BUG-085) since the
    // reads above is refused, the duplicate check is exact, and the offer is held only while still active and unexpired
    // (BUG-089). The sweep flags only active offers, so the clock arm covers an offer that passes expiry while held. Every
    // refusal comes before the first write: the guarded offer UPDATE is that write, and its miss returns before anything
    // is written. A proposed match does not change the derived status, so nothing is reconciled.
    const outcome = await withTransaction(async (q) => {
      if ((await lockRequestForCommitment(q, request_id)) !== 'open') return { conflict: 'not_open' as const };
      const dupe = await q(LIVE_OFFER_BY_RESPONDER, [request_id, responder_id]);
      if (dupe.rowCount > 0) return { conflict: 'already_offered' as const };
      if (offer_id) {
        const held = await q(
          `UPDATE requests.help_offers SET status = 'matched'
           WHERE id = $1 AND offerer_id = $2 AND status = 'active'
             AND expired IS NOT TRUE AND (expires_at IS NULL OR expires_at > clock_timestamp())`,
          [offer_id, responder_id]
        );
        if (held.rowCount === 0) return { conflict: 'offer_not_active' as const };
      }
      const inserted = await q(
        `INSERT INTO requests.matches
          (request_id, offer_id, responder_id, status)
        VALUES ($1, $2, $3, 'proposed')
        RETURNING *`,
        [request_id, offer_id ?? null, responder_id]
      );
      return { match: inserted.rows[0] };
    });

    if ('conflict' in outcome) {
      if (outcome.conflict === 'offer_not_active') return res.status(400).json(OFFER_NOT_ACTIVE);
      if (outcome.conflict === 'already_offered') return res.status(409).json(ALREADY_OFFERED);
      return res.status(409).json(REQUEST_NOT_OPEN);
    }
    const match = outcome.match;

    // Publish event (after the commit)
    await publishEvent('match_created', {
      match_id: match.id,
      request_id,
      offer_id,
      requester_id: reachability.requesterId,
      responder_id,
    });

    // Fire-and-forget: log offer_made to feed_events
    setImmediate(() => {
      void query(
        `INSERT INTO requests.feed_events (user_id, request_id, event_type)
         VALUES ($1, $2, 'offer_made')
         ON CONFLICT DO NOTHING`,
        [responder_id, request_id]
      ).catch((e: any) => (req as any).logger?.error('feed-offer-log failed', e instanceof Error ? e : new Error(String(e)), { service: 'request-service', step: 'feed-offer-log' }));
    });

    sendSuccess(res, match, HTTP_STATUS.CREATED);
  } catch (error: any) {
    (req as any).logger?.error('Error creating match', error instanceof Error ? error : new Error(String(error)), { service: 'request-service' });
    sendInternalError(res, 'Failed to create match', error instanceof Error ? error : undefined);
  }
});

// PUT /matches/:id/accept - Accept a proposed match
router.put('/:id/accept', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    // ADR-064: authorize from the verified JWT identity, never a client-supplied
    // body field. `body.user_id` (if any) is ignored. `travel_time_minutes` is
    // legitimate scheduling input and still comes from the body.
    const user_id = req.user!.userId;
    const { travel_time_minutes = 60 } = req.body;

    // Get match details
    const matchCheck = await query(
      `SELECT
        m.id, m.request_id, m.offer_id, m.responder_id, m.status, m.admin_proposed,
        r.requester_id
      FROM requests.matches m
      LEFT JOIN requests.help_requests r ON m.request_id = r.id
      WHERE m.id = $1 AND ${matchParticipantSql('r', 'm', '$2')}`,
      [id, user_id]
    );

    if (matchCheck.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'Match not found',
      });
    }

    const match = matchCheck.rows[0];

    // For admin-proposed matches the suggested helper accepts; for normal offers the requester accepts
    if (match.admin_proposed) {
      if (match.responder_id !== user_id) {
        return res.status(403).json({
          success: false,
          message: 'Only the suggested helper can accept this match',
        });
      }
    } else {
      if (match.requester_id !== user_id) {
        return res.status(403).json({
          success: false,
          message: 'Only the requester can accept this match',
        });
      }
    }

    // Verify match is in proposed state
    if (match.status !== 'proposed') {
      return res.status(400).json({
        success: false,
        message: 'Match must be in proposed state to accept',
      });
    }

    // Fetch request payload to extract scheduled_at for structured types (e.g. ride departure_time)
    const requestData = await query(
      `SELECT request_type, payload FROM requests.help_requests WHERE id = $1`,
      [match.request_id]
    );
    const req_payload = requestData.rows[0];
    let scheduled_at: string | null = null;
    if (req_payload?.request_type === 'ride' && req_payload?.payload?.departure_time) {
      scheduled_at = req_payload.payload.departure_time;
    }

    // Atomic accept: lock the request → accept the match → close the other proposals → derive the request, all in one
    // transaction, so a mid-sequence failure can't split match/request/offer state.
    const result = await withTransaction(async (q) => {
      // The request row lock serializes concurrent accepts on the same request, and the status it returns is current.
      // BUG-075, BUG-085: only an open request that is not past its expiry can be matched. A sibling accept that committed first leaves it 'matched'.
      const requestStatus = await lockRequestForCommitment(q, match.request_id);
      if (requestStatus === 'matched') {
        return { conflict: 'matched' as const };
      }
      if (requestStatus !== 'open') {
        return { conflict: 'not_open' as const };
      }

      // Accept THIS match only if it is still proposed. The row-count guard turns a
      // lost race (the sibling won and rejected this match) into a clean 409.
      const accepted = await q(
        `UPDATE requests.matches
         SET status = 'matched', scheduled_at = $2, travel_time_minutes = $3
         WHERE id = $1 AND status = 'proposed'`,
        [id, scheduled_at, travel_time_minutes]
      );
      if (accepted.rowCount === 0) {
        return { conflict: 'matched' as const };
      }

      // Reject the other proposals and free their offers (BUG-008) only while each proposal still holds its offer
      // (BUG-078), then derive the request: 'matched'.
      await closeProposals(q, match.request_id);
      await reconcileRequestStatus(q, match.request_id);

      // Fetch enriched match data for response (includes payload for frontend fulfillment panel)
      const enriched = await q(
        `SELECT m.*, r.request_type, r.payload, r.title as request_title
         FROM requests.matches m
         JOIN requests.help_requests r ON m.request_id = r.id
         WHERE m.id = $1 AND ${matchParticipantSql('r', 'm', '$2')}`,
      [id, user_id]
      );
      return { enriched };
    });

    if ('conflict' in result) {
      return result.conflict === 'matched'
        ? res.status(409).json({
            success: false,
            message: 'This request was just matched with someone else',
            error: 'ALREADY_MATCHED',
          })
        : res.status(409).json({
            success: false,
            message: 'This request is no longer open',
            error: 'REQUEST_NOT_OPEN',
          });
    }

    // Publish event
    await publishEvent('match_accepted', {
      match_id: id,
      request_id: match.request_id,
      requester_id: match.requester_id,
      responder_id: match.responder_id,
      accepted_by: user_id,
    });

    res.json({
      success: true,
      message: 'Match accepted successfully',
      data: result.enriched.rows[0],
    });
  } catch (error: any) {
    (req as any).logger?.error('Error accepting match', error instanceof Error ? error : new Error(String(error)), { service: 'request-service' });
    res.status(500).json({
      success: false,
      message: 'Failed to accept match',
      error: error.message,
    });
  }
});

// PUT /matches/:id/reject - Reject a proposed match
router.put('/:id/reject', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    // ADR-064: authorize from the verified JWT identity, never `body.user_id`.
    const user_id = req.user!.userId;

    // Get match details
    const matchCheck = await query(
      `SELECT
        m.id, m.request_id, m.offer_id, m.status, m.responder_id,
        r.requester_id
      FROM requests.matches m
      LEFT JOIN requests.help_requests r ON m.request_id = r.id
      WHERE m.id = $1 AND ${matchParticipantSql('r', 'm', '$2')}`,
      [id, user_id]
    );

    if (matchCheck.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'Match not found',
      });
    }

    const match = matchCheck.rows[0];

    // Verify user is a match participant
    if (match.requester_id !== user_id && match.responder_id !== user_id) {
      return res.status(403).json({
        success: false,
        message: 'Only match participants can reject or withdraw.',
      });
    }

    // Atomic reject: mark rejected → free the linked offer → derive the request, all in one transaction, so a
    // mid-sequence failure can't strand the offer or split match/request state.
    const rejected = await withTransaction(async (q) => {
      // Serialize against a concurrent accept on the same request (accept takes the same lock first), so reject can
      // never run between accept's read and commit.
      await lockRequest(q, match.request_id);

      // Reject only while still proposed. Without the status guard a reject racing an
      // accept could flip an accepted (or completed) match back to 'rejected'.
      const result = await q(
        `UPDATE requests.matches
         SET status = 'rejected'
         WHERE id = $1 AND status = 'proposed'`,
        [id]
      );
      if (result.rowCount === 0) {
        return false;
      }

      // Free the linked offer only when no other match holds it (BUG-089); a withdrawn offer stays withdrawn (BUG-078).
      if (match.offer_id) {
        await releaseOffer(q, match.offer_id);
      }

      // BUG-075: derive the request instead of reopening it. A completed, cancelled or dibs_pending request stays so.
      await reconcileRequestStatus(q, match.request_id);
      return true;
    });

    // The match left 'proposed' before we got the lock (accepted/completed/cancelled
    // concurrently, or already rejected) — nothing to reject.
    if (!rejected) {
      return res.status(409).json({
        success: false,
        message: 'Match is no longer awaiting a response',
        error: 'MATCH_NOT_PROPOSED',
      });
    }

    // Publish event
    await publishEvent('match_rejected', {
      match_id: id,
      request_id: match.request_id,
    });

    res.json({
      success: true,
      message: 'Match rejected successfully',
    });
  } catch (error: any) {
    (req as any).logger?.error('Error rejecting match', error instanceof Error ? error : new Error(String(error)), { service: 'request-service' });
    res.status(500).json({
      success: false,
      message: 'Failed to reject match',
      error: error.message,
    });
  }
});

// PUT /matches/:id/complete - Mark match as completed
router.put('/:id/complete', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    // ADR-064: authorize from the verified JWT identity, never `body.user_id`.
    // `complete` is the highest-impact action — a forged completion publishes
    // `match_completed`, which awards karma.
    const user_id = req.user!.userId;

    // Get match details
    const matchCheck = await query(
      `SELECT
        m.id, m.request_id, m.offer_id, m.responder_id, m.status,
        r.requester_id,
        o.offerer_id
      FROM requests.matches m
      LEFT JOIN requests.help_requests r ON m.request_id = r.id
      LEFT JOIN requests.help_offers o ON m.offer_id = o.id
      WHERE m.id = $1 AND ${matchParticipantSql('r', 'm', '$2')}`,
      [id, user_id]
    );

    if (matchCheck.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'Match not found',
      });
    }

    const match = matchCheck.rows[0];

    // Verify user is requester or responder
    if (match.requester_id !== user_id && match.responder_id !== user_id) {
      return res.status(403).json({
        success: false,
        message: 'Only the requester or responder can complete this match',
      });
    }

    const isRequester = match.requester_id === user_id;

    // Sprint 126: completing an already-completed match is IDEMPOTENT, not a second completion.
    //
    // `m.status` was selected here and never checked, so a participant could call this repeatedly.
    // Each call re-stamped `completed_at = CURRENT_TIMESTAMP` and re-published `match_completed`.
    // On its own that mostly re-awarded karma; since ADR-096 the projection identity makes the
    // repeat award a no-op — but the moving `completed_at` is worse than the duplicate was. It
    // shifts the strictly-before as-of boundary, so a replay can select a different top-3 community
    // set or cross a 10/50/100 milestone it had not crossed, producing rows under NEW identities
    // the unique index cannot absorb. It also makes stored rows disagree with what replay derives,
    // which the backfill reports as a BLOCKING CONFLICTING_KARMA_PROJECTION anomaly — i.e. one
    // double-click could refuse the whole standing backfill.
    //
    // Returning success rather than 409 keeps retrying clients working; the completion they asked
    // for is, after all, already true.
    if (match.status === 'completed') {
      return res.json(ALREADY_COMPLETED);
    }

    const doneAtColumn = isRequester ? 'requester_done_at' : 'responder_done_at';

    // BUG-074: record a mark only while the match is 'matched'. The guard is in the UPDATE, not the read above:
    // a cancel or a second final mark committing in between is invisible to that read, and the UPDATE re-checks
    // its WHERE on the committed row. A row that turns out already completed keeps the idempotent answer.
    const outcome = await withTransaction(async (q) => {
      // BUG-078: COALESCE keeps the first mark's time, so a repeat mark (a double click) does not move it.
      // Use a RETURNING clause to get both done_at values in a single statement so we
      // can check if both parties have now confirmed.
      const updateResult = await q(
        `UPDATE requests.matches
         SET ${doneAtColumn} = COALESCE(${doneAtColumn}, CURRENT_TIMESTAMP)
         WHERE id = $1 AND status = 'matched'
         RETURNING requester_done_at, responder_done_at`,
        [id]
      );
      if (updateResult.rowCount === 0) {
        const current = await q(`SELECT status FROM requests.matches WHERE id = $1`, [id]);
        return current.rows[0]?.status === 'completed' ? 'already_completed' as const : 'not_completable' as const;
      }

      const updated = updateResult.rows[0];
      const finished = updated.requester_done_at !== null && updated.responder_done_at !== null;

      if (finished) {
        // Both parties have confirmed — finalize the match
        await q(
          `UPDATE requests.matches
           SET status = 'completed', completed_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [id]
        );

        // BUG-078: derive the request, never overwrite it: a cancelled request stays cancelled, and one with a second
        // helper still matched stays matched. Match row first, then the request row, the same order as cancel.
        await reconcileRequestStatus(q, match.request_id);

        // BUG-093 (Sprint 138): a standing offer is reusable. The match is completed and no longer holds its offer,
        // so free it unless another proposed or matched exchange still does. Match → request → offer, as cancel.
        if (match.offer_id) await releaseOffer(q, match.offer_id);
      }
      return finished ? 'completed' as const : 'recorded' as const;
    });

    if (outcome === 'already_completed') {
      return res.json(ALREADY_COMPLETED);
    }
    if (outcome === 'not_completable') {
      return res.status(409).json({
        success: false,
        message: 'Only an exchange in progress can be marked done',
        error: 'MATCH_NOT_COMPLETABLE',
      });
    }
    const bothDone = outcome === 'completed';

    if (bothDone) {
      // Publish event once, only when fully complete (karma is awarded here). After
      // commit so we never publish on a rolled-back completion.
      await publishEvent('match_completed', {
        match_id: id,
        request_id: match.request_id,
        offer_id: match.offer_id,
        requester_id: match.requester_id,
        responder_id: match.responder_id,
      });

      // Fire-and-forget: log match_completed to feed_events (for the helper)
      void query(
        `INSERT INTO requests.feed_events (user_id, request_id, event_type)
         VALUES ($1, $2, 'match_completed')
         ON CONFLICT DO NOTHING`,
        [match.responder_id, match.request_id]
      ).catch((e: any) => (req as any).logger?.error('feed-completion-log failed', e instanceof Error ? e : new Error(String(e)), { service: 'request-service', step: 'feed-completion-log' }));
    }

    res.json({
      success: true,
      // Let the frontend know whether the match is fully done or still waiting
      // for the other party. The frontend uses this to decide what copy to show.
      data: {
        fully_completed: bothDone,
        waiting_for: bothDone ? null : (isRequester ? 'helper' : 'requester'),
      },
      message: bothDone
        ? 'Match completed successfully'
        : 'Your completion recorded — waiting for the other party',
    });
  } catch (error: any) {
    (req as any).logger?.error('Error completing match', error instanceof Error ? error : new Error(String(error)), { service: 'request-service' });
    res.status(500).json({
      success: false,
      message: 'Failed to complete match',
      error: error.message,
    });
  }
});

// DELETE /matches/:id - Cancel match
router.delete('/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    // ADR-064: authorize from the verified JWT identity, never `body.user_id`.
    const user_id = req.user!.userId;

    // Get match details
    const matchCheck = await query(
      `SELECT
        m.id, m.request_id, m.offer_id, m.responder_id,
        r.requester_id,
        o.offerer_id
      FROM requests.matches m
      LEFT JOIN requests.help_requests r ON m.request_id = r.id
      LEFT JOIN requests.help_offers o ON m.offer_id = o.id
      WHERE m.id = $1 AND ${matchParticipantSql('r', 'm', '$2')}`,
      [id, user_id]
    );

    if (matchCheck.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'Match not found',
      });
    }

    const match = matchCheck.rows[0];

    // Verify user is requester or responder
    if (match.requester_id !== user_id && match.responder_id !== user_id) {
      return res.status(403).json({
        success: false,
        message: 'Only the requester or responder can cancel this match',
      });
    }

    // BUG-074: cancel only an exchange in progress. The guard is in the UPDATE, not in a status check made before
    // the transaction: a completion committing in between would be invisible to that check, and the UPDATE
    // re-checks its WHERE on the committed row. Lock order is match row, then request row, the same as complete,
    // so a cancel and a completion cannot deadlock. The request's status is then derived from its rows (src/db/requestStatus.ts).
    const cancelled = await withTransaction(async (q) => {
      const result = await q(
        `UPDATE requests.matches
         SET status = 'cancelled'
         WHERE id = $1 AND status = 'matched'`,
        [id]
      );
      if (result.rowCount === 0) {
        return false;
      }

      // Derive the request: it changes only if no other helper is still matched on it, to 'completed' if a completed
      // exchange remains and 'open' otherwise (BUG-074); a cancelled request stays cancelled. Match row first, then the
      // request row (inside reconcile), the same order as complete.
      await reconcileRequestStatus(q, match.request_id);

      // Free the offer only when no other match holds it (BUG-089); a withdrawn offer stays withdrawn.
      if (match.offer_id) {
        await releaseOffer(q, match.offer_id);
      }
      return true;
    });

    if (!cancelled) {
      return res.status(409).json({
        success: false,
        message: 'Only an exchange in progress can be cancelled',
        error: 'MATCH_NOT_CANCELLABLE',
      });
    }

    // Publish event (after commit, only for a cancel that happened)
    await publishEvent('match_cancelled', {
      match_id: id,
      request_id: match.request_id,
      offer_id: match.offer_id,
      requester_id: match.requester_id,
      responder_id: match.responder_id,
      cancelled_by: user_id,
    });

    res.json({
      success: true,
      message: 'Match cancelled successfully',
    });
  } catch (error: any) {
    (req as any).logger?.error('Error cancelling match', error instanceof Error ? error : new Error(String(error)), { service: 'request-service' });
    res.status(500).json({
      success: false,
      message: 'Failed to cancel match',
      error: error.message,
    });
  }
});

export default router;
