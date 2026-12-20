/**
 * Emergency radio settings (Sprint 158, plan Task 8). Online preparation works today; sending,
 * scanning and pairing stay unavailable until the app's release gate opens and the phone holds a
 * current transmit lease. What this screen shows comes from features/emergency-radio/ui/model.ts.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Stack, router } from "expo-router";
import { api, emergencyHttp } from "@/services/api";
import { useAuthStore } from "@/store/auth";
import { nativeDeviceKeyStore } from "@/modules/karmyq-device-keys";
import { RELEASE_GATES } from "@/features/emergency-radio/gates";
import { emergencyDeviceId } from "@/features/emergency-radio/deviceId";
import {
  fetchTransmitLease,
  loadOwnEnrollment,
  submitConsent,
} from "@/features/emergency-radio/provisioning/flows";
import { pinnedReleaseKey } from "@/features/emergency-radio/releasePin";
import { leaseFrom } from "@/features/emergency-radio/lease";
import { discoverRadios } from "@/features/emergency-radio/ble/transport";
import { createRnBleAdapter } from "@/features/emergency-radio/ble/rnBleAdapter";
import { openDirectSession } from "@/features/emergency-radio/session";
import type { DiscoveredRadio } from "@/features/emergency-radio/ble/adapter";
import {
  COMMUNITY_CHANNEL_INDEX,
  communityChannelName,
  type EmergencyStatus,
} from "@/shared/src/emergency";
import {
  composerOptions,
  consentOffer,
  messageStage,
  readiness,
  type PolicyView,
  type Tone,
} from "@/features/emergency-radio/ui/model";
import type { OutboxRecord } from "@/features/emergency-radio/storage";
import { useNow } from "@/features/emergency-radio/ui/useNow";

interface CommunityItem {
  id: string;
  name: string;
}

const nowSeconds = () => Math.floor(Date.now() / 1000);

const TONE_COLOR: Record<Tone, string> = {
  ok: "#047857",
  waiting: "#B45309",
  off: "#6B7280",
};

export default function EmergencyRadioScreen() {
  const { user } = useAuthStore();
  const [communities, setCommunities] = useState<CommunityItem[]>([]);
  const [communityId, setCommunityId] = useState<string | null>(null);
  const [policy, setPolicy] = useState<PolicyView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<OutboxRecord[]>([]);
  const [lease, setLease] = useState<{
    expiresAt: number;
    frame: string;
  } | null>(null);
  const [radios, setRadios] = useState<DiscoveredRadio[]>([]);
  const [session, setSession] = useState<Awaited<
    ReturnType<typeof openDirectSession>
  > | null>(null);
  const [location, setLocation] = useState(0);
  const keys = nativeDeviceKeyStore();
  const now = useNow();

  useEffect(() => {
    api
      .getCommunities()
      .then((r) =>
        setCommunities(
          (r.data?.data ?? []).map((c: any) => ({ id: c.id, name: c.name })),
        ),
      )
      .catch(() => setCommunities([]));
  }, []);

  // The community on screen; an answer for a community the member has since left is dropped.
  const shown = useRef<string | null>(null);
  const load = useCallback(async (id: string) => {
    try {
      const p = await emergencyHttp.get(`/communities/${id}/emergency`);
      if (shown.current !== id) return;
      setPolicy(p);
      setError(null);
    } catch {
      if (shown.current !== id) return;
      setPolicy(null);
      setError("Couldn't load this community's emergency settings.");
    }
  }, []);

  useEffect(() => {
    if (communityId) void load(communityId);
  }, [communityId, load]);

  // A lease, a radio connection and sent messages belong to one community; switching drops them.
  const pick = (id: string) => {
    if (id === communityId) return;
    void session?.transport.close().catch(() => undefined);
    setSession(null);
    setLease(null);
    setRadios([]);
    setSent([]);
    setLocation(0);
    setPolicy(null);
    shown.current = id;
    setCommunityId(id);
  };

  const offer = policy ? consentOffer(policy) : null;

  const state = readiness({
    gates: RELEASE_GATES,
    policy,
    lease,
    transport: session
      ? { kind: "ble", connected: session.transport.isConnected }
      : null,
    now,
  });

  // Everything below runs only when readiness() allows it; each step checks the gate and lease again.
  const getLease = async () => {
    if (!communityId) return;
    try {
      const deviceId = await emergencyDeviceId();
      const l = await fetchTransmitLease(emergencyHttp, RELEASE_GATES, {
        communityId,
        deviceId,
      });
      // Checked here against this phone's enrollment and the pinned release key before anything
      // (looking for radios, connecting) can use it; only the expiry inside the signed frame is used.
      const enrollment = await loadOwnEnrollment(emergencyHttp, keys, {
        communityId,
        deviceId,
        now: nowSeconds(),
      });
      const releaseKey = await pinnedReleaseKey(
        (policy as any)?.release_key ?? null,
      );
      const verified = leaseFrom(String(l.lease), enrollment, releaseKey);
      setLease({ expiresAt: verified.expiresAt, frame: String(l.lease) });
    } catch (e: any) {
      Alert.alert("Emergency radio is not available", e?.message ?? "");
    }
  };

  const findRadios = async () => {
    try {
      setRadios(
        await discoverRadios(
          { gates: RELEASE_GATES, lease, now: nowSeconds },
          createRnBleAdapter,
        ),
      );
    } catch (e: any) {
      Alert.alert("Couldn't look for radios", e?.message ?? "");
    }
  };

  const connect = async (radio: DiscoveredRadio) => {
    if (!communityId || !policy || !lease) return;
    try {
      const deviceId = await emergencyDeviceId();
      const enrollment = await loadOwnEnrollment(emergencyHttp, keys, {
        communityId,
        deviceId,
        now: nowSeconds(),
      });
      const releaseKey = await pinnedReleaseKey(
        (policy as any).release_key ?? null,
      );
      const s = await openDirectSession(
        {
          keys,
          enrollment,
          leaseFrame: lease.frame,
          releaseKey,
          region: policy.region_code ?? "",
          locationCount: policy.location_codes.length,
          channelIndex: COMMUNITY_CHANNEL_INDEX,
          channelName: communityChannelName(policy.epoch),
          onResult: () => {
            void s.store.outbox().then(setSent);
          },
        },
        radio.id,
      );
      setSession(s);
    } catch (e: any) {
      Alert.alert("Couldn't connect to the radio", e?.message ?? "");
    }
  };

  const send = async (status: EmergencyStatus) => {
    if (!session) return;
    try {
      await session.exchange.sendStatus(status, location);
    } catch (e: any) {
      Alert.alert("Not sent", e?.message ?? "");
    } finally {
      setSent(await session.store.outbox());
    }
  };

  const prepare = async () => {
    if (!communityId || !offer || !user) return;
    setBusy(true);
    try {
      await submitConsent(emergencyHttp, keys, {
        communityId,
        userId: String(user.id),
        deviceId: await emergencyDeviceId(),
        epoch: offer.epoch,
        now: nowSeconds(),
      });
      await load(communityId);
    } catch (e: any) {
      Alert.alert(
        "Couldn't prepare this phone",
        e?.message ?? "Try again later.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: "Emergency radio" }} />
      <Text style={styles.intro}>
        Emergency radio lets members of a community share one of three short
        statuses over a local radio when the internet is down. It is not an
        emergency service. In an emergency, call your local emergency number.
      </Text>

      <Text style={styles.section}>Community</Text>
      {communities.map((c) => (
        <TouchableOpacity
          key={c.id}
          style={[styles.row, communityId === c.id && styles.selected]}
          onPress={() => pick(c.id)}
          accessibilityRole="button"
          accessibilityState={{ selected: communityId === c.id }}
        >
          <Text style={styles.rowLabel}>{c.name}</Text>
        </TouchableOpacity>
      ))}

      {communityId && (
        <>
          <Text style={styles.section}>{state.headline}</Text>
          {error && <Text style={styles.error}>{error}</Text>}
          {state.rows.map((r) => (
            <View
              key={r.label}
              style={styles.row}
              accessible
              accessibilityLabel={`${r.label}: ${r.value}`}
            >
              <Text style={styles.rowLabel}>{r.label}</Text>
              <Text style={[styles.rowValue, { color: TONE_COLOR[r.tone] }]}>
                {r.value}
              </Text>
            </View>
          ))}

          {policy && !keys.isSupported() && (
            <Text style={styles.note}>
              {
                "This phone can't keep emergency keys in secure hardware (it needs Android 12 or later, or an iPhone with a Secure Enclave)."
              }
            </Text>
          )}
          {offer && keys.isSupported() && (
            <TouchableOpacity
              style={styles.button}
              onPress={prepare}
              disabled={busy}
              accessibilityRole="button"
            >
              {busy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>{offer.label}</Text>
              )}
            </TouchableOpacity>
          )}
          {policy?.me.admin_device !== undefined && (
            <TouchableOpacity
              style={styles.link}
              onPress={() =>
                router.push({
                  pathname: "/emergency/admin",
                  params: { communityId },
                })
              }
              accessibilityRole="link"
            >
              <Text style={styles.linkText}>Admin preparation</Text>
            </TouchableOpacity>
          )}

          {state.canConnect && !lease && (
            <TouchableOpacity
              style={styles.button}
              onPress={getLease}
              accessibilityRole="button"
            >
              <Text style={styles.buttonText}>Get permission to transmit</Text>
            </TouchableOpacity>
          )}
          {state.canConnect && !session && (
            <>
              <TouchableOpacity
                style={styles.button}
                onPress={findRadios}
                accessibilityRole="button"
              >
                <Text style={styles.buttonText}>Look for radios</Text>
              </TouchableOpacity>
              {radios.map((r) => (
                <TouchableOpacity
                  key={r.id}
                  style={styles.row}
                  onPress={() => connect(r)}
                  accessibilityRole="button"
                >
                  <Text style={styles.rowLabel}>
                    {r.name ?? "Unnamed radio"}
                  </Text>
                </TouchableOpacity>
              ))}
            </>
          )}

          {state.canSend && policy && (
            <View>
              <Text style={styles.section}>Send a status</Text>
              {composerOptions(policy).locations.map((l) => (
                <TouchableOpacity
                  key={l.value}
                  style={[styles.row, location === l.value && styles.selected]}
                  onPress={() => setLocation(l.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: location === l.value }}
                >
                  <Text style={styles.rowLabel}>{l.label}</Text>
                </TouchableOpacity>
              ))}
              {composerOptions(policy).statuses.map((s) => (
                <TouchableOpacity
                  key={s.value}
                  style={styles.button}
                  onPress={() => send(s.value)}
                  accessibilityRole="button"
                >
                  <Text style={styles.buttonText}>{s.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {sent.length > 0 && <Text style={styles.section}>Your messages</Text>}
          {sent.map((m) => {
            const stage = messageStage(m);
            return (
              <Text key={m.messageId} style={{ color: TONE_COLOR[stage.tone] }}>
                {stage.label}
              </Text>
            );
          })}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  content: { padding: 16, paddingBottom: 48 },
  intro: { fontSize: 15, color: "#374151", lineHeight: 21 },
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
  selected: { borderWidth: 2, borderColor: "#3B82F6" },
  rowLabel: { fontSize: 15, color: "#111827", flexShrink: 1 },
  rowValue: { fontSize: 15, marginLeft: 12, flexShrink: 1, textAlign: "right" },
  note: { fontSize: 14, color: "#6B7280", marginTop: 12 },
  error: { fontSize: 14, color: "#B91C1C", marginBottom: 8 },
  button: {
    backgroundColor: "#2563EB",
    padding: 14,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 12,
  },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  link: { marginTop: 16, alignItems: "center" },
  linkText: { color: "#2563EB", fontSize: 15 },
});
