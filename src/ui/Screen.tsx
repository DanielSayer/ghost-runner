import type { ReactNode } from "react";
import { View, type ViewStyle } from "react-native";
import { useSafeAreaInsets, type Edge } from "react-native-safe-area-context";

const all: readonly Edge[] = ["top", "right", "bottom", "left"];
export const tabEdges: readonly Edge[] = ["top", "left", "right"];

/**
 * Pads a screen from the first frame. The native SafeAreaView measures itself
 * after mounting, so a new screen would paint under the status bar, then jump.
 */
export function Screen({
  edges = all,
  style,
  children,
}: {
  edges?: readonly Edge[];
  /** Avoid outer padding here. The insets take its place. */
  style?: ViewStyle;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const pad = (edge: Edge) => (edges.includes(edge) ? insets[edge] : 0);
  return (
    <View
      style={{
        flex: 1,
        ...style,
        paddingTop: pad("top"),
        paddingRight: pad("right"),
        paddingBottom: pad("bottom"),
        paddingLeft: pad("left"),
      }}
    >
      {children}
    </View>
  );
}
