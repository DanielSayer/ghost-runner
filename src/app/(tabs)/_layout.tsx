import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Tabs } from "expo-router";
import { Route, SlidersHorizontal, Waypoints } from "lucide-react-native";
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
          backgroundColor: c.bg,
          borderTopColor: c.line,
        },
        tabBarLabelStyle: { fontFamily: c.semi, fontSize: 12, lineHeight: 16 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Runs",
          tabBarIcon: ({ color }) => <Route color={color} size={23} />,
        }}
      />
      <Tabs.Screen
        name="segments"
        options={{
          title: "Segments",
          tabBarIcon: ({ color }) => <Waypoints color={color} size={23} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Settings",
          tabBarIcon: ({ color }) => (
            <SlidersHorizontal color={color} size={23} />
          ),
        }}
      />
    </Tabs>
  );
}
