import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Tabs } from "expo-router";
import {
  House,
  Route,
  MapPinned,
  Waypoints,
  CircleUserRound,
} from "lucide-react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useTheme } from "../../ui/theme";

export default function MainTabs() {
  const c = useTheme();
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: reduced ? "none" : "fade",
        tabBarActiveTintColor: c.you,
        tabBarInactiveTintColor: c.sub,
        tabBarStyle: {
          height: 60 + bottom,
          paddingBottom: bottom + 5,
          backgroundColor: c.bg,
          borderTopColor: c.line,
        },
        tabBarLabelStyle: {
          fontFamily: c.semi,
          fontSize: width < 345 ? 10 : width < 375 ? 11 : 12,
          lineHeight: 16,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color }) => <House color={color} size={23} />,
        }}
      />
      <Tabs.Screen
        name="runs"
        options={{
          title: "Runs",
          tabBarIcon: ({ color }) => <Route color={color} size={23} />,
        }}
      />
      <Tabs.Screen
        name="courses"
        options={{
          title: "Courses",
          tabBarIcon: ({ color }) => <MapPinned color={color} size={23} />,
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
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color }) => (
            <CircleUserRound color={color} size={23} />
          ),
        }}
      />
    </Tabs>
  );
}
