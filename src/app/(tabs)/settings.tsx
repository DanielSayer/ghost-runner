import { Check } from "lucide-react-native";
import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path, Circle } from "react-native-svg";
import { useAppearance } from "../../ui/Appearance";
import { palettes, type Palette } from "../../ui/palettes";
import { useScreenLayout } from "../../ui/ScreenHeader";
import { Row, T, useTheme } from "../../ui/theme";

function Preview({ palette: p }: { palette: Palette }) {
  return (
    <Svg
      width="100%"
      height={58}
      viewBox="0 0 160 58"
      preserveAspectRatio="xMidYMid slice"
      style={{ backgroundColor: p.terrain }}
    >
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Path
          key={i}
          d="M-5 24 Q42 -16 88 12 T170 0"
          transform={`translate(0 ${i * 10 - 12})`}
          stroke={p.contour}
          opacity={0.45}
          fill="none"
        />
      ))}
      <Path
        d="M0 49 Q30 49 50 32 T92 29 T160 15"
        stroke={p.bg}
        strokeWidth={7}
        fill="none"
      />
      <Path
        d="M0 49 Q30 49 50 32 T92 29 T160 15"
        stroke={p.sub}
        strokeWidth={2}
        fill="none"
      />
      {[
        [50, 32, p.ghost],
        [117, 25, p.you],
      ].map(([x, y, fill]) => (
        <Circle
          key={fill}
          cx={x}
          cy={y}
          r={8}
          fill={String(fill)}
          stroke={p.bg}
          strokeWidth={3}
        />
      ))}
    </Svg>
  );
}
export default function Settings() {
  const c = useTheme(),
    layout = useScreenLayout();
  const { select, error } = useAppearance();
  const { width, fontScale } = useWindowDimensions();
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={layout}>
        <T display size={28}>
          Settings
        </T>
        <T weight="semi" size={17} style={{ marginTop: 22 }}>
          Theme
        </T>
        <T color={c.sub} style={{ marginTop: 3, marginBottom: 16 }}>
          Applies to the app and new replay videos.
        </T>
        {!!error && <T color={c.warning}>{error}</T>}
        <View
          accessibilityRole="radiogroup"
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            justifyContent: "space-between",
            rowGap: 12,
          }}
        >
          {palettes.map((p) => {
            const selected = c === p;
            return (
              <Pressable
                key={p.name}
                accessibilityRole="radio"
                accessibilityLabel={p.name}
                accessibilityState={{ checked: selected }}
                onPress={() => select(p)}
                style={({ pressed }) => ({
                  width: width / fontScale < 285 ? "100%" : "48.5%",
                  borderRadius: c.radius,
                  overflow: "hidden",
                  borderColor: selected ? c.you : c.line,
                  borderWidth: 2,
                  backgroundColor: p.bg,
                  opacity: pressed ? 0.75 : 1,
                })}
              >
                <Preview palette={p} />
                <Row style={{ paddingHorizontal: 12, minHeight: 46, gap: 4 }}>
                  <T
                    weight="semi"
                    color={p.ink}
                    size={15}
                    style={{ flexShrink: 1 }}
                  >
                    {p.name}
                  </T>
                  {selected && (
                    <View
                      style={{
                        backgroundColor: p.you,
                        padding: 3,
                        borderRadius: 14,
                      }}
                    >
                      <Check size={15} color={p.onAccent} strokeWidth={3} />
                    </View>
                  )}
                </Row>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
