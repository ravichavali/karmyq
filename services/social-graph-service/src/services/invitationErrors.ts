import { InvitationAcceptanceError } from './invitationAcceptance';
import { INVITATION_INPUT_MESSAGE } from './invitationCode';

export const INVITATION_UNAVAILABLE_MESSAGE =
  'This invitation cannot be used. Ask the person who invited you for a new link.';

/** Keep internal reasons intact; only the public envelope groups unusable-code refusals. */
export function presentInvitationAcceptanceError(error: InvitationAcceptanceError): {
  status: number; code: string; message: string;
} {
  if (error.code === 'INVITATION_INPUT_INVALID') {
    return { status: 400, code: 'VALIDATION_ERROR', message: INVITATION_INPUT_MESSAGE };
  }
  switch (error.code) {
    case 'NOT_FOUND':
    case 'INVITATION_ALREADY_USED':
    case 'FORBIDDEN':
    case 'COMMUNITY_INACTIVE':
    case 'VALIDATION_ERROR': // The admission operation uses this for self-invitation only.
      return { status: 400, code: 'INVITATION_UNAVAILABLE', message: INVITATION_UNAVAILABLE_MESSAGE };
    default:
      return { status: error.status, code: error.code, message: error.message };
  }
}
