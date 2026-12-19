import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { ActivityIndicator } from "react-native";
import { SessionProvider } from "../session";
import { useTheme } from "../theme";

export const unstable_settings = { anchor: "index" };
export default function Layout() {
  const c = useTheme();
  const [fonts, error] = useFonts({
    Sport: require("@expo-google-fonts/barlow-condensed/800ExtraBold_Italic/BarlowCondensed_800ExtraBold_Italic.ttf"),
    Inter: require("@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf"),
  });

  if (!fonts && !error) return <ActivityIndicator color={c.you} />;
  return (
    <SessionProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: c.bg },
        }}
      />
    </SessionProvider>
  );
}
