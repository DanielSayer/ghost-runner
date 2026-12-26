import { Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import { router } from "expo-router";
import { MapChoices } from "../maps/MapChoices";
import type { MapStyle } from "../maps/basemap";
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
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View
        style={{
          flex: 1,
          justifyContent: "flex-end",
          backgroundColor: "#0006",
          paddingTop: insets.top,
        }}
      >
        <Pressable accessible={false} onPress={close} style={{ flex: 1 }} />
        <View
          style={{
            maxHeight: "90%",
            backgroundColor: c.bg,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            alignSelf: "center",
            width: "100%",
            maxWidth: 540,
            paddingHorizontal: 18,
            paddingTop: 12,
          }}
        >
          <Row>
            <T display size={20}>
              Layers
            </T>
            <IconButton label="Close layers" icon={X} press={close} />
          </Row>
          <ScrollView
            contentContainerStyle={{
              gap: 14,
              paddingTop: 12,
              paddingBottom: insets.bottom + 16,
            }}
          >
            {mode && (
              <Segmented
                role="radio"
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
                press={() => {
                  close();
                  router.push({
                    pathname: "/settings",
                    params: { page: "Maps" },
                  });
                }}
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
        </View>
      </View>
    </Modal>
  );
}
