import { useMemo, useState } from "react";
import { router } from "expo-router";
import { Action, Button, Row, Card, T, useTheme } from "../ui/theme";
import { useUnits } from "../ui/Appearance";
import { useSessionNavigation, useLibrary } from "../library/session";
import { clock } from "../engine/clock";
import { useWork } from "../work/useWork";
import { type Annual, type History } from "./calendar";

import { Plot } from "./Plot";
import { matched, performanceData, distanceTrends } from "./trends";

export function Performance({ data }: { data: Annual }) {
  const { groups } = useLibrary(),
    c = useTheme(),
    u = useUnits();

  const { openCourse } = useSessionNavigation();
  const { courses, attempts, change, details } = useMemo(
    () => matched(data, groups),
    [data, groups],
  );
  const p = useMemo(
    () => performanceData(data, u.paceScale),
    [data, u.paceScale],
  );
  return (
    <>
      <Card style={{ gap: 10 }}>
        <T display size={19}>
          Monthly median pace
        </T>
        <Plot
          line
          faster
          values={p.paces}
          labels={data.monthLabels}
          format={(v) => clock(v) + u.per}
        />
        <T color={c.sub}>Each run counts once, including pauses.</T>
      </Card>
      <Card style={{ gap: 10 }}>
        <T display size={19}>
          Matched courses
        </T>
        {change === undefined ? (
          <>
            <T color={c.sub}>
              Run the same course twice in each half of this period to compare
              finish times.
            </T>
            <Action
              label="View routes"
              press={() => router.navigate("/courses")}
            />
          </>
        ) : (
          <>
            <T display size={22} color={c.you}>
              {Math.abs(change) < 0.05
                ? "Steady"
                : Math.abs(change).toFixed(1) +
                  "% " +
                  (change > 0 ? "faster" : "slower")}
            </T>
            <T>
              {courses} {courses === 1 ? "course" : "courses"} · {attempts}{" "}
              attempts
            </T>
            <T color={c.sub}>
              Median change in typical finish time from the first half of this
              period to the second. Each course counts once.
            </T>
            {details.slice(0, 3).map(({ group, percent }) => (
              <Action
                key={group.id}
                label={
                  group.name +
                  " · " +
                  Math.abs(percent).toFixed(1) +
                  "% " +
                  (percent >= 0 ? "faster" : "slower")
                }
                press={() => openCourse(group.id)}
              />
            ))}
          </>
        )}
      </Card>
      <Card style={{ gap: 10 }}>
        <T display size={19}>
          Pace distribution
        </T>
        <Plot
          values={p.bins}
          labels={p.bins.map((_, i) => clock(p.base + i * p.width))}
          format={(v) => String(Number(v.toFixed(1))) + " runs"}
        />
        <T color={c.sub}>
          Each bar starts at the labelled pace and spans {clock(p.width)}{" "}
          {u.per}.
        </T>
      </Card>
      <Card style={{ gap: 10 }}>
        <T display size={19}>
          Negative splits
        </T>
        <Plot
          values={p.negative}
          labels={data.monthLabels}
          format={(v) => Math.round(v) + "%"}
        />
        <T color={c.sub}>
          Share of GPS runs with a faster second half by distance.
        </T>
      </Card>
    </>
  );
}

function splitTime(seconds: number) {
  if (seconds < 3600) return clock(seconds);
  return (
    Math.floor(seconds / 3600) + ":" + clock(seconds % 3600).padStart(5, "0")
  );
}
export function DistanceBests({ data, rows }: { data: Annual; rows: History }) {
  const c = useTheme(),
    [choice, set] = useState(2);
  const work = useMemo(() => distanceTrends(data, rows), [data, rows]);
  const { value: trends, failure } = useWork(work);
  const selected =
    trends?.[choice].best !== undefined
      ? choice
      : (trends?.findIndex((t) => t.best !== undefined) ?? -1);
  const trend = trends?.[selected];
  if (!trends || !trend)
    return (
      <Card style={{ gap: 8 }}>
        <T display size={19}>
          Distance bests
        </T>
        <T color={c.sub}>
          {failure
            ? "Couldn’t calculate best efforts."
            : trends
              ? "No continuous kilometre of reliable GPS data in this period."
              : "Finding your fastest efforts…"}
        </T>
      </Card>
    );
  const labels = ["1 km", "5 km", "10 km", "Half marathon"];
  const first = trend.fastest.findIndex((v) => v !== undefined);
  const last = trend.fastest.reduce<number>(
    (prev, v, i) => (v === undefined ? prev : i),
    first,
  );
  const diff = (trend.fastest[first] ?? 0) - (trend.fastest[last] ?? 0);
  return (
    <Card style={{ gap: 12 }}>
      <T display size={19}>
        Distance bests
      </T>
      <T color={c.sub}>Fastest stretch anywhere in a run, including pauses.</T>
      {[
        [0, 1],
        [2, 3],
      ].map((pair, row) => (
        <Row key={row} style={{ marginBottom: row ? 0 : -12 }}>
          {pair.map((i) => {
            const active = i === selected,
              time = trends[i].best,
              value = time === undefined ? "—" : splitTime(time);
            return (
              <Button
                key={i}
                label={
                  labels[i] +
                  ", " +
                  (time === undefined ? "No qualifying runs" : value)
                }
                selected={active}
                disabled={time === undefined}
                press={() => set(i)}
                style={{
                  flex: 1,
                  alignItems: "flex-start",
                  gap: 3,
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  borderLeftWidth: i % 2,
                  borderLeftColor: c.line,
                  borderTopWidth: 2,
                  borderTopColor: active ? c.you : c.line,
                }}
              >
                <T size={13} color={c.sub}>
                  {labels[i]}
                </T>
                <T
                  display
                  size={20}
                  color={active ? c.you : time === undefined ? c.sub : c.ink}
                >
                  {value}
                </T>
              </Button>
            );
          })}
        </Row>
      ))}
      <Plot
        key={selected}
        compact
        line
        faster
        values={trend.fastest.slice(first, last + 1)}
        labels={data.monthLabels.slice(first, last + 1)}
        format={splitTime}
        other={trend.progression.slice(first, last + 1)}
        legend="Lifetime PB"
      />
      {last > first && (
        <T color={diff > 0 ? c.you : c.sub}>
          {data.monthLabels[last]} best ·{" "}
          {diff === 0
            ? "Same time as"
            : clock(Math.abs(diff)) +
              (diff > 0 ? " faster than" : " slower than")}{" "}
          {data.monthLabels[first]}
        </T>
      )}
    </Card>
  );
}
