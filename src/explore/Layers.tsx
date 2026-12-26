import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import { router } from "expo-router";
import { MapChoices } from "../maps/MapChoices";
import type { MapStyle } from "../maps/basemap";
import { Sheet } from "../ui/Sheet";
import { Action, IconButton, Row, Segmented, T, useTheme } from "../ui/theme";
import { useAppearance } from "../ui/Appearance";

export function Layers({
  close,
  mode,
  setMode,
  frequency,
  setFrequency,
  style,
  changeStyle,
  native,
  offline,
  failed,
}: {
  close: () => void;
  mode?: string;
  setMode: (mode: string) => void;
  frequency: string;
  setFrequency: (frequency: string) => void;
  style: MapStyle;
  changeStyle: (style: MapStyle) => void;
  native: boolean;
  offline: boolean;
  failed: boolean;
}) {
  const c = useTheme(),
    insets = useSafeAreaInsets();
  const { prefs } = useAppearance();
  return (
    <Sheet
      close={close}
      header={(dismiss) => (
        <Row>
          <T display size={20}>
            Layers
          </T>
          <IconButton
            bare
            label="Close layers"
            icon={X}
            press={() => dismiss()}
          />
        </Row>
      )}
    >
      {(dismiss) => (
        <ScrollView
          style={{ flexShrink: 1 }}
          contentContainerStyle={{
            gap: 14,
            paddingTop: 12,
            paddingHorizontal: 20,
            paddingBottom: insets.bottom + 16,
          }}
        >
          {mode && (
            <Segmented
              role="radio"
              track={c.bg}
              value={mode}
              change={setMode}
              options={[
                { value: "Routes", text: "Routes" },
                { value: "Heat", text: "Heatmap" },
              ]}
            />
          )}
          {mode === "Heat" && (
            <View style={{ gap: 8 }}>
              <T weight="semi" size={16}>
                Count
              </T>
              <Segmented
                role="radio"
                track={c.bg}
                value={frequency}
                change={setFrequency}
                options={[
                  { value: "runs", text: "Unique runs" },
                  { value: "passes", text: "Every pass" },
                ]}
              />
            </View>
          )}
          {!native ? (
            <T color={c.sub}>Street maps need an installed build.</T>
          ) : prefs.online === "Off" ? (
            <Action
              label="Online maps off · Open settings"
              press={() =>
                dismiss(() =>
                  router.push({
                    pathname: "/settings",
                    params: { page: "Maps" },
                  }),
                )
              }
            />
          ) : (
            <View style={{ gap: 4 }}>
              <T weight="semi" size={16}>
                Background
              </T>
              {offline ? (
                <T color={c.sub}>Offline · Routes only</T>
              ) : failed ? (
                <Action
                  label="Retry streets"
                  press={() => changeStyle(style)}
                />
              ) : null}
              <MapChoices value={style} change={changeStyle} />
              <T size={13} color={c.sub}>
                For this visit. Set your default in Settings → Maps.
              </T>
            </View>
          )}
        </ScrollView>
      )}
    </Sheet>
  );
}
