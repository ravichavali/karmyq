import { Router, Request, Response } from 'express';
import { query, withTransaction } from '../database/db';
import { ADMISSION_RETRY_MESSAGE, isAdmissionRetry, lockCommunity } from '../database/admission';
import { readDecaySettings, writeDecaySettings } from '../services/decaySettings';
import { getLiveRole } from '../utils/liveRole';

const router = Router();
type Params = { communityId: string };
const lifetimeColumns = 'id, community_id, request_ttl_days, offer_ttl_days, message_ttl_days, notification_ttl_days, activity_types, created_at, updated_at';

async function getSettings(communityId: string, q = query) {
  const { rows } = await q(`SELECT ${lifetimeColumns} FROM communities.settings WHERE community_id = $1`, [communityId]);
  let settings = rows[0];
  if (!settings) {
    await q('INSERT INTO communities.settings (community_id) VALUES ($1) ON CONFLICT DO NOTHING', [communityId]);
    settings = (await q(`SELECT ${lifetimeColumns} FROM communities.settings WHERE community_id = $1`, [communityId])).rows[0];
  }
  const { hasConfig, ...decay } = await readDecaySettings(communityId, q);
  return { ...settings, ...decay };
}

/**
 * GET /communities/:communityId/settings
 * Get community TTL and decay settings
 */
router.get('/:communityId/settings', async (req: Request<Params>, res: Response) => {
  try {
    const { communityId } = req.params;
    const userId = (req as any).user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    // Verify user is a member of this community
    const memberCheck = await query(
      `SELECT role FROM communities.members
       WHERE community_id = $1 AND user_id = $2 AND status = 'active'`,
      [communityId, userId]
    );

    if (memberCheck.rowCount === 0) {
      return res.status(403).json({
        success: false,
        message: 'You must be a member of this community to view settings',
      });
    }

    res.json({
      success: true,
      data: await getSettings(communityId),
    });
  } catch (error: any) {
    (req as any).logger?.error('Error fetching community settings', error instanceof Error ? error : new Error(String(error)), { service: 'community-service' });
    res.status(500).json({
      success: false,
      message: 'Failed to fetch community settings',
      error: error.message,
    });
  }
});

/**
 * PATCH /communities/:communityId/settings
 * Update community TTL and decay settings (admin only)
 */
router.patch('/:communityId/settings', async (req: Request<Params>, res: Response) => {
  try {
    const { communityId } = req.params;
    const userId = (req as any).user?.userId;
    const {
      request_ttl_days,
      offer_ttl_days,
      message_ttl_days,
      notification_ttl_days,
      karma_decay_half_life_days,
      trust_decay_half_life_days,
      activity_types,
    } = req.body;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    // Verify user is an admin of this community
    const memberCheck = await query(
      `SELECT role FROM communities.members
       WHERE community_id = $1 AND user_id = $2 AND status = 'active'`,
      [communityId, userId]
    );

    if (memberCheck.rowCount === 0 || memberCheck.rows[0].role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Only community admins can update settings',
      });
    }

    // Validate TTL values (must be positive and reasonable)
    const ttlFields = { request_ttl_days, offer_ttl_days, message_ttl_days, notification_ttl_days };
    for (const [field, value] of Object.entries(ttlFields)) {
      if (value !== undefined) {
        if (typeof value !== 'number' || value < 1 || value > 365) {
          return res.status(400).json({
            success: false,
            message: `${field} must be between 1 and 365 days`,
          });
        }
      }
    }

    const retired = ['reputation_half_life_months', 'karma_half_life_months', 'karma_decay_enabled'];
    if (retired.some(field => Object.prototype.hasOwnProperty.call(req.body, field))) {
      return res.status(400).json({
        success: false,
        error: 'RETIRED_DECAY_SETTING',
        message: 'Set karma_decay_half_life_days instead (0 means no decay).',
      });
    }
    const decay = { karma_decay_half_life_days, trust_decay_half_life_days };
    for (const [field, value] of Object.entries(decay)) {
      const minimum = field === 'karma_decay_half_life_days' ? 0 : 30;
      if (value !== undefined && (typeof value !== 'number' || !Number.isInteger(value) || value < minimum || value > 365)) {
        return res.status(400).json({
          success: false,
          error: 'INVALID_DECAY_SETTING',
          message: `${field} must be an integer from ${minimum} to 365 days`,
        });
      }
    }

    // Validate activity types (must be valid array)
    if (activity_types !== undefined) {
      if (!Array.isArray(activity_types)) {
        return res.status(400).json({
          success: false,
          message: 'activity_types must be an array',
        });
      }
      const validTypes = ['complete_request', 'complete_offer', 'post_request', 'post_offer', 'join_community'];
      for (const type of activity_types) {
        if (!validTypes.includes(type)) {
          return res.status(400).json({
            success: false,
            message: `Invalid activity type: ${type}. Valid types: ${validTypes.join(', ')}`,
          });
        }
      }
    }

    // Build update query dynamically
    const updates: string[] = [];
    const values: any[] = [];
    let paramCount = 1;

    if (request_ttl_days !== undefined) {
      updates.push(`request_ttl_days = $${paramCount++}`);
      values.push(request_ttl_days);
    }
    if (offer_ttl_days !== undefined) {
      updates.push(`offer_ttl_days = $${paramCount++}`);
      values.push(offer_ttl_days);
    }
    if (message_ttl_days !== undefined) {
      updates.push(`message_ttl_days = $${paramCount++}`);
      values.push(message_ttl_days);
    }
    if (notification_ttl_days !== undefined) {
      updates.push(`notification_ttl_days = $${paramCount++}`);
      values.push(notification_ttl_days);
    }
    if (activity_types !== undefined) {
      updates.push(`activity_types = $${paramCount++}`);
      values.push(JSON.stringify(activity_types));
    }

    const updatesDecay = Object.values(decay).some(value => value !== undefined);
    if (updates.length === 0 && !updatesDecay) {
      return res.status(400).json({
        success: false,
        message: 'No valid fields to update',
      });
    }

    const data = await withTransaction(async q => {
      // The community before its config row, the order every writer of either takes (Sprint 163). The caller must still
      // be an admin once it is held.
      await lockCommunity(q, communityId);
      if ((await getLiveRole(communityId, userId, q)) !== 'admin') return null;
      if (updates.length > 0) {
        await q(
          `INSERT INTO communities.settings (community_id, ${updates.map(u => u.split(' = ')[0]).join(', ')})
           VALUES ($${paramCount}, ${values.map((_, i) => `$${i + 1}`).join(', ')})
           ON CONFLICT (community_id) DO UPDATE SET ${updates.join(', ')}`,
          [...values, communityId],
        );
      }
      if (updatesDecay) await writeDecaySettings(communityId, decay, q);
      return getSettings(communityId, q);
    });

    if (!data) {
      return res.status(403).json({
        success: false,
        message: 'Only community admins can update settings',
      });
    }

    res.json({
      success: true,
      data,
      message: 'Community settings updated successfully',
    });
  } catch (error: any) {
    if (isAdmissionRetry(error)) {
      return res.status(503).json({ success: false, error: 'ADMISSION_RETRY', message: ADMISSION_RETRY_MESSAGE });
    }
    (req as any).logger?.error('Error updating community settings', error instanceof Error ? error : new Error(String(error)), { service: 'community-service' });
    res.status(500).json({
      success: false,
      message: 'Failed to update community settings',
      error: error.message,
    });
  }
});

/**
 * GET /communities/:communityId/settings/decay-preview
 * Preview what the decay effect would be for different half-life values
 */
router.get('/:communityId/settings/decay-preview', async (req: Request<Params>, res: Response) => {
  try {
    const { communityId } = req.params;
    const userId = (req as any).user?.userId;
    const { half_life_days } = req.query;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    // Verify user is an admin of this community
    const memberCheck = await query(
      `SELECT role FROM communities.members
       WHERE community_id = $1 AND user_id = $2 AND status = 'active'`,
      [communityId, userId]
    );

    if (memberCheck.rowCount === 0 || memberCheck.rows[0].role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Only community admins can view decay preview',
      });
    }

    if (half_life_days !== undefined &&
        (typeof half_life_days !== 'string' || !/^\d+$/.test(half_life_days) || Number(half_life_days) > 365)) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_KARMA_DECAY_DAYS',
        message: 'half_life_days must be an integer from 0 to 365',
      });
    }
    const halfLife = half_life_days === undefined
      ? (await readDecaySettings(communityId)).karma_decay_half_life_days
      : Number(half_life_days);
    const at = (days: number) => halfLife === 0 ? 100 : Math.round(100 * Math.pow(0.5, days / halfLife));

    res.json({
      success: true,
      data: {
        half_life_days: halfLife,
        decay_preview: { original_karma: 100, after_30_days: at(30), after_90_days: at(90), after_180_days: at(180), after_360_days: at(360) },
        explanation: halfLife === 0 ? 'Karma does not fade.' : `Karma has a ${halfLife}-day half-life.`,
      },
    });
  } catch (error: any) {
    (req as any).logger?.error('Error generating decay preview', error instanceof Error ? error : new Error(String(error)), { service: 'community-service' });
    res.status(500).json({
      success: false,
      message: 'Failed to generate decay preview',
      error: error.message,
    });
  }
});

export default router;
