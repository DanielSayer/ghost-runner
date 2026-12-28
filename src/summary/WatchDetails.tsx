import { useUnits } from "../ui/Appearance";
import { SensorChart } from "./SensorChart";
import { useMemo } from "react";
import { sensorTrace, type Sensor } from "./sensorTrace";
import { View } from "react-native";
import { clock } from "../engine/clock";
import type { Run } from "../engine/recording";
import { Card, Row, T, useTheme } from "../ui/theme";

type Reading = [string, number | undefined, string?, number?];

function Group({
  title,
  readings,
  chart,
}: {
  title: string;
  readings: Reading[];
  chart?: { run: Run; sensor: Sensor; label: string };
}) {
  const c = useTheme();
  const visible = readings.filter(
    (row): row is [string, number, string?, number?] => row[1] != null,
  );
  const { run, sensor } = chart ?? {};
  const trace = useMemo(
    () => run && sensor && sensorTrace(run, sensor),
    [run, sensor],
  );
  if (!visible.length && !trace) return null;
  return (
    <View style={{ gap: 10 }}>
      <T display size={20}>
        {title}
      </T>
      <Card style={{ gap: 12 }}>
        {visible.map(([label, value, unit, precision], i) => (
          <Row
            key={label}
            style={{
              gap: 12,
              ...(i
                ? { borderTopWidth: 1, borderColor: c.line, paddingTop: 12 }
                : {}),
            }}
          >
            <T color={c.sub} style={{ flex: 1 }}>
              {label}
            </T>
            <T weight="semi" size={16}>
              {unit === "time" ? clock(value) : value.toFixed(precision)}
              {unit && unit !== "time" ? " " + unit : ""}
            </T>
          </Row>
        ))}
        {chart && trace && (
          <View>
            <T size={12} color={c.sub}>
              {chart.label}
            </T>
            <SensorChart {...chart} trace={trace} />
          </View>
        )}
      </Card>
    </View>
  );
}

export function WatchDetails({ run }: { run: Run }) {
  const u = useUnits();
  const s = run.session ?? {};
  const paused =
    s.elapsed && s.timer && s.elapsed - s.timer >= 1
      ? s.elapsed - s.timer
      : undefined;
  return (
    <>
      <Group
        title="Watch summary"
        readings={[
          ["Calories", s.calories, "kcal"],
          [
            "Recorded distance",
            !run.indoor && s.distance ? s.distance / u.scale : undefined,
            u.unit,
            2,
          ],
          ["Timer", run.indoor && !s.elapsed ? undefined : s.timer, "time"],
          ["Paused", paused, "time"],
          [
            "Fastest pace " + u.per,
            s.maxSpeed ? u.paceScale / s.maxSpeed : undefined,
            "time",
          ],
          ["Average temperature", s.temperature, "°C"],
        ]}
      />
      <Group
        title="Elevation"
        chart={{
          run,
          sensor: "altitude",
          label: "Elevation (" + u.elevation + ")",
        }}
        readings={[
          [
            "Gain",
            s.ascent == null ? undefined : u.height(s.ascent),
            u.elevation,
          ],
          [
            "Loss",
            s.descent == null ? undefined : u.height(s.descent),
            u.elevation,
          ],
        ]}
      />
      <Group
        title="Cadence"
        chart={{ run, sensor: "spm", label: "Steps per minute" }}
        readings={[
          ["Average cadence", s.avgSpm, "spm"],
          ["Max cadence", s.maxSpm, "spm"],
          ["Steps", s.steps],
        ]}
      />
      <Group
        title="Running form"
        readings={[
          [
            "Average step length",
            s.stepLength ? s.stepLength / 1000 : undefined,
            "m",
            2,
          ],
          ["Ground contact time", s.groundContact, "ms"],
          [
            "Vertical oscillation",
            s.oscillation ? s.oscillation / 10 : undefined,
            "cm",
            1,
          ],
          ["Vertical ratio", s.verticalRatio, "%", 1],
        ]}
      />
      <Group
        title="Power and training"
        chart={{ run, sensor: "power", label: "Power (W)" }}
        readings={[
          ["Average power", s.avgPower, "W"],
          ["Max power", s.maxPower, "W"],
          ["Aerobic training effect", s.aerobicEffect, undefined, 1],
          ["Anaerobic training effect", s.anaerobicEffect, undefined, 1],
        ]}
      />
    </>
  );
}
