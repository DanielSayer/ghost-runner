import { useUnits } from "../ui/Appearance";
import { useMemo, useRef, useId } from "react";
import { View } from "react-native";
import Svg, {
  Line,
  Polyline,
  Polygon,
  Circle,
  Defs,
  LinearGradient,
  Stop,
  Rect,
} from "react-native-svg";
import type { granular } from "../engine/stretch";
import { Split, signed } from "../engine/analysis";
import { type Run } from "../engine/recording";
import { tick } from "../ui/haptics";
import { useContentWidth } from "../ui/ScreenHeader";
import { useWidth } from "../ui/useWidth";
import { T, Row, useTheme } from "../ui/theme";

export type GapChartProps = {
  analysis: ReturnType<typeof granular>;
  clip?: Split;
  run: Run;
  distance: number;
  gap: number;
  seek: (d: number) => void;
};
export function GapChart({
  analysis,
  run,
  distance,
  gap,
  seek,
  clip: propsClip,
}: GapChartProps) {
  const u = useUnits();
  const c = useTheme();
  const { width, onLayout } = useWidth(useContentWidth() - 74);
  const h = 84;
  const gradient = "gap" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const { line, y, top, bottom } = useMemo(() => {
    const top = Math.max(5, Math.ceil(Math.max(...analysis.values))),
      bottom = Math.min(-5, Math.floor(Math.min(...analysis.values)));
    const y = (v: number) => 8 + ((top - v) / (top - bottom)) * (h - 16);
    const line = analysis.values
      .map((v, i) => (width * i) / (analysis.values.length - 1) + "," + y(v))
      .join(" ");
    return { line, y, top, bottom };
  }, [analysis, width]);
  const x = (distance / run.distance) * width;
  const colour = gap < 0 ? c.ghost : c.you;
  const split = useRef(-1);
  const scrub = (px: number, first = false) => {
    const d = run.distance * Math.max(0, Math.min(1, px / width));
    const next = analysis.splits.findIndex((s) => d < s.to);
    if (!first && next !== split.current) tick();
    split.current = next;
    seek(d);
  };
  return (
    <View>
      <Row>
        <T weight="semi" size={16}>
          Lead over the course
        </T>
        <T weight="semi" size={13} color={colour}>
          {signed(gap)} at {u.distance(distance)}
        </T>
      </Row>
      <Row style={{ marginTop: 10 }}>
        <View
          style={{
            width: 42,
            height: h,
            justifyContent: "space-between",
            paddingVertical: 2,
          }}
        >
          <T color={c.you} size={11}>
            {signed(top)}
          </T>
          <T color={c.ghost} size={11}>
            {signed(bottom)}
          </T>
        </View>
        <View
          style={{ flex: 1, height: h }}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Course distance"
          accessibilityValue={{
            min: 0,
            max: Math.ceil(run.distance),
            now: Math.round(distance),
            text: Math.round(distance) + " metres",
          }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) =>
            seek(
              distance +
                (e.nativeEvent.actionName === "increment" ? 100 : -100),
            )
          }
          onLayout={onLayout}
          onStartShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={(e) => scrub(e.nativeEvent.locationX, true)}
          onResponderMove={(e) => scrub(e.nativeEvent.locationX)}
        >
          <View pointerEvents="none">
            <Svg height={h} width={width}>
              <Defs>
                <LinearGradient
                  id={gradient}
                  gradientUnits="userSpaceOnUse"
                  x1={0}
                  x2={0}
                  y1={0}
                  y2={h}
                >
                  <Stop offset={0} stopColor={c.you} />
                  <Stop offset={y(0) / h} stopColor={c.you} />
                  <Stop offset={y(0) / h} stopColor={c.ghost} />
                  <Stop offset={1} stopColor={c.ghost} />
                </LinearGradient>
              </Defs>
              {propsClip && (
                <Rect
                  x={(width * propsClip.from) / run.distance}
                  y={0}
                  width={
                    (width * (propsClip.to - propsClip.from)) / run.distance
                  }
                  height={h}
                  fill={c.ink}
                  opacity={0.12}
                />
              )}
              {analysis.splits.map((s) => (
                <Line
                  key={s.index}
                  x1={(width * s.from) / run.distance}
                  x2={(width * s.from) / run.distance}
                  y1={6}
                  y2={h - 6}
                  stroke={c.line}
                />
              ))}
              <Polygon
                points={"0," + y(0) + " " + line + " " + width + "," + y(0)}
                fill={"url(#" + gradient + ")"}
                opacity={0.12}
              />
              <Line
                x1={0}
                x2={width}
                y1={y(0)}
                y2={y(0)}
                stroke={c.sub}
                strokeDasharray="4 4"
              />
              <Polyline
                points={line}
                fill="none"
                stroke={"url(#" + gradient + ")"}
                strokeWidth={2.4}
                strokeLinejoin="round"
              />
              <Line
                x1={x}
                x2={x}
                y1={0}
                y2={h}
                stroke={c.ink}
                strokeWidth={1.5}
              />
              <Circle
                cx={Math.max(5, Math.min(width - 5, x))}
                cy={y(gap)}
                r={4.5}
                fill={colour}
                stroke={c.ink}
                strokeWidth={2}
              />
            </Svg>
          </View>
        </View>
      </Row>
      <Row style={{ marginLeft: 42 }}>
        <T color={c.sub} size={11}>
          0 {u.unit}
        </T>
        <T color={c.sub} size={11}>
          Drag to seek
        </T>
        <T color={c.sub} size={11}>
          {u.distance(run.distance)}
        </T>
      </Row>
    </View>
  );
}
