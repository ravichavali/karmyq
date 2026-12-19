/**
 * Root of a development build that runs the emergency drill instead of the app (Sprint 157, ADR-113).
 * Only `apps/mobile/index.js` loads this file, and only when `__DEV__` and EXPO_PUBLIC_KARMYQ_DRILL=1.
 */
import { registerRootComponent } from "expo";
import DrillApp from "./DrillApp";

registerRootComponent(DrillApp);
