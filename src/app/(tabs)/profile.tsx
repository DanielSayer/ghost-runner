import { StreakCard } from "../../profile/StreakCard";
import { AvatarCard } from "../../profile/AvatarCard";
import { router } from "expo-router";
import {
  ChevronRight,
  Settings,
  Trophy,
  Footprints,
} from "lucide-react-native";
import { ScrollView, View } from "react-native";
import { useShoeTotals } from "../../gear/Wear";
import { useUnits } from "../../ui/Appearance";
import { Screen, tabEdges } from "../../ui/Screen";
import { useScreenLayout } from "../../ui/ScreenHeader";
import { Button, Card, T, useTheme } from "../../ui/theme";

const destinations = [
  ["Achievements", Trophy, "/achievements"],
  ["Gear", Footprints, "/gear"],
  ["Settings", Settings, "/settings"],
] as const;

export default function Profile() {
  const c = useTheme();
  const layout = useScreenLayout();
  const u = useUnits();
  const active = useShoeTotals().filter((t) => !t.shoe.retired);
  const due = active.find((t) => t.wear >= 1);
  const pair = due ?? active.find((t) => t.shoe.isDefault) ?? active[0];
  const hint = pair
    ? (due ? "Check " + pair.shoe.name : pair.shoe.name) +
      " · " +
      u.distance(pair.distance, 1)
    : "Running shoes";
  return (
    <Screen edges={tabEdges}>
      <ScrollView contentContainerStyle={{ ...layout, gap: 16 }}>
        <T display size={26}>
          Profile
        </T>
        <AvatarCard />
        <StreakCard />
        <Card style={{ paddingVertical: 2 }}>
          {destinations.map(([label, Icon, path], i) => (
            <Button
              key={path}
              label={path === "/gear" ? label + ", " + hint : label}
              press={() => router.push(path)}
              style={{
                flexDirection: "row",
                minHeight: 66,
                gap: 14,
                borderTopWidth: i ? 1 : 0,
                borderColor: c.line,
              }}
            >
              <Icon size={22} color={i ? c.sub : c.you} />
              <View style={{ flex: 1, gap: 3, paddingVertical: 10 }}>
                <T weight="semi" size={17}>
                  {label}
                </T>
                {path === "/gear" && (
                  <T color={due ? c.warning : c.sub}>{hint}</T>
                )}
              </View>
              <ChevronRight size={18} color={c.sub} />
            </Button>
          ))}
        </Card>
      </ScrollView>
    </Screen>
  );
}
