import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Tabs } from "expo-router";
import { Ghost, Settings } from "lucide-react-native";
import { useTheme } from "../../ui/theme";

export default function MainTabs() {
  const c = useTheme();
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.you,
        tabBarInactiveTintColor: c.sub,
        tabBarStyle: {
          height: 60 + bottom,
          paddingBottom: bottom + 5,
          backgroundColor: c.panel,
          borderTopColor: c.line,
        },
        tabBarLabelStyle: { fontFamily: c.body, fontSize: 12, lineHeight: 16 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Runs",
          tabBarIcon: ({ color }) => <Ghost color={color} size={23} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Settings",
          tabBarIcon: ({ color }) => <Settings color={color} size={23} />,
        }}
      />
    </Tabs>
  );
}
