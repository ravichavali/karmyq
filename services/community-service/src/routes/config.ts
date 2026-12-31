/**
 * Community Configuration Routes
 *
 * Endpoints for managing community configurations, templates, and copying configs.
 * Phase 1: Founder-only configuration updates.
 */

import { Router, Request, Response } from 'express';
import { query, withTransaction } from '../database/db';
import { ADMISSION_RETRY_MESSAGE, isAdmissionRetry, lockCommunity, requiresJoinApproval } from '../database/admission';
import { mergeAndValidateConfig, CommunityConfig } from '../services/config-validator';
import {
  admissionMirrors,
  CAP_MESSAGE,
  FOUNDER_CONFIG_FIELDS,
  isSupportedCap,
  readableConfig,
  withoutWithdrawn,
} from '../services/communityConfig';
import { publishEvent } from '../events/publisher';
import { getLiveRole } from '../utils/liveRole';

const router = Router();

type Refusal = { status: number; body: { message: string; errors?: unknown } };
const refuse = (status: number, message: string, errors?: unknown): Refusal =>
  ({ status, body: errors ? { message, errors } : { message } });

const answerRetry = (res: Response) =>
  res.status(503).json({ success: false, error: 'ADMISSION_RETRY', message: ADMISSION_RETRY_MESSAGE });

/**
 * GET /communities/:id/config
 * A community's settings, for its active members (Sprint 163, BUG-149). The join rule and the cap come from the
 * community itself.
 */
router.get('/:id/config', async (req: Request, res: Response) => {
  try {
    const { id: communityId } = req.params;
    const userId = (req as any).user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    // Read live, never from the token: a pending applicant and someone who left, the founder included, are not members.
    if (!(await getLiveRole(communityId, userId))) {
      return res.status(403).json({
        success: false,
        message: 'Only community members can see its configuration',
      });
    }

    const configResult = await query(
      `SELECT
        cc.id,
        cc.community_id,
        cc.visibility_mode,
        cc.outsider_response_allowed,
        cc.enabled_request_types,
        cc.karma_split_helper,
        cc.karma_split_requestor,
        cc.base_karma_pool_per_request,
        cc.karma_decay_half_life_days,
        cc.trust_depth_weight,
        cc.trust_breadth_weight,
        cc.trust_decay_half_life_days,
        cc.trust_path_max_hops,
        cc.min_interactions_for_trust,
        cc.request_approval_required,
        cc.new_member_karma_lockout_days,
        cc.joining_counts_as_interaction,
        cc.feed_weight_skill_match,
        cc.feed_weight_trust_distance,
        cc.feed_weight_community_relevance,
        cc.feed_weight_urgency,
        cc.feed_weight_requester_trust,
        cc.feed_weight_prior_interaction,
        cc.feed_weight_recency,
        cc.template_source,
        cc.provider_services_enabled,
        cc.provider_min_personal_trust_score,
        cc.provider_services_list,
        cc.created_at,
        cc.updated_at,
        c.access_type,
        c.max_members
      FROM communities.community_configs cc
      JOIN communities.communities c ON c.id = cc.community_id
      WHERE cc.community_id = $1`,
      [communityId]
    );

    if (configResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'Community configuration not found',
      });
    }

    // The join rule and cap come from the community, not from the row's copies of them.
    const { access_type, max_members, ...row } = configResult.rows[0];
    const config = readableConfig(row, { access_type, max_members });

    res.json({
      success: true,
      data: {
        community_id: config.community_id,
        config,
        template_source: config.template_source,
      },
    });
  } catch (error: any) {
    (req as any).logger?.error('Error fetching community config', error instanceof Error ? error : new Error(String(error)), { service: 'community-service', endpoint: 'GET /:id/config' });
    res.status(500).json({
      success: false,
      message: 'Failed to fetch community configuration',
      error: error.message,
    });
  }
});

/** The config columns a founder's save changes. A null provider setting has always meant "leave it as it is". */
function configChanges(updates: Record<string, unknown>): Partial<CommunityConfig> {
  return Object.fromEntries(FOUNDER_CONFIG_FIELDS
    .filter((field) => updates[field] !== undefined && !(field.startsWith('provider_') && updates[field] === null))
    .map((field) => [field, updates[field]]));
}

/**
 * PUT /communities/:id/config
 * Update community configuration (founder only for Phase 1)
 *
 * Join approval and the cap are saved on the community, everything else on its config row, in one transaction (Sprint
 * 163). A community without a config row can still have its join rule and cap saved: the row is not created, since that
 * would change what the community shows, so anything else in the same save refuses all of it. Settings that nothing
 * applies are ignored: an older client sends them along with the rest.
 */
router.put('/:id/config', async (req: Request, res: Response) => {
  try {
    const communityId = String(req.params.id);
    const userId = (req as any).user?.userId;
    const configUpdates = req.body?.config_updates || req.body;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    // The community first, then its config row, both held to the commit: a join, another save, a copy or a decay change
    // that crosses this one waits, and then starts from what this one left (Sprint 162, Sprint 163).
    const outcome = await withTransaction(async (q) => {
      const community = await lockCommunity(q, communityId);
      if (!community) return refuse(404, 'Community not found');

      // Sprint 153 (R1): the founder acts only while still an active member; a founder who left keeps no authority.
      if (community.creator_id !== userId || !(await getLiveRole(communityId, userId, q))) {
        return refuse(403, 'Only the community founder can update configuration (Phase 1)');
      }
      if (!configUpdates || typeof configUpdates !== 'object') return refuse(400, 'config_updates must be an object');

      const existing = (await q(
        `SELECT * FROM communities.community_configs
         WHERE community_id = $1
         FOR UPDATE`,
        [communityId]
      )).rows[0];

      const { join_approval_required: approval, member_cap: cap } = configUpdates;
      const changes = configChanges(configUpdates);
      const savesRule = approval !== undefined || cap !== undefined;
      if (!existing && (!savesRule || Object.keys(changes).length > 0)) {
        return refuse(404, 'Community configuration not found');
      }

      const validation = mergeAndValidateConfig({}, changes);
      const errors = [...validation.errors];
      if (approval !== undefined && typeof approval !== 'boolean') {
        errors.push({ field: 'join_approval_required', message: 'join_approval_required must be true or false' });
      }
      // An older cap outside 1 to 150 stays until someone changes it: a save that sends it back unchanged is fine.
      if (cap !== undefined && cap !== community.max_members && !isSupportedCap(cap)) {
        errors.push({ field: 'member_cap', message: CAP_MESSAGE });
      }
      if (errors.length > 0) return refuse(400, 'Invalid configuration', errors);

      const rule = { access_type: community.access_type, max_members: community.max_members };
      if (approval !== undefined && approval !== requiresJoinApproval(rule.access_type)) {
        rule.access_type = approval ? 'private' : 'public';
      }
      if (cap !== undefined) rule.max_members = cap;
      if (rule.access_type !== community.access_type || rule.max_members !== community.max_members) {
        await q(
          `UPDATE communities.communities SET access_type = $1, max_members = $2, updated_at = NOW() WHERE id = $3`,
          [rule.access_type, rule.max_members, communityId]
        );
      }
      if (!existing) return { config: admissionMirrors(rule) };

      const saved: Record<string, unknown> = { ...validation.config, ...admissionMirrors(rule) };
      const fields = Object.keys(saved);
      const updateResult = await q(
        `UPDATE communities.community_configs
         SET ${fields.map((field, i) => `${field} = $${i + 1}`).join(', ')}, updated_at = CURRENT_TIMESTAMP
         WHERE community_id = $${fields.length + 1}
         RETURNING *`,
        [...fields.map((field) => (field === 'enabled_request_types' ? JSON.stringify(saved[field]) : saved[field])), communityId]
      );
      return { config: readableConfig(updateResult.rows[0], rule) };
    });
    if (!('config' in outcome)) return res.status(outcome.status).json({ success: false, ...outcome.body });

    // Publish event
    await publishEvent('community.config.updated', {
      community_id: communityId,
      updated_by: userId,
      updated_at: new Date().toISOString(),
    });

    res.json({
      success: true,
      data: {
        community_id: communityId,
        config: outcome.config,
      },
      message: 'Community configuration updated successfully',
    });
  } catch (error: any) {
    if (isAdmissionRetry(error)) return answerRetry(res);
    (req as any).logger?.error('Error updating community config', error instanceof Error ? error : new Error(String(error)), { service: 'community-service', endpoint: 'PUT /:id/config' });
    res.status(500).json({
      success: false,
      message: 'Failed to update community configuration',
      error: error.message,
    });
  }
});

/**
 * GET /config-templates
 * Browse available configuration templates
 */
router.get('/config-templates', async (req: Request, res: Response) => {
  try {
    const { sort_by = 'usage', public_only = 'true' } = req.query;

    let orderBy = 'usage_count DESC';
    if (sort_by === 'name') {
      orderBy = 'name ASC';
    } else if (sort_by === 'created_at') {
      orderBy = 'created_at DESC';
    }

    const publicFilter = public_only === 'true' ? 'WHERE is_public = true' : '';

    const result = await query(
      `SELECT
        id,
        name,
        description,
        config_json,
        usage_count,
        created_at
      FROM communities.config_templates
      ${publicFilter}
      ORDER BY ${orderBy}`,
      []
    );

    // Add config preview for browsing
    const templates = result.rows.map(template => {
      const config = withoutWithdrawn(template.config_json);
      return {
        id: template.id,
        name: template.name,
        description: template.description,
        usage_count: template.usage_count,
        config_preview: {
          karma_split: `${config.karma_split_helper}/${config.karma_split_requestor}`,
          trust_model: config.trust_depth_weight > config.trust_breadth_weight ? 'depth-focused' : 'balanced',
          visibility: config.visibility_mode,
          member_cap: config.member_cap,
        },
        full_config: config,
        created_at: template.created_at,
      };
    });

    res.json({
      success: true,
      data: {
        templates,
      },
    });
  } catch (error: any) {
    (req as any).logger?.error('Error fetching config templates', error instanceof Error ? error : new Error(String(error)), { service: 'community-service', endpoint: 'GET /config-templates' });
    res.status(500).json({
      success: false,
      message: 'Failed to fetch configuration templates',
      error: error.message,
    });
  }
});

/** What a copy takes from the source, besides the request types it can add. */
const COPIED_CONFIG_FIELDS = [
  'visibility_mode',
  'karma_split_helper',
  'karma_split_requestor',
  'karma_decay_half_life_days',
  'trust_depth_weight',
  'trust_breadth_weight',
  'trust_decay_half_life_days',
  'min_interactions_for_trust',
] as const;

/**
 * POST /communities/:id/config/copy-from/:source_community_id
 * Copy configuration from another community. Who can join and how many is the target's own and is never copied, nor
 * are the settings that nothing applies (Sprint 163).
 */
router.post('/:id/config/copy-from/:source_community_id', async (req: Request, res: Response) => {
  try {
    const communityId = String(req.params.id);
    const sourceId = String(req.params.source_community_id);
    const userId = (req as any).user?.userId;
    const { include_request_types = false } = req.body;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    const outcome = await withTransaction(async (q) => {
      // The target community is locked before its config row, as in every other writer of either.
      const target = await lockCommunity(q, communityId);
      if (!target) return refuse(404, 'Target community not found');

      // Sprint 153 (R1): as above, the founder must still be an active member of the target community.
      if (target.creator_id !== userId || !(await getLiveRole(communityId, userId, q))) {
        return refuse(403, 'Only the community founder can update configuration');
      }

      const source = (await q('SELECT * FROM communities.community_configs WHERE community_id = $1', [sourceId])).rows[0];
      if (!source) return refuse(404, 'Source community configuration not found');

      // The source is public, or the founder is an active member of it. Visibility lives on the config row (BUG-136).
      // `hybrid` is listed by GET /configs/public but is not public here: copying it needs membership.
      if (source.visibility_mode !== 'public' && !(await getLiveRole(sourceId, userId, q))) {
        return refuse(403, 'Cannot copy configuration from private community unless you are a member');
      }

      const values = COPIED_CONFIG_FIELDS.map((field) => source[field]);
      const sets = COPIED_CONFIG_FIELDS.map((field, i) => `${field} = $${i + 1}`);
      if (include_request_types) {
        values.push(JSON.stringify(source.enabled_request_types));
        sets.push(`enabled_request_types = $${values.length}`);
      }
      const updated = (await q(
        `UPDATE communities.community_configs
         SET ${sets.join(', ')}, updated_at = CURRENT_TIMESTAMP
         WHERE community_id = $${values.length + 1}
         RETURNING *`,
        [...values, communityId]
      )).rows[0];

      // A target without a config row stays without one: creating it would change what the community shows.
      if (!updated) return refuse(404, 'Community configuration not found');
      return { config: readableConfig(updated, target) };
    });
    if (!('config' in outcome)) return res.status(outcome.status).json({ success: false, ...outcome.body });

    res.json({
      success: true,
      data: {
        community_id: communityId,
        config: outcome.config,
        copied_from: sourceId,
      },
      message: 'Configuration copied successfully',
    });
  } catch (error: any) {
    if (isAdmissionRetry(error)) return answerRetry(res);
    (req as any).logger?.error('Error copying community config', error instanceof Error ? error : new Error(String(error)), { service: 'community-service', endpoint: 'POST /:id/config/copy-from/:source_community_id' });
    res.status(500).json({
      success: false,
      message: 'Failed to copy community configuration',
      error: error.message,
    });
  }
});

/** What the open listing shows of a configuration, besides the join rule and the cap. */
const LISTED_CONFIG_FIELDS = [
  'visibility_mode',
  'enabled_request_types',
  'karma_split_helper',
  'karma_split_requestor',
  'karma_decay_half_life_days',
  'trust_depth_weight',
  'trust_breadth_weight',
  'trust_decay_half_life_days',
  'min_interactions_for_trust',
  'feed_weight_skill_match',
  'feed_weight_trust_distance',
  'feed_weight_community_relevance',
  'feed_weight_urgency',
] as const;

/**
 * GET /communities/configs/public
 * Browse configurations from thriving communities. Open to anyone, so it leaves out the settings that nothing applies.
 */
router.get('/configs/public', async (req: Request, res: Response) => {
  try {
    const { min_members = 0 } = req.query;

    const result = await query(
      `SELECT
        c.id as community_id,
        c.name,
        c.current_members as member_count,
        c.access_type,
        c.max_members,
        cc.*
      FROM communities.communities c
      JOIN communities.community_configs cc ON c.id = cc.community_id
      WHERE c.status = 'active'
        AND c.current_members >= $1
        AND (cc.visibility_mode = 'public' OR cc.visibility_mode = 'hybrid')
      ORDER BY c.current_members DESC
      LIMIT 20`,
      [min_members]
    );

    const communities = result.rows.map(row => ({
      community_id: row.community_id,
      name: row.name,
      member_count: row.member_count,
      config: readableConfig(Object.fromEntries(LISTED_CONFIG_FIELDS.map((field) => [field, row[field]])), row as any),
    }));

    res.json({
      success: true,
      data: {
        communities,
      },
    });
  } catch (error: any) {
    (req as any).logger?.error('Error fetching public community configs', error instanceof Error ? error : new Error(String(error)), { service: 'community-service', endpoint: 'GET /configs/public' });
    res.status(500).json({
      success: false,
      message: 'Failed to fetch public community configurations',
      error: error.message,
    });
  }
});

export default router;
