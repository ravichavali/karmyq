// Re-export all shared types, constants, and utilities
export * from './types';
export * from './constants/config';

// Middleware
export * from './middleware';

// Utilities
export * from './utils/logger';
export * from './utils/response';
export { isSimulatedAddress, neverWriteTo } from './utils/mailAddress';

// Events
export { createPublisher } from './events/publisher';
export { startConsumerQueue, forgetOldJobs } from './events/consumer';
export { EVENT_PAYLOADS, queuedPayload, unlistedFields } from './events/payloads';
export type { EventPayload, QueuedEvent } from './events/payloads';
export { KEEP_FAILED } from './events/publisher';
export type { EventHandler } from './events/consumer';
export {
  EVENT_CONSUMERS, EVENT_ROUTES, DEDICATED_EVENTS, UNCONSUMED_EVENTS, consumerQueueName, eventsFor,
} from './events/routes';
export type { EventConsumer } from './events/routes';

// Trust (Sprint 90 — visible decay model, ADR-070)
export { classifyDecayTier } from './src/trust/decayTier';
export type { DecayTier } from './src/trust/decayTier';

// Reputation disclosure boundary (Sprint 112 — ADR-082)
export * from './src/schemas/reputationDisclosure';

// Reciprocal request/offer relationship context (Sprint 116)
export * from './src/schemas/relationshipContext';

// Member data disclosure allowlists (Sprint 153 — ADR-111)
export * from './src/privacy/personFields';

// Fixture-only completed-exchange projection (Sprint 117 — curated demo reset)
export * from './src/projections/completedExchange';
export * from './src/projections/completedMatchStanding';

// The delivery gate: every message that reaches a person goes through it (Sprint 164)
export { deliver, HAND_OVER_MS } from './src/delivery/deliver';
export type { Delivery, Query } from './src/delivery/deliver';
export { cuttableDispatcher } from './src/delivery/cuttableDispatcher';
