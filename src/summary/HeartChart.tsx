import { ZoneSettings } from "./ZoneSettings";
import { zoneTimes } from "./zoneTimes";
import { useMemo, useState } from "react";
import { View } from "react-native";
import Svg, { Path, Rect, Line } from "react-native-svg";
import { clock, type Run } from "../engine/race";
import { heartTrace } from "./heartTrace";
import { Row, T, useTheme } from "../ui/theme";

function color(colors: string[], index: number, count: number) {
  return colors[Math.round((index * (colors.length - 1)) / (count - 1))];
}
export function HeartChart({ run }: { run: Run }) {
  const c = useTheme();
  const trace = useMemo(() => heartTrace(run), [run]);
  const [limits, setLimits] = useState<number[]>();
  const recorded = run.session?.hrZones;
  const zones = useMemo(
    () => recorded ?? (limits ? zoneTimes(run, limits) : undefined),
    [recorded, limits, run],
  );
  const { seconds = [], boundaries } = zones ?? {};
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
          style={{ marginTop: 8, gap: 4 }}
          accessible
          accessibilityLabel="Heart rate in beats per minute over elapsed time"
        >
          <Row style={{ gap: 8 }}>
            <View
              style={{
                flex: 1,
                height: 180,
              }}
            >
              <Svg
                width="100%"
                height="180"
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
                  stroke={bands ? c.ink : c.ghost}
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
                height: 198,
                justifyContent: "space-between",
                width: 30,
              }}
            >
              {trace.ticks.map((n) => (
                <T
                  fit
                  style={{ lineHeight: 18 }}
                  key={n}
                  size={12}
                  color={c.sub}
                >
                  {n}
                </T>
              ))}
            </View>
          </Row>
          <Row style={{ marginRight: 38 }}>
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
      )}
      {trace && !recorded && (
        <ZoneSettings limits={limits} change={setLimits} />
      )}
      {trace && limits && !total && (
        <T color={c.sub}>
          Too few continuous samples to estimate time in zones.
        </T>
      )}
      {total > 0 && (
        <View style={{ marginTop: 8, gap: 10 }}>
          <Row>
            <T weight="semi" size={16}>
              Time in zones
            </T>
            <T color={c.sub} size={12}>
              {clock(total)} total
            </T>
          </Row>
          {seconds.map((time, i) => {
            const percent = (time * 100) / total;
            const tint = color(c.zones, i, seconds.length);
            const range =
              boundaries &&
              (i === 0
                ? "≤" + boundaries[0]
                : i === seconds.length - 1
                  ? boundaries[i - 1] + 1 + "+"
                  : boundaries[i - 1] + 1 + "–" + boundaries[i]);
            return (
              <Row key={i} style={{ gap: 5 }}>
                <T fit color={tint} size={13} style={{ width: 50 }}>
                  {i ? "Zone " + i : "Below"}
                </T>
                {range && (
                  <T fit color={c.sub} size={12} style={{ width: 54 }}>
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
                <T fit size={13} style={{ width: 47, textAlign: "right" }}>
                  {clock(time)}
                </T>
                <T
                  fit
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
