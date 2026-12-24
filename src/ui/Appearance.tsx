import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  type ReactNode,
} from "react";
import { useColorScheme } from "react-native";
import Storage from "../settings/storage";
import { orderedWriter } from "../library/catalog";
import {
  defaults,
  preferences,
  units,
  type Preferences,
} from "../settings/preferences";
import { savedPalette, palettes, type Palette } from "./palettes";
import { Loading, Theme } from "./theme";
const key = "ghost-preferences-v1";
const save = orderedWriter((p: Preferences) =>
  Storage.setItem(key, JSON.stringify(p)),
);
function useSettings() {
  const [prefs, set] = useState<Preferences>();
  const [error, fail] = useState("");
  const [saving, pending] = useState(false);
  const [generation, reload] = useState(0);
  const current = useRef(defaults);
  useEffect(() => {
    let live = true;
    async function load() {
      const raw = await Storage.getItem(key);
      const next =
        raw === null
          ? {
              ...defaults,
              theme: savedPalette(await Storage.getItem("ghost-theme-v1")).name,
            }
          : preferences(JSON.parse(raw));
      if (live) set((current.current = next));
    }
    load().catch(() => {
      if (live) fail("Couldn’t read settings. Retry before loading maps.");
    });
    return () => {
      live = false;
    };
  }, [generation]);
  function update(change: Partial<Preferences>) {
    const next = { ...current.current, ...change };
    set((current.current = next));
    pending(true);
    fail("");
    save(next)
      .catch(() => {
        if (next === current.current)
          fail("Changes weren’t saved. Tap a choice to retry.");
      })
      .finally(() => {
        if (next === current.current) pending(false);
      });
  }
  function refresh() {
    set(undefined);
    fail("");
    reload((x) => x + 1);
  }
  return {
    prefs: prefs ?? defaults,
    ready: !!prefs,
    saving,
    update,
    error,
    refresh,
    select: (p: Palette) => update({ theme: p.name, mode: "Theme" }),
  };
}
const Preference = createContext<ReturnType<typeof useSettings> | null>(null);
export const useAppearance = () => useContext(Preference)!;
export const useUnits = () => units(useAppearance().prefs);
export function AppearanceProvider({ children }: { children: ReactNode }) {
  const value = useSettings();
  const scheme = useColorScheme();
  const { mode, theme } = value.prefs;
  const chosen = savedPalette(theme);
  const dark =
    mode === "Theme"
      ? chosen.dark
      : mode === "System"
        ? scheme === "dark"
        : mode === "Dark";
  const palette =
    chosen.dark === dark ? chosen : palettes.find((p) => p.dark === dark)!;
  if (!value.ready)
    return value.error ? (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          padding: 24,
          backgroundColor: palette.bg,
        }}
      >
        <T>{value.error}</T>
        <Action label="Retry" press={value.refresh} />
      </View>
    ) : (
      <Loading />
    );
  return (
    <Preference.Provider value={value}>
      <Theme.Provider value={palette}>{children}</Theme.Provider>
    </Preference.Provider>
  );
}
import { View } from "react-native";
import { Action, T } from "./theme";
