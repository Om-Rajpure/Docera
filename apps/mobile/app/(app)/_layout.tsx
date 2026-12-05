import { doceraColors } from "@docera/design-tokens";
import { Redirect, Tabs } from "expo-router";
import { ClipboardList, ListOrdered, Settings, UserPlus } from "lucide-react-native";
import { useMobileClinic } from "../../src/lib/useMobileClinic";

export default function AppTabsLayout() {
  const { user, isLoading } = useMobileClinic();

  if (!isLoading && !user) {
    return <Redirect href="/(auth)/login" />;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: doceraColors.brand.primary,
        tabBarInactiveTintColor: doceraColors.text.secondary,
        tabBarStyle: {
          backgroundColor: doceraColors.surface.default,
          borderTopColor: doceraColors.border.default,
          height: 60,
          paddingBottom: 6,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
      }}
    >
      <Tabs.Screen
        name="queue"
        options={{
          title: "Queue",
          tabBarIcon: ({ color, size }) => <ListOrdered color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="requests"
        options={{
          title: "Requests",
          tabBarIcon: ({ color, size }) => <ClipboardList color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="walk-in"
        options={{
          title: "Walk-in",
          tabBarIcon: ({ color, size }) => <UserPlus color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Settings",
          tabBarIcon: ({ color, size }) => <Settings color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
