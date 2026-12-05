import { doceraColors, doceraRadii, doceraSpacing } from "@docera/design-tokens";
import type { UserProfile } from "@docera/shared-types";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MobileApiError, mobileApiRequest, saveMobileTokens } from "../../src/lib/api";
import { useMobileClinic } from "../../src/lib/useMobileClinic";

export default function MobileLoginScreen() {
  const router = useRouter();
  const { refreshProfile } = useMobileClinic();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    setError(null);
    setLoading(true);
    try {
      const res = await mobileApiRequest<{
        access_token: string;
        refresh_token: string;
        user: UserProfile;
      }>("/auth/login", {
        method: "POST",
        skipAuth: true,
        body: { email: email.trim(), password },
      });
      await saveMobileTokens(res.access_token, res.refresh_token);
      await refreshProfile();
      router.replace("/(app)/queue");
    } catch (err) {
      setError(err instanceof MobileApiError ? err.message : "Could not sign in.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.container}
      >
        <View style={styles.brandBadge}>
          <Image
            source={require("../../assets/brand/docera-logo.png")}
            style={styles.logo}
            resizeMode="contain"
            accessibilityLabel="Docera — Smarter Clinic Management"
          />
        </View>

        <Text style={styles.title}>Doctor & Staff Sign In</Text>
        <Text style={styles.subtitle}>Manage today&apos;s clinic queue and walk-ins on the go.</Text>

        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.label}>Email address</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="doctor@clinic.in"
            placeholderTextColor={doceraColors.text.secondary}
          />

          <Text style={[styles.label, { marginTop: doceraSpacing[4] }]}>Password</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="••••••••"
            placeholderTextColor={doceraColors.text.secondary}
          />

          <Pressable
            onPress={handleLogin}
            disabled={loading || !email.trim() || !password}
            style={({ pressed }) => [
              styles.button,
              (loading || !email.trim() || !password) && styles.buttonDisabled,
              pressed && styles.buttonPressed,
            ]}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.buttonText}>Sign in</Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: doceraColors.bg.default },
  container: { flex: 1, justifyContent: "center", padding: doceraSpacing[5] },
  brandBadge: {
    alignSelf: "center",
    backgroundColor: "#1D1D1D",
    borderRadius: doceraRadii.md,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginBottom: doceraSpacing[5],
  },
  logo: { width: 150, height: 42 },
  title: {
    fontSize: 24,
    fontWeight: "700",
    color: doceraColors.text.primary,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 14,
    color: doceraColors.text.secondary,
    textAlign: "center",
    marginTop: 4,
    marginBottom: doceraSpacing[5],
  },
  errorBox: {
    backgroundColor: doceraColors.status.danger.bg,
    borderColor: doceraColors.status.danger.border,
    borderWidth: 1,
    borderRadius: doceraRadii.md,
    padding: doceraSpacing[3],
    marginBottom: doceraSpacing[4],
  },
  errorText: { color: doceraColors.status.danger.fg, fontSize: 13, fontWeight: "600" },
  card: {
    backgroundColor: doceraColors.surface.default,
    borderColor: doceraColors.border.default,
    borderWidth: 1,
    borderRadius: doceraRadii.lg,
    padding: doceraSpacing[5],
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: doceraColors.text.primary,
    marginBottom: 6,
  },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: doceraColors.border.default,
    borderRadius: doceraRadii.md,
    paddingHorizontal: 12,
    fontSize: 15,
    color: doceraColors.text.primary,
    backgroundColor: "#FFFFFF",
  },
  button: {
    marginTop: doceraSpacing[5],
    minHeight: 48,
    borderRadius: doceraRadii.md,
    backgroundColor: doceraColors.brand.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonPressed: { backgroundColor: doceraColors.brand.hover },
  buttonDisabled: { backgroundColor: doceraColors.border.default },
  buttonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
});
