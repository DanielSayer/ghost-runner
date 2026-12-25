import { memo, useMemo } from "react";
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient,
  Path,
  Polyline,
  Rect,
  Stop,
} from "react-native-svg";
import mark from "../brand/mark.json";
import type { Run } from "../engine/recording";
import { Terrain } from "../maps/Course";
import { fit, outline } from "../maps/fit";
import { useTheme } from "../ui/theme";

// Keep the finish marker inside the frame, including on open routes.
export const FinishRoute = memo(function FinishRoute({ run }: { run: Run }) {
  const c = useTheme();
  const { line, finish } = useMemo(() => {
    const xy = fit(run.points, 360, 154, 40, 30);
    return {
      line: outline(run.points, xy, 360),
      finish: xy(run.points[run.points.length - 1]),
    };
  }, [run]);
  return (
    <Svg width="100%" height="100%" viewBox="0 0 360 154">
      <Defs>
        <LinearGradient id="fade" x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor={c.bg} />
          <Stop offset="38%" stopColor={c.bg} stopOpacity={0} />
          <Stop offset="62%" stopColor={c.bg} stopOpacity={0} />
          <Stop offset="100%" stopColor={c.bg} />
        </LinearGradient>
      </Defs>
      <G y={-39}>
        <Terrain />
      </G>
      <Rect width={360} height={154} fill="url(#fade)" />
      <Polyline
        points={line}
        fill="none"
        stroke={c.you}
        strokeWidth={10}
        opacity={0.1}
        strokeLinejoin="round"
      />
      <Polyline
        points={line}
        fill="none"
        stroke={c.you}
        strokeWidth={3.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <G x={finish[0]} y={finish[1]}>
        <G x={-24} y={-24}>
          <Path
            d={mark.body}
            stroke={c.bg}
            strokeWidth={7}
            strokeLinejoin="round"
          />
          <Path d={mark.body} fill={c.you} />
          <Path
            d={mark.eyes}
            stroke={c.onAccent}
            strokeWidth={3.6}
            strokeLinecap="round"
          />
        </G>
        <Path
          d="M23 -25 Q24 -18 31 -17 Q24 -16 23 -9 Q22 -16 15 -17 Q22 -18 23 -25"
          fill={c.ghost}
        />
        <Circle cx={31} cy={-6} r={2.5} fill={c.you} />
      </G>
    </Svg>
  );
});
