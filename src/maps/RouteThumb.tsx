import { memo, useMemo } from "react";
import { View } from "react-native";
import Svg, { Polyline } from "react-native-svg";
import type { Run } from "../engine/recording";
import { useTheme } from "../ui/theme";
import { fit, outline } from "./fit";

export const RouteThumb = memo(function RouteThumb({ run }: { run: Run }) {
  const c = useTheme();
  const line = useMemo(
    () => outline(run.points, fit(run.points, 48, 48, 9), 80),
    [run],
  );
  return (
    <View style={{ backgroundColor: c.terrain, borderRadius: 13 }}>
      <Svg width={50} height={50} viewBox="0 0 48 48">
        <Polyline
          points={line}
          fill="none"
          stroke={c.you}
          strokeWidth={2.6}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
});
