import { useUnits } from "../ui/Appearance";
import { useMemo } from "react";
import { View } from "react-native";
import Svg, { Path, Rect, Line } from "react-native-svg";
import { clock } from "../engine/clock";
import type { Run } from "../engine/recording";
import { sensorTrace, type Sensor } from "./sensorTrace";
import { Row, T, useTheme } from "../ui/theme";

export function color(colors: string[], index: number, count: number) {
  return colors[Math.round((index * (colors.length - 1)) / (count - 1))];
}
export function SensorChart({
  run,
  sensor,
  label,
}: {
  run: Run;
  sensor: Sensor;
  label: string;
}) {
  const u = useUnits();
  const c = useTheme();
  const trace = useMemo(() => sensorTrace(run, sensor), [run, sensor]);
  const height = sensor === "hr" ? 180 : 136;
  const { seconds = [], boundaries } =
    sensor === "hr" ? (run.session?.hrZones ?? {}) : {};
  if (!trace) return null;
  const bands = boundaries?.map((hr) =>
    Math.max(
      0,
      Math.min(120, ((trace.high - hr) * 120) / (trace.high - trace.low)),
    ),
  );
  return (
    <View
      style={{ marginTop: 8, gap: 4 }}
      accessible
      accessibilityLabel={label + " over elapsed time"}
    >
      <Row style={{ gap: 8 }}>
        <View
          style={{
            flex: 1,
            height,
          }}
        >
          <Svg
            width="100%"
            height={height}
            viewBox="0 0 320 120"
            preserveAspectRatio="none"
          >
            {bands &&
              seconds.map((_, i) => (
                <Rect
                  key={i}
                  x={0}
                  width={320}
                  y={bands[i] ?? 0}
                  height={(bands[i - 1] ?? 120) - (bands[i] ?? 0)}
                  fill={color(c.zones, i, seconds.length)}
                  opacity={0.21}
                />
              ))}
            {trace.ticks.map((tick, i) => (
              <Line
                key={tick}
                x1={0}
                x2={320}
                y1={30 * i}
                y2={30 * i}
                stroke={c.sub}
                strokeOpacity={0.32}
                strokeWidth={0.65}
                strokeDasharray="3 4"
              />
            ))}
            <Path
              d={trace.path}
              stroke={bands ? c.ink : sensor === "hr" ? c.ghost : c.you}
              strokeWidth={2.3}
              vectorEffect="non-scaling-stroke"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </Svg>
        </View>
        <View
          style={{
            height: height + 18,
            justifyContent: "space-between",
            width: 35,
          }}
        >
          {trace.ticks.map((n) => (
            <T fit style={{ lineHeight: 18 }} key={n} size={12} color={c.sub}>
              {sensor === "altitude" ? Math.round(u.height(n)) : n}
            </T>
          ))}
        </View>
      </Row>
      <Row style={{ marginRight: 43 }}>
        {[0, 0.5, 1].map((f) => (
          <T
            fit
            style={{
              flex: 1,
              textAlign: f === 0 ? "left" : f === 1 ? "right" : "center",
            }}
            key={f}
            size={12}
            color={c.sub}
          >
            {clock(f * run.duration)}
          </T>
        ))}
      </Row>
    </View>
  );
}
