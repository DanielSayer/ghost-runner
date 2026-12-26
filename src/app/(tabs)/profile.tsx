import { AvatarCard } from "../../profile/AvatarCard";
import { router } from "expo-router";
import { ChevronRight, Settings, Trophy } from "lucide-react-native";
import { ScrollView } from "react-native";
import { Screen, tabEdges } from "../../ui/Screen";
import { useScreenLayout } from "../../ui/ScreenHeader";
import { Button, Card, T, useTheme } from "../../ui/theme";

const destinations = [
  ["Achievements", Trophy, "/achievements"],
  ["Settings", Settings, "/settings"],
] as const;

export default function Profile() {
  const c = useTheme();
  const layout = useScreenLayout();
  return (
    <Screen edges={tabEdges}>
      <ScrollView contentContainerStyle={{ ...layout, gap: 16 }}>
        <T display size={26}>
          Profile
        </T>
        <AvatarCard />
        <Card style={{ paddingVertical: 2 }}>
          {destinations.map(([label, Icon, path], i) => (
            <Button
              key={path}
              label={label}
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
              <T weight="semi" size={17} style={{ flex: 1 }}>
                {label}
              </T>
              <ChevronRight size={18} color={c.sub} />
            </Button>
          ))}
        </Card>
      </ScrollView>
    </Screen>
  );
}
