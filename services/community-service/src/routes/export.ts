import { Router, Request, Response } from 'express';
import pool from '../database/db';
import { createLogger } from '@karmyq/shared/utils/logger';
import { sendError } from '@karmyq/shared/utils/response';
import { DEFAULT_KARMA_DECAY_DAYS } from '../services/decaySettings';

const router = Router();
const logger = createLogger('community-service:export');

// A text cell starting with one of these runs as a formula in a spreadsheet (CSV injection); members
// control names and titles, and admins open these files. A leading quote makes the cell plain text.
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

// Helper to convert data to CSV
function toCSV(data: any[], headers?: string[]): string {
  if (!data || data.length === 0) return '';

  const keys = headers || Object.keys(data[0]);
  const headerRow = keys.join(',');
  const rows = data.map(row =>
    keys.map(key => {
      const value = row[key];
      if (value === null || value === undefined) return '';
      if (typeof value === 'string') {
        const text = FORMULA_PREFIX.test(value) ? `'${value}` : value;
        return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
      }
      if (value instanceof Date) return value.toISOString();
      return String(value);
    }).join(',')
  );

  return [headerRow, ...rows].join('\n');
}

// A calendar date (YYYY-MM-DD) that exists; Postgres would turn anything else into a 500. JS accepts
// year 0000, Postgres does not.
function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

// GET /communities/:communityId/export
// Export community data in JSON or CSV format
router.get('/:communityId/export', async (req: Request, res: Response) => {
  const { communityId } = req.params;
  const userId = (req as any).user?.userId;
  const format = (req.query.format as string || 'json').toLowerCase() as 'json' | 'csv';

  // Parse include options from query string
  const include = {
    members: req.query.members !== 'false',
    requests: req.query.requests !== 'false',
    matches: req.query.matches !== 'false',
    norms: req.query.norms !== 'false',
    settings: req.query.settings !== 'false',
    karma: req.query.karma !== 'false',
  };

  const dateStart = req.query.date_start;
  const dateEnd = req.query.date_end;

  try {
    // Verify user is admin of this community
    const memberCheck = await pool.query(`
      SELECT role FROM communities.members
      WHERE community_id = $1 AND user_id = $2 AND status = 'active'
    `, [communityId, userId]);

    if (memberCheck.rows.length === 0 || memberCheck.rows[0].role !== 'admin') {
      return sendError(res, 'FORBIDDEN', 'Only community admins can export data', 403);
    }

    if ([dateStart, dateEnd].some(value => value !== undefined && !isCalendarDate(value))) {
      return sendError(res, 'INVALID_DATE_RANGE', 'date_start and date_end must be dates (YYYY-MM-DD)', 400);
    }

    // Get community info
    const communityResult = await pool.query(`
      SELECT id, name, description, access_type, current_members, max_members, created_at
      FROM communities.communities
      WHERE id = $1
    `, [communityId]);

    if (communityResult.rows.length === 0) {
      return sendError(res, 'NOT_FOUND', 'Community not found', 404);
    }

    const exportData: any = {
      exported_at: new Date().toISOString(),
      community: communityResult.rows[0],
    };

    // Build date filter. The column is qualified per query: an unqualified created_at is ambiguous
    // once auth.users (which has its own created_at) is joined. It is always a predicate, used as
    // `AND (...)`, so the directed-surface gate can see that it cannot carry an OR past a guard.
    // Both bounds are always $2/$3; a missing one is NULL and does not filter (so a row with a NULL
    // timestamp still appears in an unfiltered export). date_end includes its whole day.
    const dateParams = [communityId, dateStart ?? null, dateEnd ?? null];
    const dateClauseFor = (column: string) =>
      `($2::date IS NULL OR ${column} >= $2::date) AND ($3::date IS NULL OR ${column} < $3::date + 1)`;

    // Export members
    if (include.members) {
      const membersResult = await pool.query(`
        SELECT
          m.id,
          m.user_id,
          u.name as user_name,
          u.email as user_email,
          m.role,
          m.status,
          m.joined_at
        FROM communities.members m
        JOIN auth.users u ON m.user_id = u.id
        WHERE m.community_id = $1 AND (${dateClauseFor('m.joined_at')})
        ORDER BY m.joined_at
      `, dateParams);
      exportData.members = membersResult.rows;
    }

    // Export help requests
    if (include.requests) {
      const requestsResult = await pool.query(`
        SELECT
          r.id,
          r.requester_id,
          u.name as requester_name,
          r.title,
          r.description,
          r.category,
          r.status,
          r.created_at,
          r.expires_at
        FROM requests.help_requests r
        JOIN auth.users u ON r.requester_id = u.id
        WHERE /* not-directed */ NOT r.is_directed
          AND EXISTS (SELECT 1 FROM requests.request_communities rc WHERE rc.request_id = r.id AND rc.community_id = $1)
          AND (${dateClauseFor('r.created_at')})
        ORDER BY r.created_at DESC
      `, dateParams);
      exportData.requests = requestsResult.rows;
    }

    // Export matches
    if (include.matches) {
      const matchesResult = await pool.query(`
        SELECT
          m.id,
          m.request_id,
          r.title as request_title,
          m.responder_id,
          u.name as responder_name,
          m.status,
          m.created_at,
          m.completed_at
        FROM requests.matches m
        JOIN requests.help_requests r ON m.request_id = r.id
        JOIN auth.users u ON m.responder_id = u.id
        WHERE /* not-directed */ NOT r.is_directed
          AND EXISTS (SELECT 1 FROM requests.request_communities rc WHERE rc.request_id = r.id AND rc.community_id = $1)
          AND (${dateClauseFor('m.created_at')})
        ORDER BY m.created_at DESC
      `, dateParams);
      exportData.matches = matchesResult.rows;
    }

    // Export norms
    if (include.norms) {
      const normsResult = await pool.query(`
        SELECT
          n.id,
          n.description,
          n.rationale,
          n.status,
          (SELECT COUNT(*) FROM communities.norm_approvals a WHERE a.norm_id = n.id)::int AS approval_count,
          n.created_by,
          u.name as creator_name,
          n.created_at
        FROM communities.norms n
        JOIN auth.users u ON n.created_by = u.id
        WHERE n.community_id = $1 AND (${dateClauseFor('n.created_at')})
        ORDER BY n.created_at
      `, dateParams);
      exportData.norms = normsResult.rows;
    }

    // Export settings
    if (include.settings) {
      const settingsResult = await pool.query(`
        SELECT
          settings.request_ttl_days,
          settings.offer_ttl_days,
          settings.message_ttl_days,
          settings.notification_ttl_days,
          COALESCE(cc.karma_decay_half_life_days, $2) AS karma_decay_half_life_days,
          settings.activity_types,
          settings.updated_at
        FROM communities.settings settings
        LEFT JOIN communities.community_configs cc ON cc.community_id = settings.community_id
        WHERE settings.community_id = $1
      `, [communityId, DEFAULT_KARMA_DECAY_DAYS]);
      exportData.settings = settingsResult.rows[0] || null;
    }

    // Reputation export — Sprint 112 (ADR-082). Member-level karma records, trust scores, and ranks
    // are NOT exported (no admin browsing exception for another member's exact reputation). Instead,
    // a non-identifying community aggregate is included ONLY when at least five distinct contributing members keep
    // it from being decomposed back to an individual; below that cohort the section is omitted.
    // Sprint 134: it is always all-time and ignores the date filter. Two overlapping windows that each
    // pass the cohort could otherwise be subtracted to recover one member's exact karma.
    if (include.karma) {
      const aggRes = await pool.query(`
        SELECT
          COUNT(DISTINCT k.user_id)::int AS participating_members,
          COUNT(*)::int AS transaction_count,
          COALESCE(SUM(k.points), 0)::int AS total_karma_points
        FROM reputation.karma_records k
        WHERE k.community_id = $1
      `, [communityId]);
      const agg = aggRes.rows[0];
      // Suppress on the count of DISTINCT CONTRIBUTING members, not total active membership — a
      // 50-member community where only one person earned karma must still be suppressed, else the
      // totals are that one member's exact reputation.
      if ((agg?.participating_members ?? 0) >= 5) {
        exportData.community_reputation_summary = agg;
      }
    }

    logger.info('Community data exported', {
      communityId,
      userId,
      format,
      includedSections: Object.entries(include).filter(([_, v]) => v).map(([k]) => k),
    });

    // Return data in requested format
    if (format === 'csv') {
      // For CSV, we need to return multiple files or a combined format
      // We'll return a ZIP-like structure as JSON with CSV strings
      // Or just return the main data as CSV

      // For simplicity, return members as the primary CSV export
      // More sophisticated: could use archiver to create a ZIP
      const csvData = include.members ? toCSV(exportData.members || []) : '';

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="community-${communityId}-export.csv"`);
      return res.send(csvData);
    }

    // JSON format
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="community-${communityId}-export.json"`);
    return res.json({
      success: true,
      data: exportData,
    });

  } catch (error) {
    logger.error('Failed to export community data', error instanceof Error ? error : new Error(String(error)));
    return sendError(res, 'INTERNAL_ERROR', 'Failed to export community data', 500);
  }
});

// GET /communities/:communityId/export/members
// Export just members in CSV format
router.get('/:communityId/export/members', async (req: Request, res: Response) => {
  const { communityId } = req.params;
  const userId = (req as any).user?.userId;
  const format = (req.query.format as string || 'csv').toLowerCase();

  try {
    // Verify user is admin
    const memberCheck = await pool.query(`
      SELECT role FROM communities.members
      WHERE community_id = $1 AND user_id = $2 AND status = 'active'
    `, [communityId, userId]);

    if (memberCheck.rows.length === 0 || memberCheck.rows[0].role !== 'admin') {
      return sendError(res, 'FORBIDDEN', 'Only community admins can export data', 403);
    }

    const result = await pool.query(`
      SELECT
        u.name as "Name",
        u.email as "Email",
        m.role as "Role",
        m.status as "Status",
        to_char(m.joined_at, 'YYYY-MM-DD') as "Joined Date"
      FROM communities.members m
      JOIN auth.users u ON m.user_id = u.id
      WHERE m.community_id = $1
      ORDER BY m.joined_at
    `, [communityId]);

    if (format === 'json') {
      return res.json({
        success: true,
        data: result.rows,
      });
    }

    const csv = toCSV(result.rows);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="members-${communityId}.csv"`);
    return res.send(csv);

  } catch (error) {
    logger.error('Failed to export members', error instanceof Error ? error : new Error(String(error)));
    return sendError(res, 'INTERNAL_ERROR', 'Failed to export members', 500);
  }
});

// GET /communities/:communityId/export/activity
// Export activity/karma report
router.get('/:communityId/export/activity', async (req: Request, res: Response) => {
  const { communityId } = req.params;
  const userId = (req as any).user?.userId;
  const format = (req.query.format as string || 'csv').toLowerCase();

  try {
    // Verify user is admin
    const memberCheck = await pool.query(`
      SELECT role FROM communities.members
      WHERE community_id = $1 AND user_id = $2 AND status = 'active'
    `, [communityId, userId]);

    if (memberCheck.rows.length === 0 || memberCheck.rows[0].role !== 'admin') {
      return sendError(res, 'FORBIDDEN', 'Only community admins can export data', 403);
    }

    // Sprint 112 (ADR-082): the stewardship activity report keeps per-member ACTIVITY counts
    // (Helps Given, Helps Received, Requests Created, Requests Completed) but NOT member reputation —
    // no Total Karma, no Trust Score, and no karma-ranked ordering (which would itself reveal relative
    // reputation). Sprint 134 (BUG-063): every count is over this community's non-directed asks, linked
    // through requests.request_communities. Helps = completed matches the member responded to (given)
    // or received on their own asks; Requests Completed = the member's own asks with status completed.
    const result = await pool.query(`
      SELECT
        u.name as "Member",
        (SELECT COUNT(*) FROM requests.matches mt
         JOIN requests.help_requests r ON mt.request_id = r.id
         WHERE /* not-directed */ NOT r.is_directed AND mt.responder_id = m.user_id AND mt.status = 'completed'
           AND EXISTS (SELECT 1 FROM requests.request_communities rc WHERE rc.request_id = r.id AND rc.community_id = $1)
        )::int as "Helps Given",
        (SELECT COUNT(*) FROM requests.matches mt
         JOIN requests.help_requests r ON mt.request_id = r.id
         WHERE /* not-directed */ NOT r.is_directed AND r.requester_id = m.user_id AND mt.status = 'completed'
           AND EXISTS (SELECT 1 FROM requests.request_communities rc WHERE rc.request_id = r.id AND rc.community_id = $1)
        )::int as "Helps Received",
        (SELECT COUNT(*) FROM requests.help_requests r
         WHERE /* not-directed */ NOT r.is_directed AND r.requester_id = m.user_id
           AND EXISTS (SELECT 1 FROM requests.request_communities rc WHERE rc.request_id = r.id AND rc.community_id = $1)
        )::int as "Requests Created",
        (SELECT COUNT(*) FROM requests.help_requests r
         WHERE /* not-directed */ NOT r.is_directed AND r.requester_id = m.user_id AND r.status = 'completed'
           AND EXISTS (SELECT 1 FROM requests.request_communities rc WHERE rc.request_id = r.id AND rc.community_id = $1)
        )::int as "Requests Completed"
      FROM communities.members m
      JOIN auth.users u ON m.user_id = u.id
      WHERE m.community_id = $1 AND m.status = 'active'
      ORDER BY u.name ASC
    `, [communityId]);

    if (format === 'json') {
      return res.json({
        success: true,
        data: result.rows,
      });
    }

    const csv = toCSV(result.rows);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="activity-${communityId}.csv"`);
    return res.send(csv);

  } catch (error) {
    logger.error('Failed to export activity', error instanceof Error ? error : new Error(String(error)));
    return sendError(res, 'INTERNAL_ERROR', 'Failed to export activity report', 500);
  }
});

export default router;
