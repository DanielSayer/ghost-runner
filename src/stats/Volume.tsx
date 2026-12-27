import { count } from "../library/runLabel";
import { View } from "react-native";
import { Card, T, Row, useTheme } from "../ui/theme";
import { useUnits } from "../ui/Appearance";
import { Plot } from "./Plot";
import { type Annual, type records, label, monday, dateOf } from "./calendar";
function hours(s: number) {
  const m = Math.round(s / 60);
  return Math.floor(m / 60) + "h " + (m % 60) + "m";
}
function Consistency({ data }: { data: Annual }) {
  const { start, end, summary: s } = data,
    c = useTheme();
  const first = monday(start),
    count = Math.floor((monday(end) - first) / 7) + 1;
  const weeks = Array.from({ length: count }, (_, i) =>
    Array.from({ length: 7 }, (_, j) => {
      const d = first + i * 7 + j;
      return d < start || d > end ? undefined : (data.days.get(d) ?? 0);
    }),
  );
  const max = Math.max(1, ...weeks.flat().map((v) => v ?? 0));
  return (
    <Card style={{ gap: 10 }}>
      <T display size={19}>
        Consistency
      </T>
      <T>
        {weeks.filter((w) => w.some(Boolean)).length} of {count} weeks active ·{" "}
        {s.days} running days
      </T>
      <View
        accessible
        accessibilityLabel={s.days + " running days"}
        style={{ flexDirection: "row", gap: 2 }}
      >
        {weeks.map((w, i) => (
          <View key={i} style={{ flex: 1, maxWidth: 14, gap: 2 }}>
            {w.map((v, j) => (
              <View
                key={j}
                style={{
                  aspectRatio: 1,
                  borderRadius: 1,
                  backgroundColor: v ? c.you : c.line,
                  opacity: v === undefined ? 0 : v ? 0.3 + (0.7 * v) / max : 1,
                }}
              />
            ))}
          </View>
        ))}
      </View>
      <Row style={{ justifyContent: "space-between" }}>
        <T size={12} color={c.sub}>
          Jan · Mon to Sun ↓
        </T>
        <T size={12} color={c.sub}>
          More colour = further
        </T>
      </Row>
    </Card>
  );
}
export function Volume({
  data,
  bests,
}: {
  data: Annual;
  bests: ReturnType<typeof records>;
}) {
  const c = useTheme(),
    u = useUnits();
  const { prior, start, cumulative } = data;
  const year = dateOf(start).getUTCFullYear();

  return (
    <>
      {!data.allTime && <Summary data={data} />}
      {cumulative.length > 1 && (
        <Card style={{ gap: 12 }}>
          <T display size={19}>
            {prior.runs ? "Race last year" : "Cumulative distance"}
          </T>
          <Plot
            line
            values={cumulative.map((v) => v.a)}
            other={prior.runs ? cumulative.map((v) => v.b) : undefined}
            labels={
              data.allTime
                ? data.monthLabels
                : cumulative.map((_, i) => label(start + i))
            }
            legend={String(year - 1)}
            format={(v) => u.distance(v, 1)}
          />
        </Card>
      )}
      {data.allTime ? (
        <Card style={{ gap: 8 }}>
          <T display size={19}>
            Consistency
          </T>
          <T>
            {count(
              new Set(data.current.map((r) => monday(r.d))).size,
              "active week",
            )}{" "}
            · {count(data.monthly.filter((t) => t.runs).length, "active month")}
          </T>
          <T color={c.sub}>
            {count(data.summary.days, "running day")} across{" "}
            {count(data.yearly.filter((t) => t.runs).length, "calendar year")}
          </T>
        </Card>
      ) : (
        <Consistency data={data} />
      )}
      <Card style={{ gap: 10 }}>
        <T display size={19}>
          Distance records · All time
        </T>
        {bests.map(({ span, best, end }) => (
          <Row key={span} style={{ gap: 6 }}>
            <T style={{ flex: 1 }}>{span} days</T>
            <T color={c.sub} size={12}>
              to {label(end)} {dateOf(end).getUTCFullYear()}
            </T>
            <T weight="bold">{u.distance(best, 1)}</T>
          </Row>
        ))}
      </Card>
    </>
  );
}

export function Summary({ data }: { data: Annual }) {
  const { summary: s, prior, start, end } = data,
    c = useTheme(),
    u = useUnits();
  const year = dateOf(start).getUTCFullYear(),
    diff = s.distance - prior.distance;
  return (
    <Card style={{ gap: 8 }}>
      <T color={c.sub}>
        {data.allTime
          ? label(start) +
            " " +
            year +
            " – " +
            label(end) +
            " " +
            dateOf(end).getUTCFullYear()
          : "1 Jan – " + label(end)}{" "}
        · Saved distance
      </T>
      <T display size={32}>
        {u.distance(s.distance, 1)}
      </T>
      {!!prior.runs && (
        <T color={c.ghost}>
          {u.distance(Math.abs(diff), 1)} {diff < 0 ? "behind" : "ahead of"}{" "}
          {year - 1} at this date
        </T>
      )}
      <Row style={{ gap: 8, marginTop: 6 }}>
        {[
          [hours(s.time), "Elapsed"],
          [s.runs, "Runs"],
          [s.days, "Days"],
          [
            s.coverage ? Math.round(u.height(s.gain)) + " " + u.elevation : "—",
            "Climb",
          ],
        ].map(([v, k]) => (
          <View key={k} style={{ flex: 1 }}>
            <T display fit size={16}>
              {v}
            </T>
            <T color={c.sub} size={12}>
              {k}
            </T>
          </View>
        ))}
      </Row>
      {data.current[0]?.d > start + 30 && (
        <T size={12} color={c.sub}>
          First saved run this year · {label(data.current[0].d)}
        </T>
      )}
      {s.coverage < s.runs && (
        <T size={12} color={c.sub}>
          Climb recorded on {s.coverage} of {s.runs} runs
        </T>
      )}
    </Card>
  );
}
