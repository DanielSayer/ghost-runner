import { Slot, router, usePathname } from "expo-router";
import { View } from "react-native";
import { Screen, tabEdges } from "../../../ui/Screen";
import { useScreenLayout } from "../../../ui/ScreenHeader";
import { Segmented, T } from "../../../ui/theme";

export default function Routes() {
  const path = usePathname();
  return (
    <Screen edges={tabEdges}>
      <View style={{ ...useScreenLayout(), paddingBottom: 4, gap: 12 }}>
        <T display size={26}>
          Routes
        </T>
        <Segmented
          role="tab"
          options={
            [
              { value: "/courses", text: "Courses" },
              { value: "/segments", text: "Segments" },
            ] as const
          }
          value={path === "/segments" ? "/segments" : "/courses"}
          change={(v) => router.replace(v)}
        />
      </View>
      <Slot />
    </Screen>
  );
}
