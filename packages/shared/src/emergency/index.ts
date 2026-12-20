/**
 * Portable emergency radio core (Sprint 158). No platform crypto, randomness or Node module is used
 * here; callers inject them (see types.ts). Exported as `@karmyq/shared/emergency`.
 */
export * from './constants';
export * from './types';
export { bytesToUuid, uuidToBytes, toHex, fromHex, equalBytes } from './bytes';
export {
  decodeFrame,
  encodeLeaseIntroduction,
  encodeMemberIntroduction,
  encodeReceipt,
  encodeStatus,
  keyId,
  type DecodeResult,
  type DecodedFrame,
  type Frame,
  type LeaseIntroduction,
  type MemberIntroduction,
  type ReceiptFrame,
  type StatusFrame,
} from './frames';
export { EmergencyPeerDirectory, type PeerDirectoryOptions, type ReceiveResult, type VerifiedStatus } from './peers';
export { introductionsDue, INTRODUCTION_MAX_PER_HOUR, INTRODUCTION_MIN_INTERVAL_SECONDS, type IntroductionState } from './introductions';
export { COMMUNITY_CHANNEL_INDEX, communityChannelName, verifyRadioConfig, type RadioConfigReadback } from './radioConfig';
export {
  adminKeyBundleMessage,
  adminKeyPossessionMessage,
  envelopeInfo,
  gatewayApprovalMessage,
  gatewayEnrollmentMessage,
  gatewayPossessionMessage,
  memberConsentMessage,
  releaseKeyTransitionMessage,
} from './proofs';
export {
  LINK_PURPOSE,
  LINK_VERSION,
  LinkError,
  LinkMessageReader,
  MAX_LINK_MESSAGE,
  answerClientHandshake,
  clientProofMessage,
  frameLinkMessage,
  linkFingerprint,
  startClientHandshake,
  type LinkCrypto,
  type LinkMessage,
  type LinkPurpose,
  type LinkSession,
} from './link';
