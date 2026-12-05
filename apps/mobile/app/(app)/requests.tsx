import { doceraColors, doceraRadii, doceraSpacing } from "@docera/design-tokens";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { generateIdempotencyKey, mobileApiRequest } from "../../src/lib/api";
import { useMobileClinic } from "../../src/lib/useMobileClinic";

interface BookingRow {
  id: string;
  patient_display_name: string;
  patient_phone_masked: string | null;
  source: string;
  requested_at: string;
}

export default function MobileRequestsScreen() {
  const queryClient = useQueryClient();
  const { clinicId, hasPermission } = useMobileClinic();

  const requestsQuery = useQuery({
    queryKey: ["mob-requests", clinicId],
    enabled: Boolean(clinicId),
    queryFn: () =>
      mobileApiRequest<BookingRow[]>(`/clinics/${clinicId}/booking-requests?status=pending`),
  });

  const acceptMutation = useMutation({
    mutationFn: (id: string) =>
      mobileApiRequest(`/clinics/${clinicId}/booking-requests/${id}/accept`, {
        method: "POST",
        idempotencyKey: generateIdempotencyKey(),
        body: {},
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mob-requests", clinicId] });
      queryClient.invalidateQueries({ queryKey: ["mob-snapshot", clinicId] });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (id: string) =>
      mobileApiRequest(`/clinics/${clinicId}/booking-requests/${id}/reject`, {
        method: "POST",
        body: {},
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["mob-requests", clinicId] }),
  });

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>Pending Requests</Text>
      </View>

      <FlatList
        data={requestsQuery.data ?? []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: doceraSpacing[4] }}
        refreshControl={
          <RefreshControl refreshing={requestsQuery.isRefetching} onRefresh={() => requestsQuery.refetch()} />
        }
        ListEmptyComponent={
          <Text style={styles.emptyText}>No pending booking requests right now.</Text>
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.name}>{item.patient_display_name}</Text>
            <Text style={styles.meta}>
              {item.source.toUpperCase()} • {item.patient_phone_masked || "—"}
            </Text>
            {hasPermission("booking.review") && (
              <View style={styles.actions}>
                <Pressable style={styles.rejectBtn} onPress={() => rejectMutation.mutate(item.id)}>
                  <Text style={styles.rejectText}>Reject</Text>
                </Pressable>
                <Pressable style={styles.acceptBtn} onPress={() => acceptMutation.mutate(item.id)}>
                  <Text style={styles.acceptText}>Accept & Token</Text>
                </Pressable>
              </View>
            )}
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: doceraColors.bg.default },
  header: {
    padding: doceraSpacing[4],
    backgroundColor: doceraColors.surface.default,
    borderBottomWidth: 1,
    borderBottomColor: doceraColors.border.default,
  },
  title: { fontSize: 18, fontWeight: "700", color: doceraColors.text.primary },
  emptyText: { textAlign: "center", color: doceraColors.text.secondary, marginTop: 40, fontSize: 14 },
  card: {
    backgroundColor: doceraColors.surface.default,
    borderRadius: doceraRadii.md,
    borderWidth: 1,
    borderColor: doceraColors.border.default,
    padding: doceraSpacing[4],
    marginBottom: 12,
    gap: 6,
  },
  name: { fontSize: 16, fontWeight: "700", color: doceraColors.text.primary },
  meta: { fontSize: 12, color: doceraColors.text.secondary },
  actions: { flexDirection: "row", gap: 10, marginTop: 8 },
  rejectBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: doceraRadii.md,
    borderWidth: 1,
    borderColor: doceraColors.border.default,
    alignItems: "center",
    justifyContent: "center",
  },
  rejectText: { fontSize: 14, fontWeight: "600", color: doceraColors.status.danger.fg },
  acceptBtn: {
    flex: 2,
    minHeight: 44,
    borderRadius: doceraRadii.md,
    backgroundColor: doceraColors.brand.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  acceptText: { fontSize: 14, fontWeight: "700", color: "#FFFFFF" },
});
