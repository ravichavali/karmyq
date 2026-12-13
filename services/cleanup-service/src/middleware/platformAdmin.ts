/**
 * Who may run cleanup jobs by hand (Sprint 153, D7). The jobs act on the whole platform (expiry, hard
 * delete, decay, retention, trust-edge sweep), so the caller must be a platform admin (ADR-105), read live
 * from auth.platform_admins on every call (ADR-102). Being an admin of some community grants nothing here.
 */
type Query = (sql: string, params: unknown[]) => Promise<{ rows: unknown[] }>;

export async function isLivePlatformAdmin(query: Query, userId: unknown): Promise<boolean> {
  if (typeof userId !== 'string' || userId.length === 0) return false;
  const result = await query('SELECT 1 FROM auth.platform_admins WHERE user_id = $1 LIMIT 1', [userId]);
  return result.rows.length > 0;
}
