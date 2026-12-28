import { memo, useMemo } from "react";
import { View } from "react-native";
import Svg, { Polyline } from "react-native-svg";
import { Activity } from "lucide-react-native";
import { hasRoute, type Run } from "../engine/recording";
import { useTheme } from "../ui/theme";
import { fit, outline } from "./fit";

export const RouteThumb = memo(function RouteThumb({ run }: { run: Run }) {
  const c = useTheme();
  const line = useMemo(
    () =>
      hasRoute(run)
        ? outline(run.points, fit(run.points, 48, 48, 9), 80)
        : undefined,
    [run],
  );
  return (
    <View style={{ backgroundColor: c.terrain, borderRadius: 13 }}>
      {!line ? (
        <Activity size={26} color={c.you} style={{ margin: 12 }} />
      ) : (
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
      )}
    </View>
  );
});
