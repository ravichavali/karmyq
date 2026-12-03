export const INVITATION_INPUT_MESSAGE = 'Invitation code must be a non-empty string';

/** Trim copied boundaries only; case and interior text identify the issued bearer code. */
export function normalizeInvitationCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  return value.trim() || null;
}
