import Queue from 'bull';
import { forgetOldJobs, startConsumerQueue, EventHandler, type Query } from '@karmyq/shared';
import { createNotification } from '../services/notificationService';
import type { NotificationType } from '../templates/notificationTemplates';
import { query } from '../database/db';
import { sendPush } from '../lib/expoPush';
import { queueActivityEmail } from '../email/outbox';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

const completionQueue = new Queue('karmyq-completion-notification', REDIS_URL);
completionQueue.on('error', error => console.error('Completion queue error:', error));
// Only notification-service consumes this queue; unrelated workers cannot steal directed jobs.
const directedQueue = new Queue('karmyq-directed-notifications', REDIS_URL);
directedQueue.on('error', error => console.error('Directed notification queue error:', error));

// ADR-101 / BUG-060: routed handlers are collected here and attached by startConsumerQueue, after it
// validates them against the routing table, to this service's own queue (no other service's workers
// attach to it).
const handlers: Record<string, EventHandler> = {};
const register = (name: string, handler: EventHandler) => { handlers[name] = logged(name, handler); };

/**
 * A job carries ids only (Sprint 164, packages/shared/events/payloads.ts): every handler looks names, titles and words up
 * when it runs, so a job that waited says what is true now. Log lines carry the event's name and the job's id.
 */
function logged(name: string, handler: EventHandler): EventHandler {
  return async (job) => {
    console.log(`Processing ${name}, job ${job.id}`);
    try {
      await handler(job);
    } catch (error) {
      console.error(`❌ ${name}, job ${job.id} failed:`, error);
      throw error;
    }
  };
}

/** Try every one, so a failure for one person costs nobody else, then throw the first failure so the queue tries again. */
async function tryEach<T>(items: T[], attempt: (item: T) => Promise<unknown>): Promise<void> {
  const failures: unknown[] = [];
  for (const item of items) await attempt(item).catch((error) => failures.push(error));
  if (failures.length) throw failures[0];
}

const one = async (sql: string, params: unknown[]) => (await query(sql, params as any[])).rows[0];

/** A push is sent at most once: a failure is logged and the job is not run again for it. */
async function tryPush(push: Parameters<typeof sendPush>[0]): Promise<void> {
  await sendPush(push).catch((error) => console.error('A push could not be sent:', error));
}

/** One notice for each active member of a community. On a second run, `createNotification` leaves out who has it. */
async function notifyMembers(communityId: string, type: NotificationType, data: Record<string, unknown>): Promise<void> {
  const members = await query(
    `SELECT user_id FROM communities.members WHERE community_id = $1 AND status = 'active'`,
    [communityId]
  );
  await tryEach(members.rows, (member) => (
    createNotification({ user_id: member.user_id, type, actor_id: null, data: { ...data, community_id: communityId } })
  ));
  console.log(`✅ ${type} notifications sent to ${members.rows.length} members`);
}

async function notifySplitVoters(type: 'split_vote_started' | 'split_vote_closed', payload: any): Promise<void> {
  const { community_id, proposal_id, voting_ends_at } = payload;
  const vote = await one(
    `SELECT c.name, p.group_a_name, p.group_b_name
     FROM communities.split_proposals p JOIN communities.communities c ON c.id = p.community_id WHERE p.id = $1`,
    [proposal_id]
  );
  if (!vote) return;
  await notifyMembers(community_id, type, {
    proposal_id, community_name: vote.name, group_a_name: vote.group_a_name, group_b_name: vote.group_b_name, voting_ends_at,
  });
}

/** Both communities vote, and each member's link opens their own community. */
async function notifyFusionVoters(type: 'fusion_vote_started' | 'fusion_vote_closed', payload: any): Promise<void> {
  const { proposal_id, community_a_id, community_b_id, voting_ends_at } = payload;
  const vote = await one('SELECT merged_community_name FROM communities.fusion_proposals WHERE id = $1', [proposal_id]);
  if (!vote) return;
  await tryEach([community_a_id, community_b_id], (communityId) => (
    notifyMembers(communityId, type, { proposal_id, merged_community_name: vote.merged_community_name, voting_ends_at })
  ));
}

/** A provider's offer with the two people, as it is now. Jobs queued before Sprint 164 spell the id differently. */
const providerOffer = (payload: any) => one(
  `SELECT o.id, o.price, o.status, o.provider_user_id, r.requester_id
   FROM provider.offers o JOIN requests.help_requests r ON r.id = o.request_id WHERE o.id = $1`,
  [payload?.offer_id ?? payload?.offerId]
);
/** Held until the push has left, so an offer that is withdrawn meanwhile waits, or came first and nothing leaves. */
const offerStill = (id: string, status: string) => async (q: Query) =>
  (await q('SELECT 1 FROM provider.offers WHERE id = $1 AND status = $2 FOR SHARE', [id, status])).rows.length > 0;

/** The dibs with the two people and their names, as they are now. */
const dibsRow = (id: string) => one(
  `SELECT d.requester_id, d.provider_user_id, d.expires_at, asker.name AS requester_name, provider.name AS provider_name
   FROM requests.dibs d
   JOIN auth.users asker ON asker.id = d.requester_id
   JOIN auth.users provider ON provider.id = d.provider_user_id
   WHERE d.id = $1`,
  [id]
);

export async function initEventSubscriber() {
  try {
    // Someone offered to help: tell the person who asked.
    register('match_created', async (job) => {
      const { match_id, request_id, requester_id, responder_id } = job.data.payload;
      const found = await one(
        `SELECT r.title, helper.name AS responder_name
         FROM requests.help_requests r JOIN auth.users helper ON helper.id = $2 WHERE r.id = $1`,
        [request_id, responder_id]
      );
      if (!found) return;
      await createNotification({
        user_id: requester_id,
        type: 'match_created',
        actor_id: responder_id,
        data: { match_id, request_id, request_title: found.title, responder_name: found.responder_name },
        email: { kind: 'offer_received', subject_id: match_id },
      });
    });

    // Someone pressed accept: tell the other person. For an offer that is the helper; for a match that an admin proposed
    // the helper accepts, so it is the person who asked (Sprint 164).
    register('match_accepted', async (job) => {
      const { match_id, request_id, requester_id, responder_id, accepted_by } = job.data.payload;
      if (![requester_id, responder_id].includes(accepted_by)) return;
      const recipientHelps = accepted_by === requester_id;
      const found = await one(
        `SELECT r.title, accepter.name AS actor_name
         FROM requests.help_requests r JOIN auth.users accepter ON accepter.id = $2 WHERE r.id = $1`,
        [request_id, accepted_by]
      );
      if (!found) return;
      await createNotification({
        user_id: recipientHelps ? responder_id : requester_id,
        type: 'match_accepted',
        actor_id: accepted_by,
        data: {
          match_id, request_id, request_title: found.title, actor_name: found.actor_name, recipient_helps: recipientHelps,
        },
        email: { kind: 'offer_accepted', subject_id: match_id },
      });
    });

    // An exchange in progress was cancelled: tell the other person, in the app only. The notice is the same whoever or
    // whatever cancelled it, in its words and in what it stores, so it can't be read as "they left" or "they blocked you".
    register('match_cancelled', async (job) => {
      const { match_id, request_id, requester_id, responder_id, cancelled_by } = job.data.payload;
      await tryEach([requester_id, responder_id].filter((person) => person && person !== cancelled_by), (person) => (
        createNotification({ user_id: person, type: 'match_cancelled', actor_id: null, data: { match_id, request_id } })
      ));
    });

    // Process match_completed events
    const handleCompletion = logged('match_completed', async (job) => {
      const { match_id, request_id, requester_id, responder_id } = job.data.payload;
      const request = await one('SELECT title FROM requests.help_requests WHERE id = $1', [request_id]);
      if (!request) return;
      for (const user_id of [requester_id, responder_id]) {
        await createNotification({
          user_id, type: 'match_completed', actor_id: null, data: { match_id, request_id, request_title: request.title },
        });
      }
    });
    completionQueue.process('match_completed', handleCompletion);

    // Delayed/retried jobs resolve the live request and its current target audience again.
    // No community fan-out, provider routing or public push summary belongs here.
    directedQueue.process('directed_request_created', logged('directed_request_created', async (job) => {
      const { request_id } = job.data.payload;
      const audience = await query(`SELECT recipient.id AS user_id,r.title,r.inventory_item_id,r.requester_id,u.name AS requester_name
        FROM requests.help_requests r
        JOIN auth.users u ON u.id=r.requester_id
        JOIN auth.users recipient ON recipient.id=r.directed_to_user_id OR EXISTS (
          SELECT 1 FROM communities.members cm WHERE cm.community_id=r.directed_to_community_id
          AND cm.user_id=recipient.id AND cm.status='active' AND cm.role='admin')
        WHERE r.id=$1 AND r.is_directed AND r.status='open' AND NOT r.expired
          AND recipient.id<>r.requester_id`, [request_id]);
      for (const recipient of audience.rows) {
        await createNotification({
          user_id: recipient.user_id, type: 'directed_request_created', actor_id: recipient.requester_id,
          data: {
            request_id, requester_name: recipient.requester_name,
            request_title: recipient.title, inventory_item_id: recipient.inventory_item_id,
          },
        });
      }
      await query('UPDATE inventory.borrow_notification_outbox SET delivered_at=NOW() WHERE request_id=$1', [request_id]);
    }));

    // Process request_created events
    register('request_created', async (job) => {
      const { request_id, community_id, requester_id, service_type } = job.data.payload;
      const ask = await one(
        `SELECT r.title, u.name AS requester_name
         FROM requests.help_requests r JOIN auth.users u ON u.id = r.requester_id WHERE r.id = $1 AND NOT r.is_directed`,
        [request_id]
      );
      if (!ask) return;
      const data = { request_id, request_title: ask.title, requester_name: ask.requester_name };

      // Notify all community members except requester
      const membersResult = await query(
        `SELECT user_id FROM communities.members
         WHERE community_id = $1 AND user_id != $2 AND status = 'active'`,
        [community_id, requester_id]
      );
      for (const member of membersResult.rows) {
        await createNotification({ user_id: member.user_id, type: 'new_request', actor_id: requester_id, data });
      }

      // Route to matching providers via direct DB query (preferred over internal HTTP call:
      // avoids network latency and the existing GET /requests/providers endpoint lacks community_id filtering)
      // member notifications sent first, provider routing is additive
      if (service_type) {
        // Filter by is_active only (not is_available): is_available defaults FALSE for new providers
        // and controls browse visibility, not notification routing. Providers should be notified
        // regardless of temporary availability status.
        const providersResult = await query(
          `SELECT DISTINCT pp.user_id
           FROM requests.provider_profiles pp
           JOIN communities.members cm ON cm.user_id = pp.user_id
           WHERE pp.service_type = $1
             AND pp.is_active = TRUE
             AND cm.community_id = $2
             AND cm.status = 'active'
             AND pp.user_id != $3`,
          [service_type, community_id, requester_id]
        );
        for (const provider of providersResult.rows) {
          await createNotification({
            user_id: provider.user_id, type: 'provider_request_matched', actor_id: requester_id, data: { ...data, service_type },
          });
        }
      }
    });

    // Someone asked to join: tell the community's admins, with the message as it stands on the membership.
    register('join_request_created', async (job) => {
      const { community_id, user_id } = job.data.payload;
      const request = await one(
        `SELECT m.id AS membership_id, m.join_request_message, c.name AS community_name, u.name AS user_name
         FROM communities.members m
         JOIN communities.communities c ON c.id = m.community_id
         JOIN auth.users u ON u.id = m.user_id
         WHERE m.community_id = $1 AND m.user_id = $2 AND m.status = 'pending'`,
        [community_id, user_id]
      );
      if (!request) return;
      const adminsResult = await query(
        `SELECT user_id FROM communities.members
         WHERE community_id = $1 AND role = 'admin' AND status = 'active'`,
        [community_id]
      );
      for (const admin of adminsResult.rows) {
        await createNotification({
          user_id: admin.user_id,
          type: 'join_request',
          actor_id: user_id,
          data: {
            community_id,
            community_name: request.community_name,
            membership_id: request.membership_id,
            user_id,
            user_name: request.user_name,
            message: request.join_request_message || null,
          },
        });
      }
    });

    // Process match_reminder events (published by cleanup-service cron job)
    register('match_reminder', async (job) => {
      const { match_id, responder_id, request_type, scheduled_at, travel_time_minutes } = job.data.payload;
      const match = await one(
        `SELECT r.id AS request_id, r.title FROM requests.matches m
         JOIN requests.help_requests r ON r.id = m.request_id WHERE m.id = $1 AND m.status = 'matched'`,
        [match_id]
      );
      if (!match) return;
      await createNotification({
        user_id: responder_id,
        type: 'match_reminder',
        actor_id: null,
        data: { match_id, request_id: match.request_id, scheduled_at, request_type, request_title: match.title, travel_time_minutes },
      });
    });

    // Handle preferred_provider_selected event
    register('preferred_provider_selected', async (job) => {
      const { provider_user_id, request_id, request_type } = job.data.payload;
      const ask = await one(
        `SELECT r.title, r.requester_id, u.name AS requester_name
         FROM requests.help_requests r JOIN auth.users u ON u.id = r.requester_id WHERE r.id = $1 AND NOT r.is_directed`,
        [request_id]
      );
      if (!provider_user_id || !ask) return;
      await createNotification({
        user_id: provider_user_id,
        type: 'preferred_provider_selected',
        actor_id: ask.requester_id,
        data: { request_id, requester_name: ask.requester_name, request_type, request_title: ask.title },
      });
    });

    // Handle provider_review_received event
    register('provider_review_received', async (job) => {
      const { provider_user_id, review_id } = job.data.payload;
      const review = provider_user_id && review_id && await one(
        `SELECT v.provider_id, v.reviewer_id, v.stars, v.review_text, u.name AS reviewer_name
         FROM reputation.provider_reviews v JOIN auth.users u ON u.id = v.reviewer_id WHERE v.id = $1`,
        [review_id]
      );
      if (!review) return;
      await createNotification({
        user_id: provider_user_id,
        type: 'provider_review_received',
        actor_id: review.reviewer_id,
        data: {
          review_id, provider_id: review.provider_id, reviewer_name: review.reviewer_name, rating: review.stars,
          review_excerpt: (review.review_text ?? '').substring(0, 80),
        },
      });
    });

    // Handle provider_went_on_duty event — push open requests in provider's communities
    register('provider_went_on_duty', async (job) => {
      // BUG-066: the publisher wraps every event as { eventType, payload, timestamp, source }.
      const { providerUserId, communityIds } = job.data.payload ?? {};
      if (!providerUserId || !communityIds?.length) return;

      const result = await query(
        `SELECT DISTINCT hr.id
         FROM requests.help_requests hr
         JOIN requests.request_communities rc ON rc.request_id = hr.id
         -- dibs_pending requests are excluded by the status = 'open' equality check
         WHERE /* not-directed */ NOT hr.is_directed AND rc.community_id = ANY($1) AND hr.status = 'open'
         LIMIT 10`,
        [communityIds]
      );
      const count = result.rows.length;
      if (count === 0) return;
      await tryPush({
        recipient: providerUserId,
        actor: null,
        title: 'Requests waiting in your community',
        body: `${count} open request${count > 1 ? 's' : ''} match your services. Tap to view.`,
        data: { type: 'provider_on_duty', count },
      });
    });

    // A provider made an offer: tell the person who asked, by push and by email. It has no notice of its own in the app.
    register('offer_submitted', async (job) => {
      const offer = await providerOffer(job.data.payload);
      if (!offer) return;
      await queueActivityEmail(query, offer.requester_id, 'offer_received', offer.id);
      const priceText = offer.price ? ` for $${offer.price}` : '';
      await tryPush({
        recipient: offer.requester_id,
        actor: offer.provider_user_id,
        title: 'Someone offered to help',
        body: `You received an offer${priceText}. Tap to review.`,
        data: { type: 'offer_received' },
        stillTrue: offerStill(offer.id, 'pending'),
      });
    });

    // The person who asked accepted a provider's offer: tell the provider.
    register('offer_accepted', async (job) => {
      const offer = await providerOffer(job.data.payload);
      if (!offer) return;
      await queueActivityEmail(query, offer.provider_user_id, 'offer_accepted', offer.id);
      await tryPush({
        recipient: offer.provider_user_id,
        actor: offer.requester_id,
        title: 'Offer accepted!',
        body: 'Your offer was accepted. Check your commitments.',
        data: { type: 'offer_accepted' },
        stillTrue: offerStill(offer.id, 'accepted'),
      });
    });

    // Handle offer_declined event — notify provider their offer was not accepted
    register('offer_declined', async (job) => {
      const offer = await providerOffer(job.data.payload);
      if (!offer) return;
      await tryPush({
        recipient: offer.provider_user_id,
        actor: offer.requester_id,
        title: 'Offer declined',
        body: 'Your offer was not accepted this time.',
        data: { type: 'offer_declined' },
        stillTrue: offerStill(offer.id, 'declined'),
      });
    });

    // Handle dibs_submitted event — notify provider that a requester wants their help first
    register('dibs_submitted', async (job) => {
      const { dibsId, requestId, providerUserId, expiresAt } = job.data.payload;
      const dibs = providerUserId && requestId && await dibsRow(dibsId);
      if (!dibs) return;
      const until = expiresAt ?? dibs.expires_at;
      const expiryTime = new Date(until).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
      await createNotification({
        user_id: providerUserId,
        type: 'dibs_submitted',
        actor_id: dibs.requester_id,
        data: {
          dibs_id: dibsId,
          request_id: requestId,
          requester_name: dibs.requester_name,
          expires_at: until,
          message: `${dibs.requester_name} wants your help first — respond by ${expiryTime}`,
        },
      });
    });

    // Handle dibs_accepted event — notify requester that the provider accepted
    register('dibs_accepted', async (job) => {
      const { dibsId, requestId } = job.data.payload;
      const dibs = dibsId && requestId && await dibsRow(dibsId);
      if (!dibs) return;
      await createNotification({
        user_id: dibs.requester_id,
        type: 'dibs_accepted',
        actor_id: dibs.provider_user_id,
        data: {
          dibs_id: dibsId, request_id: requestId, provider_name: dibs.provider_name,
          message: `${dibs.provider_name} accepted your dibs request`,
        },
      });
    });

    // Handle dibs_declined event — notify requester that provider passed, request is now public
    register('dibs_declined', async (job) => {
      const { dibsId, requestId } = job.data.payload;
      const dibs = dibsId && requestId && await dibsRow(dibsId);
      if (!dibs) return;
      await createNotification({
        user_id: dibs.requester_id,
        type: 'dibs_declined',
        actor_id: dibs.provider_user_id,
        data: {
          dibs_id: dibsId, request_id: requestId, provider_name: dibs.provider_name,
          message: `${dibs.provider_name} passed — your request is now public`,
        },
      });
    });

    // Handle dibs_expired event — notify requester that the dibs window closed, request is now public
    // Handles both camelCase (request-service test route) and snake_case (cleanup-service cron job) payloads
    register('dibs_expired', async (job) => {
      const { payload } = job.data;
      const dibsId = payload.dibsId ?? payload.dibs_id;
      const requestId = payload.requestId ?? payload.request_id;
      const dibs = dibsId && await dibsRow(dibsId);
      if (!dibs) return;
      await createNotification({
        user_id: dibs.requester_id,
        type: 'dibs_expired',
        actor_id: null,
        data: { dibs_id: dibsId, request_id: requestId, message: 'Your dibs window closed — your request is now public' },
      });
    });

    // A split or merge vote opened, or closed on its date without passing (Sprint 163): tell every active member.
    register('split_vote_started', (job) => notifySplitVoters('split_vote_started', job.data.payload));
    register('split_vote_closed', (job) => notifySplitVoters('split_vote_closed', job.data.payload));
    register('fusion_vote_started', (job) => notifyFusionVoters('fusion_vote_started', job.data.payload));
    register('fusion_vote_closed', (job) => notifyFusionVoters('fusion_vote_closed', job.data.payload));

    startConsumerQueue('notification', handlers, REDIS_URL);
    // A borrow job once held the ask's title too.
    void forgetOldJobs('karmyq-directed-notifications', () => directedQueue.getJobs(['completed', 'failed']));

    console.log('✅ Event subscriber initialized');
  } catch (error) {
    console.error('❌ Event subscriber initialization failed:', error);
    throw error;
  }
}
