import { doceraColors, doceraRadii, doceraSpacing } from "@docera/design-tokens";
import type { QueueSessionDTO, QueueSnapshotDTO } from "@docera/shared-types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  generateIdempotencyKey,
  getMobileAccessToken,
  getMobileWsBaseUrl,
  MobileApiError,
  mobileApiRequest,
} from "../../src/lib/api";
import { useMobileClinic } from "../../src/lib/useMobileClinic";

export default function MobileQueueScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { clinicId, activeMembership, hasPermission } = useMobileClinic();
  const [wsConnected, setWsConnected] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const lastVersionRef = useRef(0);

  const sessionQuery = useQuery({
    queryKey: ["mob-session", clinicId],
    enabled: Boolean(clinicId),
    queryFn: () => mobileApiRequest<QueueSessionDTO | null>(`/clinics/${clinicId}/queue-sessions`),
  });

  const sessionId = sessionQuery.data?.id ?? null;

  const snapshotQuery = useQuery({
    queryKey: ["mob-snapshot", clinicId, sessionId],
    enabled: Boolean(clinicId && sessionId),
    queryFn: () =>
      mobileApiRequest<QueueSnapshotDTO>(`/clinics/${clinicId}/queue-sessions/${sessionId}/entries`),
  });

  const refreshQueue = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["mob-session", clinicId] });
    if (sessionId) {
      queryClient.invalidateQueries({ queryKey: ["mob-snapshot", clinicId, sessionId] });
    }
  }, [clinicId, queryClient, sessionId]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refreshQueue();
    });
    return () => sub.remove();
  }, [refreshQueue]);

  useEffect(() => {
    if (!sessionId) return;
    let ws: WebSocket | null = null;
    let cancelled = false;
    (async () => {
      const token = await getMobileAccessToken();
      if (!token || cancelled) return;
      ws = new WebSocket(`${getMobileWsBaseUrl()}/ws/queue-sessions/${sessionId}?token=${token}`);
      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => setWsConnected(false);
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (typeof msg.queue_version === "number" && msg.queue_version > lastVersionRef.current) {
            lastVersionRef.current = msg.queue_version;
          }
          refreshQueue();
        } catch {
          refreshQueue();
        }
      };
    })();
    return () => {
      cancelled = true;
      ws?.close();
    };
  }, [sessionId, refreshQueue]);

  const openSession = useMutation({
    mutationFn: () =>
      mobileApiRequest<QueueSessionDTO>(`/clinics/${clinicId}/queue-sessions`, { method: "POST" }),
    onSuccess: refreshQueue,
    onError: (err) => setActionError(err instanceof MobileApiError ? err.message : "Failed to open queue."),
  });

  const nextPatient = useMutation({
    mutationFn: () =>
      mobileApiRequest<QueueSnapshotDTO>(
        `/clinics/${clinicId}/queue-sessions/${sessionId}/next-patient`,
        { method: "POST", idempotencyKey: generateIdempotencyKey() },
      ),
    onSuccess: () => {
      setActionError(null);
      refreshQueue();
    },
    onError: (err) => setActionError(err instanceof MobileApiError ? err.message : "Action failed."),
  });

  const entryAction = useMutation({
    mutationFn: ({ entryId, action }: { entryId: string; action: string }) =>
      mobileApiRequest(`/clinics/${clinicId}/queue-entries/${entryId}/${action}`, {
        method: "POST",
        idempotencyKey: generateIdempotencyKey(),
      }),
    onSuccess: refreshQueue,
    onError: (err) => setActionError(err instanceof MobileApiError ? err.message : "Action failed."),
  });

  const session = snapshotQuery.data?.session ?? sessionQuery.data;
  const waiting = (snapshotQuery.data?.entries ?? []).filter((e) => e.status === "waiting");
  const current = session?.current_entry ?? null;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.clinicName} numberOfLines={1}>
            {activeMembership?.clinic_name ?? "Docera Clinic"}
          </Text>
          <Text style={styles.syncText}>
            {wsConnected ? "Live sync active" : "Pull to refresh • Reconnecting"}
          </Text>
        </View>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{session?.status?.toUpperCase() ?? "CLOSED"}</Text>
        </View>
      </View>

      {actionError && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{actionError}</Text>
        </View>
      )}

      {sessionQuery.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={doceraColors.brand.primary} />
        </View>
      ) : !session ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>Today&apos;s queue is not open</Text>
          <Text style={styles.emptyDesc}>Open a queue session to add walk-ins and call patients.</Text>
          {hasPermission("queue.session.manage") && (
            <Pressable style={styles.primaryBtn} onPress={() => openSession.mutate()}>
              <Text style={styles.primaryBtnText}>Open today&apos;s queue</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <FlatList
          data={waiting}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={snapshotQuery.isRefetching} onRefresh={refreshQueue} />}
          contentContainerStyle={{ padding: doceraSpacing[4], paddingBottom: 40 }}
          ListHeaderComponent={
            <View style={{ marginBottom: doceraSpacing[4], gap: doceraSpacing[3] }}>
              <View style={styles.currentCard}>
                <Text style={styles.sectionLabel}>NOW SERVING</Text>
                {current ? (
                  <>
                    <Text style={styles.bigToken}>#{current.token_label}</Text>
                    <Text style={styles.patientName}>{current.patient_display_name}</Text>
                    <Text style={styles.metaText}>
                      {current.status.replace("_", " ")} • {current.source.replace("_", " ")}
                    </Text>
                    {current.status === "called" && hasPermission("queue.entry.update") && (
                      <View style={styles.rowActions}>
                        <Pressable
                          style={styles.secondaryBtn}
                          onPress={() => entryAction.mutate({ entryId: current.id, action: "skip" })}
                        >
                          <Text style={styles.secondaryBtnText}>Skip</Text>
                        </Pressable>
                        <Pressable
                          style={styles.secondaryBtn}
                          onPress={() => entryAction.mutate({ entryId: current.id, action: "complete" })}
                        >
                          <Text style={styles.secondaryBtnText}>Complete</Text>
                        </Pressable>
                      </View>
                    )}
                  </>
                ) : (
                  <Text style={styles.metaText}>No patient currently called.</Text>
                )}

                {hasPermission("queue.entry.call") && (
                  <Pressable
                    onPress={() => nextPatient.mutate()}
                    disabled={nextPatient.isPending || session.status !== "open" || (waiting.length === 0 && !current)}
                    style={[
                      styles.primaryBtn,
                      (session.status !== "open" || (waiting.length === 0 && !current)) && styles.disabledBtn,
                    ]}
                  >
                    <Text style={styles.primaryBtnText}>
                      {nextPatient.isPending ? "Updating..." : current ? "Complete & Next Patient" : "Call Next Patient"}
                    </Text>
                  </Pressable>
                )}

                {hasPermission("queue.walkin.create") && (
                  <Pressable style={styles.secondaryBtn} onPress={() => router.push("/(app)/walk-in")}>
                    <Text style={styles.secondaryBtnText}>+ Add Walk-in Patient</Text>
                  </Pressable>
                )}
              </View>

              <Text style={styles.sectionLabel}>WAITING ({waiting.length})</Text>
            </View>
          }
          ListEmptyComponent={
            <Text style={styles.emptyDesc}>No waiting patients right now.</Text>
          }
          renderItem={({ item }) => (
            <View style={styles.queueRow}>
              <View style={styles.tokenPill}>
                <Text style={styles.tokenPillText}>#{item.token_label}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowName}>{item.patient_display_name}</Text>
                <Text style={styles.metaText}>
                  {item.source.replace("_", " ")} • {item.has_phone ? "Phone on file" : "No phone"}
                </Text>
              </View>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: doceraColors.bg.default },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: doceraSpacing[4],
    paddingVertical: doceraSpacing[3],
    backgroundColor: doceraColors.surface.default,
    borderBottomWidth: 1,
    borderBottomColor: doceraColors.border.default,
  },
  clinicName: { fontSize: 17, fontWeight: "700", color: doceraColors.text.primary },
  syncText: { fontSize: 12, color: doceraColors.text.secondary, marginTop: 2 },
  badge: {
    backgroundColor: doceraColors.surface.warm,
    borderRadius: doceraRadii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: { fontSize: 11, fontWeight: "700", color: doceraColors.text.primary },
  errorBanner: {
    margin: doceraSpacing[4],
    padding: doceraSpacing[3],
    borderRadius: doceraRadii.md,
    backgroundColor: doceraColors.status.danger.bg,
  },
  errorText: { color: doceraColors.status.danger.fg, fontSize: 13, fontWeight: "600" },
  emptyCard: {
    margin: doceraSpacing[4],
    padding: doceraSpacing[6],
    backgroundColor: doceraColors.surface.default,
    borderRadius: doceraRadii.lg,
    borderWidth: 1,
    borderColor: doceraColors.border.default,
    alignItems: "center",
    gap: 10,
  },
  emptyTitle: { fontSize: 18, fontWeight: "700", color: doceraColors.text.primary },
  emptyDesc: { fontSize: 13, color: doceraColors.text.secondary, textAlign: "center" },
  currentCard: {
    backgroundColor: doceraColors.surface.default,
    borderRadius: doceraRadii.lg,
    borderWidth: 1,
    borderColor: doceraColors.border.default,
    padding: doceraSpacing[5],
    gap: 10,
  },
  sectionLabel: { fontSize: 11, fontWeight: "700", color: doceraColors.text.secondary, letterSpacing: 0.6 },
  bigToken: { fontSize: 34, fontWeight: "700", color: doceraColors.brand.primary },
  patientName: { fontSize: 19, fontWeight: "700", color: doceraColors.text.primary },
  metaText: { fontSize: 12, color: doceraColors.text.secondary },
  rowActions: { flexDirection: "row", gap: 10, marginTop: 4 },
  primaryBtn: {
    minHeight: 48,
    borderRadius: doceraRadii.md,
    backgroundColor: doceraColors.brand.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  disabledBtn: { backgroundColor: doceraColors.border.default },
  primaryBtnText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  secondaryBtn: {
    minHeight: 44,
    borderRadius: doceraRadii.md,
    borderWidth: 1,
    borderColor: doceraColors.border.default,
    backgroundColor: doceraColors.surface.default,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  secondaryBtnText: { color: doceraColors.text.primary, fontSize: 14, fontWeight: "600" },
  queueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: doceraColors.surface.default,
    borderRadius: doceraRadii.md,
    borderWidth: 1,
    borderColor: doceraColors.border.default,
    padding: doceraSpacing[3],
    marginBottom: 8,
  },
  tokenPill: {
    minWidth: 48,
    height: 38,
    borderRadius: doceraRadii.sm,
    backgroundColor: doceraColors.surface.warm,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  tokenPillText: { fontSize: 15, fontWeight: "700", color: doceraColors.text.primary },
  rowName: { fontSize: 15, fontWeight: "700", color: doceraColors.text.primary },
});
