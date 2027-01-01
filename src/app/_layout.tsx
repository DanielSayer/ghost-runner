import { AppearanceProvider } from "../ui/Appearance";
import { IncomingImports } from "../imports/IncomingImports";
import { AutoImport } from "../imports/sync/AutoImport";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { useMemo } from "react";
import { View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { SessionProvider } from "../library/session";
import { Loading, useTheme } from "../ui/theme";

export const unstable_settings = { anchor: "(tabs)" };
export default function Layout() {
  return (
    <AppearanceProvider>
      <Navigation />
    </AppearanceProvider>
  );
}
function Navigation() {
  const c = useTheme();
  const reduced = useReducedMotion();
  const base = c.dark ? DarkTheme : DefaultTheme;
  const navigationTheme = useMemo(
    () => ({
      ...base,
      colors: {
        ...base.colors,
        background: c.bg,
        card: c.panel,
        primary: c.you,
        text: c.ink,
        border: c.line,
        notification: c.destructive,
      },
    }),
    [c, base],
  );
  const [fonts, error] = useFonts({
    "Figtree-Medium": require("@expo-google-fonts/figtree/500Medium/Figtree_500Medium.ttf"),
    "Figtree-SemiBold": require("@expo-google-fonts/figtree/600SemiBold/Figtree_600SemiBold.ttf"),
    "Figtree-Bold": require("@expo-google-fonts/figtree/700Bold/Figtree_700Bold.ttf"),
  });

  if (!fonts && !error) return <Loading />;
  return (
    <SessionProvider>
      <IncomingImports />
      <AutoImport />
      <StatusBar style={c.dark ? "light" : "dark"} />
      <ThemeProvider value={navigationTheme}>
        {/* Android can expose the parent between native screens during a pop. */}
        <View
          style={{
            flex: 1,
            backgroundColor: navigationTheme.colors.background,
          }}
        >
          {/* Android's timing and curve live in plugins/pageTransition. */}
          <Stack
            screenOptions={{
              headerShown: false,
              animation: reduced ? "fade" : "ios_from_right",
            }}
          />
        </View>
      </ThemeProvider>
    </SessionProvider>
  );
}
