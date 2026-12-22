import { useMemo } from "react";
import { View } from "react-native";
import Svg, { Path, Rect, Line } from "react-native-svg";
import { clock, type Run } from "../engine/race";
import { heartTrace } from "./heartTrace";
import { Row, T, useTheme } from "../ui/theme";

const colors = [
  "#98A1B2",
  "#65B6FF",
  "#52DBAF",
  "#D0FC50",
  "#FFB55C",
  "#FF757B",
];
function color(index: number, count: number) {
  return colors[Math.round((index * (colors.length - 1)) / (count - 1))];
}
export function HeartChart({ run }: { run: Run }) {
  const c = useTheme();
  const trace = useMemo(() => heartTrace(run), [run]);
  const { seconds = [], boundaries } = run.session?.hrZones ?? {};
  const total = seconds.reduce((a, b) => a + b, 0);
  const bands =
    trace &&
    boundaries?.map((hr) =>
      Math.max(
        0,
        Math.min(120, ((trace.high - hr) * 120) / (trace.high - trace.low)),
      ),
    );
  return (
    <>
      {trace && (
        <View
          style={{ marginTop: 6, gap: 5 }}
          accessible
          accessibilityLabel="Heart rate in beats per minute over elapsed time"
        >
          <Row style={{ gap: 8 }}>
            <View
              style={{
                flex: 1,
                height: 120,
                overflow: "hidden",
                borderRadius: 6,
                backgroundColor: c.panel,
              }}
            >
              <Svg
                width="100%"
                height="120"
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
                      fill={color(i, seconds.length)}
                      opacity={0.21}
                    />
                  ))}
                <Line
                  x1={0}
                  x2={320}
                  y1={60}
                  y2={60}
                  stroke={c.sub}
                  strokeOpacity={0.4}
                  strokeDasharray="3 4"
                />
                <Path
                  d={trace.path}
                  stroke={bands ? c.ink : c.ghost}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              </Svg>
            </View>
            <View
              style={{
                height: 120,
                justifyContent: "space-between",
                width: 26,
              }}
            >
              {[trace.high, (trace.low + trace.high) / 2, trace.low].map(
                (n) => (
                  <T key={n} size={11} color={c.sub}>
                    {n}
                  </T>
                ),
              )}
            </View>
          </Row>
          <Row style={{ marginRight: 34 }}>
            {[0, 0.5, 1].map((f) => (
              <T key={f} size={11} color={c.sub}>
                {clock(f * run.duration)}
              </T>
            ))}
          </Row>
        </View>
      )}
      {total > 0 && (
        <View style={{ marginTop: 8, gap: 10 }}>
          <Row>
            <T display size={24}>
              Time in zones
            </T>
            <T color={c.sub} size={12}>
              % of recorded time
            </T>
          </Row>
          {seconds.map((time, i) => {
            const percent = (time * 100) / total;
            const tint = color(i, seconds.length);
            const range =
              boundaries &&
              (i === 0
                ? "≤" + boundaries[0]
                : i === seconds.length - 1
                  ? boundaries[i - 1] + 1 + "+"
                  : boundaries[i - 1] + 1 + "–" + boundaries[i]);
            return (
              <Row key={i} style={{ gap: 8 }}>
                <T color={tint} size={13} style={{ width: 50 }}>
                  {i ? "Zone " + i : "Below"}
                </T>
                {range && (
                  <T color={c.sub} size={12} style={{ width: 59 }}>
                    {range}
                  </T>
                )}
                <View
                  style={{
                    flex: 1,
                    backgroundColor: c.line,
                    height: 8,
                    borderRadius: 4,
                  }}
                >
                  <View
                    style={{
                      width: (percent + "%") as `${number}%`,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: tint,
                    }}
                  />
                </View>
                <T size={13} style={{ width: 47, textAlign: "right" }}>
                  {clock(time)}
                </T>
                <T
                  size={12}
                  color={c.sub}
                  style={{ width: 35, textAlign: "right" }}
                >
                  {Math.round(percent)}%
                </T>
              </Row>
            );
          })}
        </View>
      )}
    </>
  );
}
