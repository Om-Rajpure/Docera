import { doceraColors, doceraRadii, doceraSpacing } from "@docera/design-tokens";
import type { QueueEntryDTO, QueueSessionDTO } from "@docera/shared-types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { generateIdempotencyKey, MobileApiError, mobileApiRequest } from "../../src/lib/api";
import { useMobileClinic } from "../../src/lib/useMobileClinic";

export default function MobileWalkInScreen() {
  const queryClient = useQueryClient();
  const { clinicId } = useMobileClinic();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [assigned, setAssigned] = useState<QueueEntryDTO | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sessionQuery = useQuery({
    queryKey: ["mob-session", clinicId],
    enabled: Boolean(clinicId),
    queryFn: () => mobileApiRequest<QueueSessionDTO | null>(`/clinics/${clinicId}/queue-sessions`),
  });

  const addMutation = useMutation({
    mutationFn: () =>
      mobileApiRequest<QueueEntryDTO>(
        `/clinics/${clinicId}/queue-sessions/${sessionQuery.data!.id}/walk-ins`,
        {
          method: "POST",
          idempotencyKey: generateIdempotencyKey(),
          body: {
            display_name: name.trim(),
            phone_e164: phone.trim() || null,
            whatsapp_consent: Boolean(phone.trim() && consent),
          },
        },
      ),
    onSuccess: (entry) => {
      setError(null);
      setAssigned(entry);
      setName("");
      setPhone("");
      setConsent(false);
      queryClient.invalidateQueries({ queryKey: ["mob-snapshot", clinicId] });
    },
    onError: (err) => setError(err instanceof MobileApiError ? err.message : "Could not add walk-in."),
  });

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>Add Walk-in Patient</Text>
      </View>

      <View style={styles.body}>
        {assigned && (
          <View style={styles.successBox}>
            <Text style={styles.successText}>
              Token #{assigned.token_label} assigned to {assigned.patient_display_name}.
            </Text>
          </View>
        )}
        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.label}>Patient name *</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="e.g. Suresh Kulkarni"
            placeholderTextColor={doceraColors.text.secondary}
          />

          <Text style={[styles.label, { marginTop: 14 }]}>Mobile number (optional)</Text>
          <TextInput
            style={styles.input}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            placeholder="Leave blank if patient has no phone"
            placeholderTextColor={doceraColors.text.secondary}
          />

          {phone.trim().length > 0 && (
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>WhatsApp queue update consent</Text>
              <Switch
                value={consent}
                onValueChange={setConsent}
                trackColor={{ true: doceraColors.brand.primary }}
              />
            </View>
          )}

          <Pressable
            style={[
              styles.button,
              (!name.trim() || !sessionQuery.data || addMutation.isPending) && styles.buttonDisabled,
            ]}
            disabled={!name.trim() || !sessionQuery.data || addMutation.isPending}
            onPress={() => addMutation.mutate()}
          >
            <Text style={styles.buttonText}>
              {addMutation.isPending ? "Adding..." : "Add to Unified Queue"}
            </Text>
          </Pressable>
        </View>
      </View>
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
  body: { padding: doceraSpacing[4], gap: 12 },
  successBox: {
    padding: 12,
    borderRadius: doceraRadii.md,
    backgroundColor: doceraColors.status.success.bg,
  },
  successText: { color: doceraColors.status.success.fg, fontWeight: "700", fontSize: 14 },
  errorBox: {
    padding: 12,
    borderRadius: doceraRadii.md,
    backgroundColor: doceraColors.status.danger.bg,
  },
  errorText: { color: doceraColors.status.danger.fg, fontWeight: "600", fontSize: 13 },
  card: {
    backgroundColor: doceraColors.surface.default,
    borderRadius: doceraRadii.lg,
    borderWidth: 1,
    borderColor: doceraColors.border.default,
    padding: doceraSpacing[5],
  },
  label: { fontSize: 13, fontWeight: "600", color: doceraColors.text.primary, marginBottom: 6 },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: doceraColors.border.default,
    borderRadius: doceraRadii.md,
    paddingHorizontal: 12,
    fontSize: 15,
    color: doceraColors.text.primary,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
  },
  switchLabel: { fontSize: 13, color: doceraColors.text.primary, flex: 1, paddingRight: 8 },
  button: {
    marginTop: 20,
    minHeight: 48,
    borderRadius: doceraRadii.md,
    backgroundColor: doceraColors.brand.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonDisabled: { backgroundColor: doceraColors.border.default },
  buttonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
});
