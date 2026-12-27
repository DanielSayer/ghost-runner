import { useState } from "react";
import { View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { Button, Card, Row, T, useTheme } from "../ui/theme";
import { useUnits } from "../ui/Appearance";
import { type Annual, averages, label, weekRange } from "./calendar";
import { Plot } from "./Plot";

const names = ["Distance", "Time", "Runs", "Days", "Climb"];
function duration(seconds: number) {
  const minutes = Math.round(seconds / 60);
  return (
    Math.floor(minutes / 60) +
    "h " +
    String(minutes % 60).padStart(2, "0") +
    "m"
  );
}
export function Scoreboard({ data }: { data: Annual }) {
  const c = useTheme(),
    u = useUnits();
  const [order, reorder] = useState([0, 1, 2, 3, 4]),
    [monthly, change] = useState(data.allTime && data.yearly.length === 1),
    [pick, select] = useState<number>();
  const metric = order[0];
  const periods = monthly
    ? data.monthly
    : data.allTime
      ? data.yearly
      : data.weekly;
  const offset = monthly || data.allTime ? 0 : 3;
  const index = Math.min(pick ?? periods.length, periods.length - offset - 1);
  const selected = periods[index + offset];
  const get = (t: typeof selected, m: number) =>
    [
      t.distance,
      t.time,
      t.runs,
      t.days,
      t.runs === t.coverage ? t.gain : undefined,
    ][m];
  const format = (v: number | undefined, m: number) => {
    if (v === undefined) return "—";
    switch (m) {
      case 0:
        return Number(u.number(v, 1)) + " " + u.unit;
      case 1:
        return duration(v);
      case 4:
        return Math.round(u.height(v)) + " " + u.elevation;
      default:
        return String(Number(v.toFixed(1)));
    }
  };
  const values = periods.map((t) => get(t, metric));
  const means = averages(periods, values).slice(offset);
  const average = means[index];
  const labels = monthly
    ? data.monthLabels
    : data.allTime
      ? data.yearly.map((t) => String(t.year))
      : data.weekly.slice(offset).map((w) => label(w.from));
  const averageLabel = monthly ? "4-month" : data.allTime ? "4-year" : "4-week";
  const date =
    monthly || data.allTime
      ? labels[index]
      : weekRange(data.weekly[index + offset].from, data.end);
  return (
    <View style={{ gap: 8 }}>
      <Row style={{ gap: 16 }}>
        <T display size={17} style={{ flex: 1 }}>
          {date}
        </T>
        {[data.allTime ? "Year" : "Week", "Month"].map((name, i) => {
          const active = monthly === !!i;
          return (
            <Button
              key={name}
              label={name}
              selected={active}
              press={() => {
                if (!active) {
                  change(!!i);
                  select(undefined);
                }
              }}
              style={{
                borderBottomWidth: 2,
                borderBottomColor: active ? c.you : "transparent",
              }}
            >
              <T weight="semi" color={active ? c.you : c.sub}>
                {name}
              </T>
            </Button>
          );
        })}
      </Row>
      <Card style={{ gap: 8 }}>
        <Row style={{ gap: 8 }}>
          <Animated.View
            entering={FadeIn.duration(180)}
            key={metric}
            style={{ flex: 1 }}
          >
            <T color={c.sub}>{names[metric]}</T>
            <T fit display size={42}>
              {format(values[index + offset], metric)}
            </T>
          </Animated.View>
          {average !== undefined && (
            <View style={{ alignItems: "flex-end" }}>
              <T color={c.sub} size={13}>
                {averageLabel} avg
              </T>
              <T display size={20} color={c.ghost}>
                {format(average, metric)}
              </T>
            </View>
          )}
        </Row>
        <Plot
          scoreboard={{ index, select }}
          values={values.slice(offset)}
          other={means.some((v) => v !== undefined) ? means : undefined}
          legend={averageLabel + " avg"}
          labels={labels}
          format={(v) => format(v, metric)}
        />
        {metric === 4 && selected.coverage < selected.runs && (
          <T color={c.sub}>
            Climb recorded on {selected.coverage} of {selected.runs} runs
          </T>
        )}
        <Row
          style={{
            borderTopWidth: 1,
            borderColor: c.line,
            paddingTop: 12,
            marginHorizontal: -6,
          }}
        >
          {order.slice(1).map((m, i) => {
            const value = format(get(selected, m), m);
            return (
              <Button
                key={m}
                label={names[m] + ", " + value}
                press={() => {
                  const next = [...order];
                  next[0] = m;
                  next[i + 1] = metric;
                  reorder(next);
                }}
                style={{
                  flex: 1,
                  gap: 4,
                  borderLeftWidth: i ? 1 : 0,
                  borderColor: c.line,
                  paddingHorizontal: 3,
                }}
              >
                <T display size={16} fit>
                  {value}
                </T>
                <T color={c.sub} size={12} fit>
                  {names[m]}
                </T>
              </Button>
            );
          })}
        </Row>
      </Card>
    </View>
  );
}
