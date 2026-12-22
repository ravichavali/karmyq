/**
 * Emergency radio settings (Sprint 158, plan Task 8). Online preparation works today; sending,
 * scanning and pairing stay unavailable until the app's release gate opens and the phone holds a
 * current transmit lease. What this screen shows comes from features/emergency-radio/ui/model.ts.
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Stack, router } from "expo-router";
import { api, emergencyHttp } from "@/services/api";
import { signedInSnapshot, useAuthStore } from "@/store/auth";
import { nativeDeviceKeyStore } from "@/modules/karmyq-device-keys";
import { RELEASE_GATES } from "@/features/emergency-radio/gates";
import { emergencyDeviceId } from "@/features/emergency-radio/deviceId";
import { submitConsent } from "@/features/emergency-radio/provisioning/flows";
import {
  pinnedReleaseKey,
  storedReleaseKey,
} from "@/features/emergency-radio/releasePin";
import {
  PreparedSessionStore,
  loadPrepared,
  prepareForOutage,
  preparedMatchesLive,
  type Prepared,
} from "@/features/emergency-radio/prepared";
import { secureStoreEmergencyKeyValue } from "@/features/emergency-radio/secure-store-kv";
import {
  CommunitySelection,
  adoptSession,
  listsFor,
  readCurrentCommunity,
  resumeSession,
  viewerChanged,
} from "@/features/emergency-radio/sessionLifecycle";
import { discoverRadios } from "@/features/emergency-radio/ble/transport";
import { createRnBleAdapter } from "@/features/emergency-radio/ble/rnBleAdapter";
import {
  openDirectSession,
  openGatewaySession,
  type SessionInput,
} from "@/features/emergency-radio/session";
import {
  parsePairingCode,
  type GatewayPairing,
} from "@/features/emergency-radio/gateway/pairing";
import { StaleRadioAttempt } from "@/features/emergency-radio/gateway/client";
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
  receivedLabel,
  type PolicyView,
  type Tone,
} from "@/features/emergency-radio/ui/model";
import type {
  InboxRecord,
  OutboxRecord,
} from "@/features/emergency-radio/storage";
import { useNow } from "@/features/emergency-radio/ui/useNow";

interface CommunityItem {
  id: string;
  name: string;
}

type RadioSession =
  | Awaited<ReturnType<typeof openDirectSession>>
  | Awaited<ReturnType<typeof openGatewaySession>>;

const nowSeconds = () => Math.floor(Date.now() / 1000);
const preparedStore = new PreparedSessionStore(secureStoreEmergencyKeyValue);

const TONE_COLOR: Record<Tone, string> = {
  ok: "#047857",
  waiting: "#B45309",
  off: "#6B7280",
};

export default function EmergencyRadioScreen() {
  const { user, identityRevision } = useAuthStore();
  const [communities, setCommunities] = useState<CommunityItem[]>([]);
  const [communityId, setCommunityId] = useState<string | null>(null);
  const [policy, setPolicy] = useState<PolicyView | null>(null);
  // True when the server could not be reached and the policy shown is the copy saved while preparing.
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The checked enrollment and lease kept for an outage; read back and checked again on every pick.
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [radios, setRadios] = useState<DiscoveredRadio[]>([]);
  const [session, setSession] = useState<RadioSession | null>(null);
  const [sent, setSent] = useState<OutboxRecord[]>([]);
  const [received, setReceived] = useState<InboxRecord[]>([]);
  const [pairingText, setPairingText] = useState("");
  const [location, setLocation] = useState(0);
  const keys = nativeDeviceKeyStore();
  const now = useNow();

  // Every pick gets a number; anything that finishes for an older pick is dropped (Codex round 3).
  const selection = useRef(new CommunitySelection()).current;
  const pickToken = useRef(0);
  const sessionRef = useRef<RadioSession | null>(null);
  const pairingRef = useRef<GatewayPairing | null>(null);
  // The member the community on screen was loaded for; a different member drops it (Codex fifth narrow check).
  const loadedForRef = useRef<string | null>(null);
  // True from a pick until its load has found out which member it is for.
  const loadingRef = useRef(false);

  /**
   * The member using this screen: the one signed in on this phone, read from storage after any sign-in
   * change under way has finished (after an offline cold start no one is signed in on screen, but this
   * member still is on the phone). It is made again each time who is signed in changes, including when an
   * offline cold start's token is refused while no one is signed in on screen (`identityRevision`; Codex
   * sixth narrow check), so the member-change check below runs then too.
   */
  const viewer = useCallback(
    async () => (await signedInSnapshot()).member,
    // identityRevision is read by nothing inside: it is here so a new viewer is made when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [identityRevision],
  );

  // The saved list shows at once, read from the phone; the server's list replaces it when it answers, so
  // a request that is slow to fail never holds the screen (Codex narrow checks).
  useEffect(() => {
    let cancelled = false;
    let fromServer = false;
    const listCommunities = async () => {
      const who = await viewer();
      const saved = who ? await preparedStore.list(who) : [];
      if (cancelled || fromServer) return;
      setCommunities(saved.map((e) => ({ id: e.communityId, name: e.name })));
    };
    const askServer = async () => {
      try {
        const r = await api.getCommunities();
        if (cancelled) return;
        fromServer = true;
        setCommunities(
          (r.data?.data ?? []).map((c: any) => ({ id: c.id, name: c.name })),
        );
      } catch {
        // No server: the saved list stays.
      }
    };
    void listCommunities();
    void askServer();
    return () => {
      cancelled = true;
    };
  }, [viewer]);

  /** Close the radio session and clear what was shown from it. */
  const dropSession = useCallback(() => {
    void Promise.resolve(sessionRef.current?.transport.close()).catch(
      () => undefined,
    );
    sessionRef.current = null;
    pairingRef.current = null;
    setSession(null);
    setRadios([]);
    setSent([]);
    setReceived([]);
  }, []);

  /**
   * The saved preparation no longer holds: stop everything built on it now, before any await, so a
   * session still opening is refused when it finishes (Codex second narrow check).
   */
  const invalidatePreparation = useCallback(() => {
    selection.invalidatePreparation();
    dropSession();
    setPrepared(null);
  }, [dropSession, selection]);

  /** The saved preparation first (works with no internet), then the live policy if the server answers. */
  const load = useCallback(
    async (id: string, token: number) => {
      let saved: Prepared | null = null;
      // One snapshot for the whole load: its member is whose saved preparation is read, and anything the
      // server's answer would forget is forgotten only if the stored identity was not written while the
      // request ran, since the request carries the stored token (Codex seventh narrow check sweep).
      const at = await signedInSnapshot();
      const who = at.member;
      if (!selection.isCurrent(token)) return;
      loadedForRef.current = who;
      loadingRef.current = false;
      try {
        saved = who
          ? await loadPrepared(
              {
                keys,
                store: preparedStore,
                gates: RELEASE_GATES,
                releaseKey: await storedReleaseKey(),
                now: nowSeconds(),
              },
              {
                communityId: id,
                deviceId: await emergencyDeviceId(),
                userId: who,
              },
            )
          : null;
      } catch {
        saved = null;
      }
      if (!selection.isCurrent(token)) return;
      setPrepared(saved);
      // Show the saved settings at once: on a local network with no internet the server request can
      // take long to fail, and radio work must not wait for it. The live answer replaces them.
      if (saved) {
        setPolicy(saved.policy);
        setOffline(true);
      }
      const reply = await readCurrentCommunity<PolicyView>(
        () => emergencyHttp.get(`/communities/${id}/emergency`),
        signedInSnapshot,
        at,
        () => selection.isCurrent(token),
      );
      if (!reply || !selection.isCurrent(token)) return;
      if (!reply.ok) {
        const status = (
          reply.error as { response?: { status?: number } } | null
        )?.response?.status;
        // The server answered that this member may not use the community: nothing saved is used again.
        if (saved && who && (status === 403 || status === 404)) {
          invalidatePreparation();
          saved = null;
          await preparedStore.forget(who, id).catch(() => undefined);
          if (!selection.isCurrent(token)) return;
        }
        setPolicy(saved?.policy ?? null);
        setOffline(Boolean(saved));
        setError(
          saved ? null : "Couldn't load this community's emergency settings.",
        );
        return;
      }
      const live = reply.value;
      // A preparation from another key epoch, or settings that changed since, is forgotten, not used
      // beside the live settings (Codex narrow check). The member can prepare again while online.
      if (saved && who && !preparedMatchesLive(saved, live)) {
        invalidatePreparation();
        await preparedStore.forget(who, id).catch(() => undefined);
        if (!selection.isCurrent(token)) return;
      }
      setPolicy(live);
      setOffline(false);
      setError(null);
    },
    [keys, selection, invalidatePreparation],
  );

  /** Re-read the session's own community and epoch lists, if that session is still the one on screen. */
  const refresh = useCallback(
    async (token: number) => {
      const s = sessionRef.current;
      if (!s || !selection.isCurrent(token)) return;
      const lists = await listsFor(s);
      if (!selection.isCurrent(token) || sessionRef.current !== s) return;
      setSent(lists.sent as OutboxRecord[]);
      setReceived(lists.received as InboxRecord[]);
    },
    [selection],
  );

  // A lease, a radio connection and both lists belong to one community and one member; switching drops them.
  const clearPick = useCallback(() => {
    const token = selection.select();
    pickToken.current = token;
    selection.invalidatePreparation();
    loadedForRef.current = null;
    loadingRef.current = false;
    void Promise.resolve(sessionRef.current?.transport.close()).catch(
      () => undefined,
    );
    sessionRef.current = null;
    pairingRef.current = null;
    setSession(null);
    setPrepared(null);
    setRadios([]);
    setSent([]);
    setReceived([]);
    setLocation(0);
    setPolicy(null);
    setOffline(false);
    setError(null);
    setCommunityId(null);
    return token;
  }, [selection]);

  // A published identity is authoritative. Revision zero has not committed anything yet: a cold
  // offline start may still use its saved member, and a storage read failure alone closes nothing.
  useLayoutEffect(() => {
    if (
      identityRevision > 0 &&
      viewerChanged(loadedForRef.current, user?.id ?? null, loadingRef.current)
    )
      clearPick();
  }, [user, identityRevision, clearPick]);

  const pick = (id: string) => {
    if (id === communityId) return;
    const token = selection.select();
    pickToken.current = token;
    loadingRef.current = true;
    void Promise.resolve(sessionRef.current?.transport.close()).catch(
      () => undefined,
    );
    sessionRef.current = null;
    pairingRef.current = null;
    setSession(null);
    setPrepared(null);
    setRadios([]);
    setSent([]);
    setReceived([]);
    setLocation(0);
    setPolicy(null);
    setOffline(false);
    setCommunityId(id);
    void load(id, token);
  };

  const offer = policy && !offline ? consentOffer(policy) : null;

  const state = readiness({
    gates: RELEASE_GATES,
    policy,
    lease: prepared?.lease ?? null,
    transport: session
      ? {
          kind: session.transport.kind,
          connected: session.transport.isConnected,
        }
      : null,
    now,
    online: !offline,
  });

  // Online: get a transmit lease, check it and this phone's enrollment, and keep both for an outage.
  const getLease = async () => {
    if (!communityId || !policy || offline) return;
    const token = pickToken.current;
    try {
      // Who is signed in, taken once before anything else: the preparation is fetched and saved for this
      // member only, and not saved if the stored identity is written meanwhile (Codex seventh narrow check).
      const at = await signedInSnapshot();
      const who = at.member;
      if (!who) throw new Error("Sign in to prepare this phone");
      const releaseKey = await pinnedReleaseKey(
        (policy as any)?.release_key ?? null,
      );
      const ready = await prepareForOutage(
        {
          http: emergencyHttp,
          keys,
          store: preparedStore,
          gates: RELEASE_GATES,
          releaseKey,
          now: nowSeconds(),
          signedIn: { at, now: signedInSnapshot },
        },
        {
          communityId,
          name: communities.find((c) => c.id === communityId)?.name ?? "",
          userId: who,
          deviceId: await emergencyDeviceId(),
          policy,
        },
      );
      if (selection.isCurrent(token)) setPrepared(ready);
    } catch (e: any) {
      Alert.alert("Emergency radio is not available", e?.message ?? "");
    }
  };

  const findRadios = async () => {
    if (!prepared) return;
    const current = selection.snapshot();
    try {
      const found = await discoverRadios(
        { gates: RELEASE_GATES, lease: prepared.lease, now: nowSeconds },
        createRnBleAdapter,
      );
      if (current()) setRadios(found);
    } catch (e: any) {
      Alert.alert("Couldn't look for radios", e?.message ?? "");
    }
  };

  /** Everything a session needs, from the checked preparation only: no server call, so it works offline. */
  const sessionInput = (p: Prepared, token: number): SessionInput => ({
    keys,
    enrollment: p.enrollment,
    leaseFrame: p.lease.frame,
    releaseKey: p.releaseKey,
    region: p.region,
    locationCount: p.locationCount,
    channelIndex: COMMUNITY_CHANNEL_INDEX,
    channelName: communityChannelName(p.enrollment.epoch),
    onResult: () => {
      void refresh(token);
    },
  });

  const start = async (
    open: (
      input: SessionInput,
      stillCurrent: () => boolean,
    ) => Promise<RadioSession>,
    failure: string,
  ) => {
    if (!prepared) return;
    const token = pickToken.current;
    // Current means: the same community pick and the same saved preparation (Codex narrow checks).
    const stillCurrent = selection.snapshot();
    try {
      // The session is handed to the screen before its first resend, so a switch can close it; a
      // session it replaces (a gateway reconnect) is closed (Codex narrow check).
      const s = await adoptSession(
        () => open(sessionInput(prepared, token), stillCurrent),
        stillCurrent,
        (opened) => {
          const previous = sessionRef.current;
          if (previous && previous !== opened)
            void Promise.resolve(previous.transport.close()).catch(
              () => undefined,
            );
          sessionRef.current = opened;
          setSession(opened);
        },
      );
      if (!s) return;
      await refresh(token);
    } catch (e: any) {
      // A connection that went stale while opening (sign-out, switch, new epoch) was closed and published
      // nothing (no hello if it went stale before hello); its failure is not this screen's to show, over
      // Bluetooth or the gateway.
      if (e instanceof StaleRadioAttempt || !stillCurrent()) return;
      Alert.alert(failure, e?.message ?? "");
    }
  };

  const connect = (radio: DiscoveredRadio) =>
    start(
      (input) => openDirectSession(input, radio.id),
      "Couldn't connect to the radio",
    );

  const startGateway = (pairing: GatewayPairing) =>
    start(
      (input, current) => openGatewaySession(input, pairing, current),
      "Couldn't connect to the gateway",
    );

  const connectGateway = async () => {
    let pairing: GatewayPairing;
    try {
      pairing = parsePairingCode(pairingText);
    } catch (e: any) {
      Alert.alert("That gateway code doesn't work", e?.message ?? "");
      return;
    }
    pairingRef.current = pairing;
    await startGateway(pairing);
  };

  /** Bring the link back and resend this community's waiting messages. */
  const reconnect = async () => {
    const s = sessionRef.current;
    if (!s) return;
    const token = pickToken.current;
    try {
      if (s.transport.kind === "ble") {
        await resumeSession(s);
        await refresh(token);
      } else if (pairingRef.current) {
        await startGateway(pairingRef.current);
      }
    } catch (e: any) {
      Alert.alert("Couldn't reconnect", e?.message ?? "");
    }
  };

  const send = async (status: EmergencyStatus) => {
    const s = sessionRef.current;
    if (!s) return;
    const token = pickToken.current;
    try {
      await s.exchange.sendStatus(status, location);
    } catch (e: any) {
      Alert.alert("Not sent", e?.message ?? "");
    } finally {
      await refresh(token);
    }
  };

  const prepare = async () => {
    if (!communityId || !offer || !user) return;
    const token = pickToken.current;
    setBusy(true);
    try {
      await submitConsent(emergencyHttp, keys, {
        communityId,
        userId: String(user.id),
        deviceId: await emergencyDeviceId(),
        epoch: offer.epoch,
        now: nowSeconds(),
      });
      await load(communityId, token);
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
          {offline && (
            <Text style={styles.note}>
              {
                "No internet: showing what this phone saved when it was prepared."
              }
            </Text>
          )}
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
          {policy && !offline && (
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

          {state.canPrepare && (
            <TouchableOpacity
              style={styles.button}
              onPress={getLease}
              accessibilityRole="button"
            >
              <Text style={styles.buttonText}>
                Get permission to transmit and save it for an outage
              </Text>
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
              <Text style={styles.note}>
                Or paste the pairing code your gateway shows
              </Text>
              <TextInput
                style={styles.input}
                value={pairingText}
                onChangeText={setPairingText}
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel="Gateway pairing code"
              />
              <TouchableOpacity
                style={styles.button}
                onPress={connectGateway}
                disabled={pairingText.trim().length === 0}
                accessibilityRole="button"
              >
                <Text style={styles.buttonText}>
                  Connect through the gateway
                </Text>
              </TouchableOpacity>
            </>
          )}
          {state.canConnect && session && !session.transport.isConnected && (
            <TouchableOpacity
              style={styles.button}
              onPress={reconnect}
              accessibilityRole="button"
            >
              <Text style={styles.buttonText}>Reconnect</Text>
            </TouchableOpacity>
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
              {composerOptions(policy).statuses.map((st) => (
                <TouchableOpacity
                  key={st.value}
                  style={styles.button}
                  onPress={() => send(st.value)}
                  accessibilityRole="button"
                >
                  <Text style={styles.buttonText}>{st.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {received.length > 0 && policy && (
            <Text style={styles.section}>From other members</Text>
          )}
          {policy &&
            received.map((m) => (
              <Text key={m.messageId} style={styles.rowLabel}>
                {receivedLabel(m, policy)}
              </Text>
            ))}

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
  input: {
    backgroundColor: "#fff",
    borderColor: "#D1D5DB",
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
  },
  linkText: { color: "#2563EB", fontSize: 15 },
});
