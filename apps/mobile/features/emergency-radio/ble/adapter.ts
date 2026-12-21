/**
 * The narrow Bluetooth surface the emergency radio transport uses (Sprint 158, plan Task 6). The real
 * adapter wraps react-native-ble-manager; tests drive a fake. Nothing here may run, or even be
 * constructed, before `canTransmit` allows it: on iOS, starting the manager creates the system
 * Bluetooth manager, which can show a permission prompt.
 */
export interface DiscoveredRadio {
  id: string;
  name: string | null;
  rssi: number | null;
}

export interface BleAdapter {
  /** Ask for the Bluetooth permissions this platform needs. False when the person declines. */
  requestPermissions(): Promise<boolean>;
  /** Create the platform Bluetooth manager. */
  start(): Promise<void>;
  scan(serviceUuids: string[], seconds: number): Promise<DiscoveredRadio[]>;
  connect(id: string): Promise<void>;
  disconnect(id: string): Promise<void>;
  /** Discover services and characteristics; true when the given service is present. */
  hasService(id: string, serviceUuid: string): Promise<boolean>;
  write(
    id: string,
    serviceUuid: string,
    characteristicUuid: string,
    data: Uint8Array,
  ): Promise<void>;
  read(
    id: string,
    serviceUuid: string,
    characteristicUuid: string,
  ): Promise<Uint8Array>;
  /** Subscribe to notifications; returns an unsubscribe function. */
  notify(
    id: string,
    serviceUuid: string,
    characteristicUuid: string,
    onValue: () => void,
  ): Promise<() => void>;
  onDisconnect(id: string, handler: () => void): () => void;
}
