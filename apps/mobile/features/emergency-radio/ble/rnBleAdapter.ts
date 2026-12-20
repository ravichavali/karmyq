/**
 * The real Bluetooth adapter, over react-native-ble-manager (approved in Sprint 158 Task 2).
 *
 * The library is required lazily inside `createRnBleAdapter`, and transport.ts calls that factory only
 * after `canTransmit` passed. Importing the library constructs its native module, and `start()` creates
 * the iOS CBCentralManager, which can prompt; neither happens while emergency mode is gated off.
 */
import { PermissionsAndroid, Platform } from "react-native";
import type { BleAdapter, DiscoveredRadio } from "./adapter";

type BleManagerModule = typeof import("react-native-ble-manager").default;

const norm = (uuid: string) => uuid.toLowerCase();
/** Room for one ToRadio message holding a 233-byte payload. */
const WRITE_MAX_BYTES = 512;

async function androidPermissions(): Promise<boolean> {
  if (Platform.OS !== "android") return true;
  if (typeof Platform.Version === "number" && Platform.Version >= 31) {
    const result = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
    ]);
    return Object.values(result).every(
      (r) => r === PermissionsAndroid.RESULTS.GRANTED,
    );
  }
  // Android 11 and older need location permission to scan for Bluetooth devices.
  const r = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
  );
  return r === PermissionsAndroid.RESULTS.GRANTED;
}

export function createRnBleAdapter(): BleAdapter {
  const ble: BleManagerModule = require("react-native-ble-manager").default;
  return {
    requestPermissions: androidPermissions,
    start: () => ble.start({ showAlert: false }),
    async scan(serviceUuids, seconds) {
      const found = new Map<string, DiscoveredRadio>();
      const sub = ble.onDiscoverPeripheral((p) => {
        found.set(p.id, {
          id: p.id,
          name: p.name ?? null,
          rssi: p.rssi ?? null,
        });
      });
      try {
        await ble.scan({ serviceUUIDs: serviceUuids, seconds });
        await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
        await ble.stopScan();
      } finally {
        sub.remove();
      }
      return [...found.values()];
    },
    async connect(id) {
      await ble.connect(id);
      if (Platform.OS === "android") await ble.requestMTU(id, WRITE_MAX_BYTES);
    },
    disconnect: (id) => ble.disconnect(id),
    async hasService(id, serviceUuid) {
      const info = await ble.retrieveServices(id);
      return (info.services ?? []).some(
        (s) => norm(s.uuid) === norm(serviceUuid),
      );
    },
    write: (id, svc, chr, data) =>
      ble.write(id, svc, chr, Array.from(data), WRITE_MAX_BYTES),
    read: async (id, svc, chr) => Uint8Array.from(await ble.read(id, svc, chr)),
    async notify(id, svc, chr, onValue) {
      const sub = ble.onDidUpdateValueForCharacteristic((e) => {
        if (e.peripheral === id && norm(e.characteristic) === norm(chr))
          onValue();
      });
      await ble.startNotification(id, svc, chr);
      return () => {
        sub.remove();
        void ble.stopNotification(id, svc, chr).catch(() => undefined);
      };
    },
    onDisconnect(id, handler) {
      const sub = ble.onDisconnectPeripheral((e) => {
        if (e.peripheral === id) handler();
      });
      return () => sub.remove();
    },
  };
}
