/**
 * Admin preparation for emergency radio mode (Sprint 158, plan Tasks 5 and 8): designate this phone,
 * start or renew the community key epoch (with every approved gateway), approve members who consented, and
 * set up a local gateway from its pasted setup code. None of it sends anything over a radio. Gateway setup
 * stays unavailable while the phone's admin setup gate is closed (Codex round 3: this is its entry point).
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Picker } from "@react-native-picker/picker";
import { Stack, useLocalSearchParams } from "expo-router";
import { getRandomBytes } from "expo-crypto";
import { emergencyHttp } from "@/services/api";
import { useAuthStore } from "@/store/auth";
import { nativeDeviceKeyStore } from "@/modules/karmyq-device-keys";
import { RELEASE_GATES } from "@/features/emergency-radio/gates";
import { emergencyDeviceId } from "@/features/emergency-radio/deviceId";
import {
  approveMember,
  fetchGateways,
  loadOwnEnrollment,
  registerAdminDevice,
  rotateCommunity,
  unb64,
  unwrapChannelKey,
  type PendingRequest,
} from "@/features/emergency-radio/provisioning/flows";
import {
  errorText,
  parsePlaces,
  type PolicyView,
} from "@/features/emergency-radio/ui/model";
import { LORA_REGIONS } from "@/shared/src/emergency";
import { pinnedReleaseKey } from "@/features/emergency-radio/releasePin";
import { setUpGateway } from "@/features/emergency-radio/gateway/adminSetup";
import { rnTcpSocketFactory } from "@/features/emergency-radio/gateway/socket";
import { nobleLinkCrypto } from "@/features/emergency-radio/gateway/linkCrypto";

/** The gateway's setup port (packages/emergency-gateway); members use the pairing port the gateway shows. */
const GATEWAY_SETUP_PORT = "7358";

const now = () => Math.floor(Date.now() / 1000);

type AdminPolicy = PolicyView & {
  credential_ttl_days: number;
  admin_keys: string[];
  release_key: Parameters<typeof pinnedReleaseKey>[0];
  counts: { admin_devices: number; pending_requests: number; gateways: number };
};

export default function EmergencyAdminScreen() {
  const { communityId } = useLocalSearchParams<{ communityId: string }>();
  const { user } = useAuthStore();
  const keys = nativeDeviceKeyStore();
  const [policy, setPolicy] = useState<AdminPolicy | null>(null);
  const [requests, setRequests] = useState<PendingRequest[]>([]);
  const [isAdmin, setIsAdmin] = useState(true);
  const [ownDevice, setOwnDevice] = useState<string | null>(null);
  const [places, setPlaces] = useState("");
  const [setupText, setSetupText] = useState("");
  const [gatewayAddress, setGatewayAddress] = useState("");
  const [gatewayPort, setGatewayPort] = useState(GATEWAY_SETUP_PORT);

  // What this screen shows belongs to one community and one signed-in member. `latest` holds them and the
  // load made for them, set after each render; a load made for an earlier pair, or one that a newer load
  // replaced, shows nothing, and an action that finishes after the pair changed reloads nothing (Codex
  // sixth and seventh narrow checks).
  const member = user ? String(user.id) : null;
  const screenKey = `${communityId ?? ""}|${member ?? ""}`;
  const loadNumber = useRef(0);
  const latest = useRef<{ key: string; load: () => Promise<void> }>({
    key: "",
    load: async () => undefined,
  });
  const load = useCallback(async () => {
    if (!communityId) return;
    // Made for an earlier community or member: it takes no number, so it cannot replace the current load.
    if (latest.current.key !== screenKey) return;
    const mine = ++loadNumber.current;
    const current = () =>
      mine === loadNumber.current && latest.current.key === screenKey;
    try {
      const p: AdminPolicy = await emergencyHttp.get(
        `/communities/${communityId}/emergency`,
      );
      const device = await emergencyDeviceId();
      if (!current()) return;
      setPolicy(p);
      setPlaces(p.location_codes.join(", "));
      setOwnDevice(device);
    } catch (e) {
      if (current()) setPolicy(null);
      throw e;
    }
    try {
      const pending =
        (await emergencyHttp.get(
          `/communities/${communityId}/emergency/enrollment-requests`,
        )) ?? [];
      if (!current()) return;
      setRequests(pending);
      setIsAdmin(true);
    } catch (e: any) {
      if (!current()) return;
      setRequests([]);
      if (e?.response?.status === 403) setIsAdmin(false);
    }
  }, [communityId, screenKey]);

  useLayoutEffect(() => {
    latest.current = { key: screenKey, load };
  }, [screenKey, load]);

  useEffect(() => {
    void load().catch(() => undefined);
  }, [load]);

  const run = async (what: string, step: () => Promise<unknown>) => {
    const startedFor = latest.current.key;
    try {
      await step();
      // Reload only the screen the action was for; if the community or member changed meanwhile, the
      // current screen has its own load.
      if (latest.current.key !== startedFor) return;
      await latest.current.load();
    } catch (e: any) {
      Alert.alert(what, errorText(e));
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

  const save = (what: string, body: Record<string, unknown>) =>
    run(what, () =>
      emergencyHttp.put(`/communities/${communityId}/emergency`, body),
    );

  const savePlaces = () => {
    const list = parsePlaces(places);
    if (!list) {
      Alert.alert(
        "Couldn't save the places",
        "Use up to 32 different names, separated by commas. Each name can have up to 24 letters, numbers, spaces, dashes or underscores.",
      );
      return;
    }
    void save("Couldn't save the places", { location_codes: list });
  };

  const renew = () =>
    run("Couldn't renew the community keys", async () => {
      const p = policy!;
      // Renewing makes a new key this phone must hold too, so the admin agrees to it first.
      const ownNext = requests.some(
        (r) => r.epoch === p.epoch + 1 && r.device_id === ownDevice,
      );
      if (!ownNext)
        throw new Error(
          "Agree to the next keys on the emergency radio screen first, then renew.",
        );
      await rotateCommunity(emergencyHttp, keys, {
        communityId: communityId!,
        nextEpoch: p.epoch + 1,
        adminKeys: p.admin_keys.map(unb64),
        requests,
        ttlDays: p.credential_ttl_days,
        now: now(),
        random: getRandomBytes,
        // Every approved gateway gets the next key too, or the server refuses the renewal (Codex round 3).
        gateways:
          p.epoch > 0 ? await fetchGateways(emergencyHttp, communityId!) : [],
      });
    });

  const setUp = () =>
    run("Couldn't set up the gateway", async () => {
      await setUpGateway(
        {
          gates: RELEASE_GATES,
          http: emergencyHttp,
          keys,
          socketFactory: rnTcpSocketFactory,
          linkCrypto: nobleLinkCrypto(getRandomBytes),
          random: getRandomBytes,
          releaseKey: await pinnedReleaseKey(policy!.release_key),
          now: now(),
        },
        {
          communityId: communityId!,
          deviceId: await emergencyDeviceId(),
          setupText,
          address: gatewayAddress.trim(),
          port: Number(gatewayPort),
          locationCount: policy!.location_codes.length,
        },
      );
      setSetupText("");
      Alert.alert(
        "Gateway set up",
        "Members can now pair with the code the gateway shows.",
      );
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
  if (!isAdmin)
    return (
      <Text style={styles.note}>
        {"Only this community's admins can prepare emergency radio mode."}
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

      <Text style={styles.section}>Radio settings</Text>
      <Text style={styles.note}>Radio region</Text>
      <Picker
        selectedValue={policy.region_code ?? ""}
        onValueChange={(v) =>
          void save("Couldn't save the region", {
            region_code: v === "" ? null : v,
          })
        }
        accessibilityLabel="Radio region"
      >
        <Picker.Item label="Not set" value="" />
        {LORA_REGIONS.map((r) => (
          <Picker.Item key={r} label={r} value={r} />
        ))}
      </Picker>
      <Text style={styles.note}>
        Places members can name, separated by commas
      </Text>
      <TextInput
        style={styles.input}
        value={places}
        onChangeText={setPlaces}
        onEndEditing={savePlaces}
        accessibilityLabel="Places members can name"
        autoCapitalize="words"
      />
      <View style={styles.row}>
        <Text style={styles.rowLabel}>Emergency radio on</Text>
        <Switch
          value={policy.enabled}
          onValueChange={(v) =>
            void save(
              v
                ? "Couldn't turn emergency radio on"
                : "Couldn't turn emergency radio off",
              { enabled: v },
            )
          }
          accessibilityLabel="Emergency radio on"
        />
      </View>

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
      {!RELEASE_GATES.adminSetup || !policy.me.admin_device ? (
        <Text style={styles.note}>
          {RELEASE_GATES.adminSetup
            ? "Use this phone as your admin device to set up a gateway."
            : "Gateway setup is not available yet."}
        </Text>
      ) : (
        <View>
          <Text style={styles.note}>
            {policy.counts.gateways} gateway
            {policy.counts.gateways === 1 ? "" : "s"} for these keys. Paste the
            setup code the gateway shows, and its address on this network. After
            renewing the keys, restart each gateway and set it up again.
          </Text>
          <TextInput
            style={styles.input}
            value={setupText}
            onChangeText={setSetupText}
            autoCapitalize="none"
            autoCorrect={false}
            multiline
            accessibilityLabel="Gateway setup code"
          />
          <TextInput
            style={styles.input}
            value={gatewayAddress}
            onChangeText={setGatewayAddress}
            placeholder="Gateway address, like 192.168.1.20"
            keyboardType="numbers-and-punctuation"
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Gateway address"
          />
          <TextInput
            style={styles.input}
            value={gatewayPort}
            onChangeText={setGatewayPort}
            keyboardType="number-pad"
            accessibilityLabel="Gateway setup port"
          />
          <TouchableOpacity
            style={styles.button}
            onPress={setUp}
            disabled={!setupText.trim() || !gatewayAddress.trim()}
            accessibilityRole="button"
          >
            <Text style={styles.buttonText}>Set up gateway</Text>
          </TouchableOpacity>
        </View>
      )}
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
  input: {
    backgroundColor: "#fff",
    borderColor: "#D1D5DB",
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    fontSize: 15,
  },
});
