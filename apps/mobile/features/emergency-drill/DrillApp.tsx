/**
 * The emergency drill screen (Sprint 157, ADR-113). Development builds only: see `apps/mobile/index.js`.
 *
 * Run it on two emulators, one as the test sender and one as the test recipient, with the local fixture running
 * (`node apps/mobile/features/emergency-drill/fixture/server.js`). Every pass retries what still lacks evidence,
 * so nothing needs re-entering after a restart or an outage.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { runRecipientCycle, runSenderCycle } from "./cycle";
import { DrillInbox } from "./inbox";
import {
  DRILL_BUILD_MARKER,
  senderStage,
  type InboxRecord,
  type OutboxRecord,
  type SenderStage,
} from "./model";
import { DrillOutbox } from "./outbox";
import { secureStoreKeyValue } from "./secure-store-kv";
import { createHttpRelay, createHttpSink } from "./transport";

/** Generated fixture identities. The drill never reads a real member. */
const TEST_SENDER = "drill-test-sender-a";
const TEST_RECIPIENT = "drill-test-recipient-b";

/** 10.0.2.2 is the host machine as an Android emulator sees it. */
const FIXTURE_HOST =
  process.env.EXPO_PUBLIC_KARMYQ_DRILL_FIXTURE_HOST ?? "10.0.2.2";
const relay = createHttpRelay(`http://${FIXTURE_HOST}:8787`);
const sink = createHttpSink(`http://${FIXTURE_HOST}:8788`);
const outbox = DrillOutbox.open(secureStoreKeyValue);
const inbox = DrillInbox.open(secureStoreKeyValue, { self: TEST_RECIPIENT });
const CYCLE_MS = 3000;

type Role = "sender" | "recipient";

const STAGE_LABEL: Record<SenderStage, string> = {
  queued: "Queued on this device",
  "accepted-by-simulator": "Accepted by the simulated relay",
  "peer-received": "Received by the test recipient",
  synced: "Received and synced",
};

export default function DrillApp() {
  const [role, setRole] = useState<Role>("sender");
  const [outboxRecords, setOutboxRecords] = useState<OutboxRecord[]>([]);
  const [inboxRecords, setInboxRecords] = useState<InboxRecord[]>([]);
  const [lastError, setLastError] = useState<string | null>(null);
  /** True while a pass runs, so a slow relay cannot stack passes on top of each other. */
  const running = useRef(false);
  /** The role on screen now; a pass started under another role drops its results. */
  const currentRole = useRef(role);
  useEffect(() => {
    currentRole.current = role;
  }, [role]);

  const refresh = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    try {
      const report =
        role === "sender"
          ? await runSenderCycle(outbox, relay, sink)
          : await runRecipientCycle(inbox, relay);
      if (currentRole.current !== role) return;
      setLastError(report.errors[0] ?? null);
      if (role === "sender") setOutboxRecords(await outbox.list());
      else setInboxRecords(await inbox.list());
    } finally {
      running.current = false;
    }
  }, [role]);

  useEffect(() => {
    const run = () =>
      refresh().catch((error: unknown) => setLastError(String(error)));
    run();
    const timer = setInterval(run, CYCLE_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  const queue = async () => {
    try {
      await outbox.queueCheckIn({
        sender: TEST_SENDER,
        recipient: TEST_RECIPIENT,
      });
    } catch (error) {
      setLastError(`Not queued: ${String(error)}`);
      return;
    }
    try {
      setOutboxRecords(await outbox.list());
      await refresh();
    } catch (error) {
      setLastError(`Queued, but the pass failed: ${String(error)}`);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <View style={styles.banner} accessibilityLabel={DRILL_BUILD_MARKER}>
        <Text style={styles.bannerTitle}>Simulated drill</Text>
        <Text style={styles.bannerText}>
          Local test relay only. This is not Bluetooth, LoRa or a real emergency
          channel, and it says nothing about range. Test identities only.
        </Text>
      </View>

      <View style={styles.row}>
        {(["sender", "recipient"] as const).map((r) => (
          <Pressable
            key={r}
            onPress={() => setRole(r)}
            style={[styles.tab, role === r && styles.tabActive]}
            accessibilityRole="button"
          >
            <Text style={role === r ? styles.tabTextActive : undefined}>
              {r === "sender" ? "Test sender A" : "Test recipient B"}
            </Text>
          </Pressable>
        ))}
      </View>

      {lastError ? (
        <Text style={styles.error}>Last pass: {lastError}</Text>
      ) : null}

      {role === "sender" ? (
        <>
          <Pressable
            onPress={queue}
            style={styles.primary}
            accessibilityRole="button"
          >
            <Text style={styles.primaryText}>Queue “I’m safe” check-in</Text>
          </Pressable>
          {outboxRecords.map((r) => (
            <View key={r.message.id} style={styles.card}>
              <Text style={styles.cardTitle}>
                {STAGE_LABEL[senderStage(r)]}
              </Text>
              <Text style={styles.meta}>{r.message.id}</Text>
              <Text style={styles.meta}>
                Relay accepted: {r.relayAcceptedAt ?? "not yet"}
              </Text>
              <Text style={styles.meta}>
                Peer receipt: {r.peerReceivedAt ?? "not yet"}
              </Text>
              <Text style={styles.meta}>
                Sync confirmed: {r.syncedAt ?? "not yet"}
              </Text>
            </View>
          ))}
        </>
      ) : (
        inboxRecords.map((r) => (
          <View key={r.message.id} style={styles.card}>
            <Text style={styles.cardTitle}>
              “I’m safe” from {r.message.sender}
            </Text>
            <Text style={styles.meta}>{r.message.id}</Text>
            <Text style={styles.meta}>Stored: {r.receivedAt}</Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 16, gap: 12 },
  banner: {
    backgroundColor: "#FEF3C7",
    borderColor: "#D97706",
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
  },
  bannerTitle: { fontWeight: "bold", fontSize: 18, color: "#92400E" },
  bannerText: { color: "#92400E", marginTop: 4 },
  row: { flexDirection: "row", gap: 8 },
  tab: {
    flex: 1,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    alignItems: "center",
  },
  tabActive: { backgroundColor: "#3B82F6", borderColor: "#3B82F6" },
  tabTextActive: { color: "#fff", fontWeight: "bold" },
  error: { color: "#B91C1C" },
  primary: {
    backgroundColor: "#16A34A",
    borderRadius: 8,
    padding: 14,
    alignItems: "center",
  },
  primaryText: { color: "#fff", fontWeight: "bold" },
  card: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    padding: 12,
  },
  cardTitle: { fontWeight: "bold" },
  meta: { color: "#475569", fontSize: 12 },
});
