import { Check } from "lucide-react-native";
import { Pressable, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { choices } from "../settings/preferences";
import { T, useTheme } from "../ui/theme";
import { basemap, mapLabels, type MapStyle } from "./basemap";

export function MapChoices({
  value,
  change,
}: {
  value: MapStyle;
  change: (style: MapStyle) => void;
}) {
  const c = useTheme();
  return (
    <View accessibilityRole="radiogroup">
      {choices.map.map((style) => {
        const selected = value === style;
        const { palette } = basemap(style, c);
        const colour = style === "Colour";
        return (
          <Pressable
            key={style}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={mapLabels[style]}
            onPress={() => change(style)}
            style={({ pressed }) => ({
              flexDirection: "row",
              gap: 14,
              alignItems: "center",
              minHeight: 58,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <View
              style={{
                borderRadius: 9,
                overflow: "hidden",
                borderColor: c.line,
                borderWidth: 1,
              }}
            >
              <Svg
                width={62}
                height={38}
                viewBox="0 0 62 38"
                style={{ backgroundColor: colour ? "#F8F4F0" : palette.panel }}
              >
                {style !== "Route" && (
                  <>
                    <Path
                      d="M0 0H36L13 38H0Z"
                      fill={colour ? "#ABD8A0" : palette.line}
                    />
                    <Path
                      d="M36 -2L11 40M4 6L65 27M51 0L28 40"
                      stroke={colour ? "#E6AC55" : palette.sub}
                      strokeWidth={2}
                      fill="none"
                    />
                  </>
                )}
                <Path
                  d="M-2 32L19 25L25 14L43 20L57 -2"
                  stroke={palette.you}
                  strokeWidth={3.5}
                  strokeLinejoin="round"
                  fill="none"
                />
              </Svg>
            </View>
            <T weight="semi" size={16} style={{ flex: 1 }}>
              {mapLabels[style]}
            </T>
            {selected && <Check size={20} color={c.you} />}
          </Pressable>
        );
      })}
    </View>
  );
}
