import { IncomingImports } from "../imports/IncomingImports";
import { DarkTheme, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { useMemo } from "react";
import { View } from "react-native";

import { SessionProvider } from "../library/session";
import { Loading, useTheme } from "../ui/theme";

export const unstable_settings = { anchor: "index" };
export default function Layout() {
  const c = useTheme();
  const navigationTheme = useMemo(
    () => ({
      ...DarkTheme,
      colors: { ...DarkTheme.colors, background: c.bg, card: c.panel },
    }),
    [c],
  );
  const [fonts, error] = useFonts({
    Sport: require("@expo-google-fonts/barlow-condensed/800ExtraBold_Italic/BarlowCondensed_800ExtraBold_Italic.ttf"),
    Inter: require("@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf"),
  });

  if (!fonts && !error) return <Loading />;
  return (
    <SessionProvider>
      <IncomingImports />
      <StatusBar style="light" />
      <ThemeProvider value={navigationTheme}>
        {/* Android can expose the parent between native screens during a pop. */}
        <View
          style={{
            flex: 1,
            backgroundColor: navigationTheme.colors.background,
          }}
        >
          <Stack screenOptions={{ headerShown: false }} />
        </View>
      </ThemeProvider>
    </SessionProvider>
  );
}
