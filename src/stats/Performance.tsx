import { useMemo, useState } from "react";
import { router } from "expo-router";
import { Action, Card, T, useTheme } from "../ui/theme";
import { useUnits } from "../ui/Appearance";
import { useSessionNavigation, useLibrary } from "../library/session";
import { clock } from "../engine/clock";
import { months, type Annual, type History } from "./calendar";
import { Options } from "./Volume";
import { Plot } from "./Plot";
import { matched, performanceData } from "./trends";

export function Performance({ data, rows }: { data: Annual; rows: History }) {
  const { groups } = useLibrary(),
    c = useTheme(),
    u = useUnits();
  const [choice, set] = useState(0);
  const { openCourse } = useSessionNavigation();
  const { courses, attempts, change, details } = useMemo(
    () => matched(data, groups),
    [data, groups],
  );
  const p = useMemo(
    () =>
      performanceData(
        data,
        rows,
        u.paceScale,
        [1000, 5000, 10000, 21097.5][choice],
      ),
    [data, rows, u.paceScale, choice],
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
          labels={months}
          format={(v) => clock(v) + u.per}
        />
        <T color={c.sub}>Each run counts once, including pauses.</T>
      </Card>
      <Card style={{ gap: 12 }}>
        <T display size={19}>
          Distance bests
        </T>
        <Options
          names={["1 km", "5 km", "10 km", "Half"]}
          value={choice}
          set={set}
        />
        <Plot
          key={choice}
          line
          faster
          values={p.fastest}
          other={p.progression}
          labels={months}
          format={clock}
          legend="Lifetime PB"
        />
        <T color={c.sub}>
          Fastest opening split each month, including longer runs.
        </T>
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
          labels={months}
          format={(v) => Math.round(v) + "%"}
        />
        <T color={c.sub}>
          Share of runs with a faster second half by distance.
        </T>
      </Card>
    </>
  );
}
