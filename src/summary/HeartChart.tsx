import { useMemo } from "react";
import { sensorTrace } from "./sensorTrace";
import { View } from "react-native";
import { clock } from "../engine/clock";
import type { Run } from "../engine/recording";
import { Row, T, useTheme } from "../ui/theme";
import { SensorChart, color } from "./SensorChart";

export function HeartChart({ run }: { run: Run }) {
  const c = useTheme();
  const trace = useMemo(() => sensorTrace(run, "hr"), [run]);
  const { seconds = [], boundaries } = run.session?.hrZones ?? {};
  const total = seconds.reduce((a, b) => a + b, 0);
  return (
    <>
      <SensorChart
        run={run}
        sensor="hr"
        trace={trace}
        label="Heart rate in beats per minute"
      />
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
                      width: `${percent}%`,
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
