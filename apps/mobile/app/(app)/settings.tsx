import { doceraColors, doceraRadii, doceraSpacing } from "@docera/design-tokens";
import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { mobileApiRequest } from "../../src/lib/api";
import { useMobileClinic } from "../../src/lib/useMobileClinic";

export default function MobileSettingsScreen() {
  const router = useRouter();
  const { user, activeMembership, selectClinic, signOut } = useMobileClinic();
  const [pushStatus, setPushStatus] = useState<string | null>(null);

  async function enablePushAlerts() {
    try {
      const { status } = await Notifications.requestPermissionsAsync();
      if (status !== "granted") {
        setPushStatus("Push notification permission denied.");
        return;
      }
      const tokenData = await Notifications.getExpoPushTokenAsync();
      await mobileApiRequest("/me/devices", {
        method: "POST",
        body: {
          platform: Platform.OS === "ios" ? "ios" : "android",
          push_token: tokenData.data,
          device_label: `${Platform.OS} device`,
        },
      });
      setPushStatus("Push alerts registered for this device.");
    } catch {
      setPushStatus("Push token registration unavailable in this build environment.");
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>Settings</Text>
      </View>

      <View style={styles.body}>
        <View style={styles.card}>
          <Text style={styles.label}>SIGNED IN AS</Text>
          <Text style={styles.value}>{user?.full_name}</Text>
          <Text style={styles.sub}>{user?.email}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>CLINICS</Text>
          {(user?.memberships ?? []).map((m) => (
            <Pressable
              key={m.clinic_id}
              onPress={() => selectClinic(m.clinic_id)}
              style={[
                styles.clinicOption,
                m.clinic_id === activeMembership?.clinic_id && styles.clinicActive,
              ]}
            >
              <Text style={styles.value}>{m.clinic_name}</Text>
              <Text style={styles.sub}>{m.role}</Text>
            </Pressable>
          ))}
        </View>

        <Pressable style={styles.secondaryBtn} onPress={enablePushAlerts}>
          <Text style={styles.secondaryText}>Register device for push alerts</Text>
        </Pressable>
        {pushStatus && <Text style={styles.sub}>{pushStatus}</Text>}

        <Pressable
          style={styles.logoutBtn}
          onPress={async () => {
            await signOut();
            router.replace("/(auth)/login");
          }}
        >
          <Text style={styles.logoutText}>Sign out</Text>
        </Pressable>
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
  card: {
    backgroundColor: doceraColors.surface.default,
    borderRadius: doceraRadii.md,
    borderWidth: 1,
    borderColor: doceraColors.border.default,
    padding: doceraSpacing[4],
    gap: 6,
  },
  label: { fontSize: 11, fontWeight: "700", color: doceraColors.text.secondary },
  value: { fontSize: 15, fontWeight: "700", color: doceraColors.text.primary },
  sub: { fontSize: 12, color: doceraColors.text.secondary },
  clinicOption: {
    padding: 10,
    borderRadius: doceraRadii.sm,
    borderWidth: 1,
    borderColor: doceraColors.border.default,
  },
  clinicActive: {
    borderColor: doceraColors.brand.primary,
    backgroundColor: doceraColors.brand.tint,
  },
  secondaryBtn: {
    minHeight: 46,
    borderRadius: doceraRadii.md,
    borderWidth: 1,
    borderColor: doceraColors.border.default,
    backgroundColor: doceraColors.surface.default,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryText: { fontSize: 14, fontWeight: "600", color: doceraColors.text.primary },
  logoutBtn: {
    minHeight: 46,
    borderRadius: doceraRadii.md,
    backgroundColor: doceraColors.status.danger.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  logoutText: { fontSize: 14, fontWeight: "700", color: doceraColors.status.danger.fg },
});
