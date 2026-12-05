import { doceraColors } from "@docera/design-tokens";
import { Redirect } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { useMobileClinic } from "../src/lib/useMobileClinic";

export default function IndexGate() {
  const { user, isLoading } = useMobileClinic();

  if (isLoading) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: doceraColors.bg.default,
        }}
      >
        <ActivityIndicator size="large" color={doceraColors.brand.primary} />
      </View>
    );
  }

  if (!user) {
    return <Redirect href="/(auth)/login" />;
  }

  return <Redirect href="/(app)/queue" />;
}
