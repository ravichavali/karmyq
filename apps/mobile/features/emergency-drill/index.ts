/**
 * Emergency drill (Sprint 157, ADR-113): development-only, simulated transport, generated identities.
 * Loaded only by `apps/mobile/index.js` in a development build with EXPO_PUBLIC_KARMYQ_DRILL=1; never by `app/`.
 */
export * from "./model";
export { DrillOutbox } from "./outbox";
export { DrillInbox } from "./inbox";
export { MemoryKeyValue, MAX_RECORDS, type DrillKeyValue } from "./storage";
export {
  createHttpRelay,
  createHttpSink,
  type DrillRelay,
  type DrillSink,
} from "./transport";
export { runRecipientCycle, runSenderCycle, type CycleReport } from "./cycle";
