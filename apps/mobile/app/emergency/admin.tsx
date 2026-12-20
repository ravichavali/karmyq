/**
 * Admin preparation for emergency radio mode (Sprint 158, plan Tasks 5 and 8): designate this phone,
 * start or renew the community key epoch, and approve members who consented. All online; none of it
 * sends anything over a radio. Gateway setup stays unavailable while its release gate is closed.
 */
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { getRandomBytes } from "expo-crypto";
import { emergencyHttp } from "@/services/api";
import { useAuthStore } from "@/store/auth";
import { nativeDeviceKeyStore } from "@/modules/karmyq-device-keys";
import { RELEASE_GATES } from "@/features/emergency-radio/gates";
import { emergencyDeviceId } from "@/features/emergency-radio/deviceId";
import {
  approveMember,
  loadOwnEnrollment,
  registerAdminDevice,
  rotateCommunity,
  unb64,
  unwrapChannelKey,
  type PendingRequest,
} from "@/features/emergency-radio/provisioning/flows";
import type { PolicyView } from "@/features/emergency-radio/ui/model";

const now = () => Math.floor(Date.now() / 1000);

type AdminPolicy = PolicyView & {
  credential_ttl_days: number;
  admin_keys: string[];
  counts: { admin_devices: number; pending_requests: number; gateways: number };
};

export default function EmergencyAdminScreen() {
  const { communityId } = useLocalSearchParams<{ communityId: string }>();
  const { user } = useAuthStore();
  const keys = nativeDeviceKeyStore();
  const [policy, setPolicy] = useState<AdminPolicy | null>(null);
  const [requests, setRequests] = useState<PendingRequest[]>([]);

  const load = useCallback(async () => {
    if (!communityId) return;
    setPolicy(await emergencyHttp.get(`/communities/${communityId}/emergency`));
    try {
      setRequests(
        (await emergencyHttp.get(
          `/communities/${communityId}/emergency/enrollment-requests`,
        )) ?? [],
      );
    } catch {
      setRequests([]);
    }
  }, [communityId]);

  useEffect(() => {
    void load().catch(() => setPolicy(null));
  }, [load]);

  const run = async (what: string, step: () => Promise<unknown>) => {
    try {
      await step();
      await load();
    } catch (e: any) {
      Alert.alert(
        what,
        e?.response?.data?.error?.message ?? e?.message ?? "Try again later.",
      );
    }
  };

  const designate = () =>
    run("Couldn't use this phone as an admin device", async () => {
      await registerAdminDevice(emergencyHttp, keys, {
        communityId: communityId!,
        userId: String(user!.id),
        deviceId: await emergencyDeviceId(),
        now: now(),
      });
    });

  const renew = () =>
    run("Couldn't renew the community keys", async () => {
      const p = policy!;
      await rotateCommunity(emergencyHttp, keys, {
        communityId: communityId!,
        nextEpoch: p.epoch + 1,
        adminKeys: p.admin_keys.map(unb64),
        requests,
        ttlDays: p.credential_ttl_days,
        now: now(),
        random: getRandomBytes,
      });
    });

  const approve = (r: PendingRequest) =>
    run("Couldn't approve this member", async () => {
      const own = await loadOwnEnrollment(emergencyHttp, keys, {
        communityId: communityId!,
        deviceId: await emergencyDeviceId(),
        now: now(),
      });
      const channelKey = await unwrapChannelKey(keys, own);
      try {
        await approveMember(emergencyHttp, keys, r, {
          communityId: communityId!,
          channelKey,
          ttlDays: policy!.credential_ttl_days,
          now: now(),
          random: getRandomBytes,
        });
      } finally {
        channelKey.fill(0);
      }
    });

  if (!policy)
    return (
      <Text style={styles.note}>
        {"Couldn't load this community's emergency settings."}
      </Text>
    );
  const current = requests.filter((r) => r.epoch === policy.epoch);
  const next = requests.filter((r) => r.epoch === policy.epoch + 1);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: "Emergency admin" }} />
      <Text style={styles.section}>This phone</Text>
      {policy.me.admin_device ? (
        <Text style={styles.note}>This phone holds your admin key.</Text>
      ) : (
        <TouchableOpacity
          style={styles.button}
          onPress={designate}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>
            Use this phone as my admin device
          </Text>
        </TouchableOpacity>
      )}

      <Text style={styles.section}>Community keys</Text>
      <Text style={styles.note}>
        Key epoch {policy.epoch}. {policy.counts.admin_devices} admin device
        {policy.counts.admin_devices === 1 ? "" : "s"}; two different admins are
        needed.
        {policy.rotation_required
          ? " Someone left or a device was revoked, so the keys need renewing."
          : ""}
      </Text>
      {policy.me.admin_device && (
        <TouchableOpacity
          style={styles.button}
          onPress={renew}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>
            {policy.epoch === 0 ? "Create the first keys" : "Renew the keys"} (
            {next.length} member{next.length === 1 ? "" : "s"} included)
          </Text>
        </TouchableOpacity>
      )}

      <Text style={styles.section}>Waiting for approval</Text>
      {current.length === 0 && (
        <Text style={styles.note}>No one is waiting for the current keys.</Text>
      )}
      {current.map((r) => (
        <View key={r.id} style={styles.row}>
          <Text style={styles.rowLabel}>{"A member's phone"}</Text>
          <TouchableOpacity
            onPress={() => approve(r)}
            accessibilityRole="button"
          >
            <Text style={styles.linkText}>Approve</Text>
          </TouchableOpacity>
        </View>
      ))}

      <Text style={styles.section}>Gateway</Text>
      <Text style={styles.note}>
        {RELEASE_GATES.adminSetup
          ? "Scan a gateway's setup code to add it."
          : "Gateway setup is not available yet."}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  content: { padding: 16, paddingBottom: 48 },
  section: {
    fontSize: 17,
    fontWeight: "600",
    color: "#111827",
    marginTop: 24,
    marginBottom: 8,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "#fff",
    padding: 14,
    borderRadius: 8,
    marginBottom: 6,
  },
  rowLabel: { fontSize: 15, color: "#111827" },
  note: { fontSize: 14, color: "#4B5563", padding: 4 },
  button: {
    backgroundColor: "#2563EB",
    padding: 14,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 8,
  },
  buttonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
    textAlign: "center",
  },
  linkText: { color: "#2563EB", fontSize: 15 },
});
