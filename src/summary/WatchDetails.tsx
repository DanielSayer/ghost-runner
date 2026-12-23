import { View } from "react-native";
import { clock, type Session } from "../engine/race";
import { Card, Row, T, useTheme } from "../ui/theme";

type Reading = [string, number | undefined, string?, number?];

function Group({ title, readings }: { title: string; readings: Reading[] }) {
  const c = useTheme();
  const visible = readings.filter(([, value]) => value != null);
  if (!visible.length) return null;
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
              {unit === "time" ? clock(value!) : value!.toFixed(precision)}
              {unit && unit !== "time" ? " " + unit : ""}
            </T>
          </Row>
        ))}
      </Card>
    </View>
  );
}

export function WatchDetails({ session: s }: { session: Session }) {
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
            s.distance ? s.distance / 1000 : undefined,
            "km",
            2,
          ],
          ["Timer", s.timer, "time"],
          ["Paused", paused, "time"],
          [
            "Fastest pace /km",
            s.maxSpeed ? 1000 / s.maxSpeed : undefined,
            "time",
          ],
          ["Elevation gain", s.ascent, "m"],
          ["Elevation loss", s.descent, "m"],
          ["Average temperature", s.temperature, "°C"],
        ]}
      />
      <Group
        title="Running dynamics"
        readings={[
          ["Average cadence", s.avgSpm, "spm"],
          ["Max cadence", s.maxSpm, "spm"],
          ["Steps", s.steps],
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
