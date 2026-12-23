import { useMemo, useState } from "react";
import { View } from "react-native";
import { duration, signed } from "../engine/analysis";
import { clock, type Run } from "../engine/race";
import { Action, Card, Row, T, useTheme } from "../ui/theme";
import { count, date } from "./runLabel";
import {
  courseTrends,
  finishTrends,
  measureAttempt,
  type Change,
} from "./trends";
import { useCourseMeasurements } from "./useRecordedSections";

type Trends = ReturnType<typeof courseTrends>;
type Periods = NonNullable<ReturnType<typeof finishTrends>>;

function Period({
  label,
  runs,
  time,
  recent,
}: {
  label: string;
  runs: Run[];
  time: number;
  recent?: boolean;
}) {
  const c = useTheme();
  const start = date(runs[0]),
    end = date(runs.at(-1)!);
  return (
    <View accessible style={{ flex: 1, gap: 3 }}>
      <T weight="semi">
        {label} · {count(runs.length, "run")}
      </T>
      <T display fit size={30} color={recent ? c.you : c.ink}>
        {clock(time)}
      </T>
      <T size={12} color={c.sub}>
        {start}
        {start !== end && " – " + end}
      </T>
    </View>
  );
}

function Finish({ periods }: { periods: Periods }) {
  const c = useTheme();
  const { earlier, recent, finish, spread } = periods;
  return (
    <Card style={{ gap: 12 }}>
      <T display size={20}>
        {finish.delta === 0
          ? "Same median finish"
          : "Median finish " +
            duration(finish.delta) +
            (finish.delta < 0 ? " faster" : " slower")}
      </T>
      <Row style={{ gap: 16, alignItems: "flex-start" }}>
        <Period label="Earlier" runs={earlier} time={finish.before} />
        <Period label="Recent" runs={recent} time={finish.now} recent />
      </Row>
      {spread && (
        <View
          style={{
            borderTopWidth: 1,
            borderColor: c.line,
            paddingTop: 10,
            gap: 4,
          }}
        >
          <Row style={{ gap: 8, flexWrap: "wrap" }}>
            <T weight="semi">
              {spread.delta === 0
                ? "Similar consistency"
                : spread.delta < 0
                  ? "More consistent"
                  : "Less consistent"}
            </T>
            <T display size={16}>
              {duration(spread.before)} → {duration(spread.now)}
            </T>
          </Row>
          <T size={12} color={c.sub}>
            Typical gap from each period’s median finish.
          </T>
        </View>
      )}
    </Card>
  );
}

const pace = (v: number) => clock(v) + "/km";
const bpm = (v: number) => v + " bpm";
function Comparison({
  label,
  data,
  unit = "pace",
}: {
  label: string;
  data: Change;
  unit?: "pace" | "hr";
}) {
  const c = useTheme();
  const format = unit === "pace" ? pace : bpm;
  const diff = data.delta;
  const delta =
    diff === 0
      ? "Level"
      : unit === "hr"
        ? Math.abs(diff) + " bpm " + (diff < 0 ? "lower" : "higher")
        : duration(diff) + "/km " + (diff < 0 ? "faster" : "slower");
  return (
    <View accessible style={{ gap: 4 }}>
      <Row style={{ gap: 6, flexWrap: "wrap" }}>
        <T weight="semi">{label}</T>
        <T weight="bold" color={diff < 0 ? c.you : c.ink}>
          {delta}
        </T>
      </Row>
      <Row style={{ gap: 6, flexWrap: "wrap" }}>
        <T display size={16}>
          {format(data.before)} → {format(data.now)}
        </T>
        <T size={12} color={c.sub}>
          {data.earlier} → {data.recent} runs
        </T>
      </Row>
    </View>
  );
}

function Effort({ data }: { data: Trends }) {
  const c = useTheme();
  const { hrAtPace, paceAtHr, coverage } = data;
  const enough = coverage.earlier >= 3 && coverage.recent >= 3;
  return (
    <Card style={{ gap: 14 }}>
      <T display size={19}>
        Pace & heart rate
      </T>
      {paceAtHr ? (
        <Comparison
          label={
            "At " +
            paceAtHr.low +
            (paceAtHr.low === paceAtHr.high ? "" : "–" + paceAtHr.high) +
            " bpm"
          }
          data={paceAtHr}
        />
      ) : (
        enough && (
          <T color={c.sub}>Too few runs within 4 bpm to compare pace.</T>
        )
      )}
      {hrAtPace ? (
        <Comparison
          label={
            "At " +
            clock(hrAtPace.low) +
            (hrAtPace.low === hrAtPace.high ? "" : "–" + clock(hrAtPace.high)) +
            "/km"
          }
          data={hrAtPace}
          unit="hr"
        />
      ) : (
        enough && (
          <T color={c.sub}>Too few runs within 10s/km to compare heart rate.</T>
        )
      )}
      {!enough && (
        <T color={c.sub}>
          {coverage.earlier + coverage.recent === 0
            ? "No runs have enough coverage."
            : `${coverage.earlier} earlier and ${coverage.recent} recent runs qualify.`}{" "}
          Each period needs 3 runs with complete GPS and heart rate for at least
          80% of the run.
        </T>
      )}
    </Card>
  );
}

const km = (metres: number) => Number((metres / 1000).toFixed(2));
function DeltaBar({ delta, scale }: { delta: number; scale: number }) {
  const c = useTheme();
  return (
    <View style={{ flex: 1, height: 16, justifyContent: "center" }}>
      <View
        style={{
          position: "absolute",
          left: "50%",
          height: 16,
          width: 1,
          backgroundColor: c.sub,
        }}
      />
      {!!delta && (
        <View
          style={{
            position: "absolute",
            ...(delta < 0 ? { right: "50%" } : { left: "50%" }),
            width: `${(Math.abs(delta) / scale) * 50}%`,
            minWidth: 2,
            height: 9,
            borderRadius: 3,
            backgroundColor: delta < 0 ? c.you : c.ghost,
          }}
        />
      )}
    </View>
  );
}

function Balance({ data }: { data: Change }) {
  const c = useTheme();
  const scale = Math.max(1, Math.abs(data.before), Math.abs(data.now));
  return (
    <View
      style={{ borderTopWidth: 1, borderColor: c.line, paddingTop: 10, gap: 6 }}
    >
      <T weight="semi">Second half vs first</T>
      {[data.before, data.now].map((delta, i) => (
        <Row key={i} style={{ gap: 8 }}>
          <T size={13} color={c.sub} style={{ width: "22%" }}>
            {i === 0 ? "Earlier" : "Recent"}
          </T>
          <DeltaBar delta={delta} scale={scale} />
          <T
            size={13}
            weight="semi"
            style={{ width: "42%", textAlign: "right" }}
          >
            {delta === 0
              ? "Even pace"
              : duration(delta) + "/km " + (delta < 0 ? "faster" : "slower")}
          </T>
        </Row>
      ))}
    </View>
  );
}

function Sections({ sections }: { sections: Trends["sections"] }) {
  const c = useTheme();
  const [all, showAll] = useState(false);
  const scale = Math.max(1, ...sections.map((s) => Math.abs(s.delta)));
  const repeated = sections.filter((s) => s.consistent);
  const visible = all
    ? sections
    : sections.length > 6
      ? (repeated.length ? repeated : sections).slice(0, 6)
      : sections;
  const expandable =
    sections.length > 6 && (all || visible.length < sections.length);
  return (
    <Card style={{ gap: 12 }}>
      <T display size={19}>
        Course sections
      </T>
      {!sections.length ? (
        <T color={c.sub}>
          Each section needs 3 clean GPS recordings per period.
        </T>
      ) : (
        <>
          <Row>
            <T size={13} weight="semi" color={c.you}>
              ← Faster
            </T>
            <T size={13} weight="semi" color={c.ghost}>
              Slower →
            </T>
          </Row>
          {visible.map((s) => {
            const faster = s.delta < 0;
            const color = faster ? c.you : s.delta === 0 ? c.sub : c.ghost;
            return (
              <View key={s.from} accessible style={{ gap: 3 }}>
                <Row style={{ gap: 8 }}>
                  <T size={13} weight="semi" style={{ width: "30%" }}>
                    {km(s.from)}–{km(s.to)} km
                  </T>
                  <DeltaBar delta={s.delta} scale={scale} />
                  <T
                    display
                    size={15}
                    color={color}
                    style={{ minWidth: 54, textAlign: "right" }}
                  >
                    {s.delta ? signed(s.delta) : "Level"}
                  </T>
                </Row>
                <Row style={{ gap: 4, flexWrap: "wrap" }}>
                  <T size={12} color={c.sub}>
                    {clock(s.before)} → {clock(s.now)} · {s.earlier} →{" "}
                    {s.recent} runs
                  </T>
                  {s.consistent && (
                    <T size={12} weight="semi" color={color}>
                      {s.repeats} of {s.recent} {faster ? "faster" : "slower"}
                    </T>
                  )}
                </Row>
              </View>
            );
          })}
          {!repeated.length && (
            <T color={c.sub} size={13}>
              No consistent gains or losses yet.
            </T>
          )}
          {expandable && (
            <Action
              kind="plain"
              label={
                all ? "Show fewer sections" : `All ${sections.length} sections`
              }
              press={() => showAll(!all)}
            />
          )}
        </>
      )}
    </Card>
  );
}

function Method({ reference }: { reference: Run }) {
  const c = useTheme();
  const [open, toggle] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <Action
        kind="plain"
        label={open ? "Hide calculation details" : "How trends are calculated"}
        press={() => toggle(!open)}
      />
      {open && (
        <>
          <T color={c.sub}>
            Recent means the latest half of your runs, up to five. The rest are
            earlier. Consistency uses the median absolute difference from each
            period’s median time.
          </T>
          <T color={c.sub}>
            Paces use elapsed time along the same {km(reference.distance)} km
            route. We align each run to your first attempt and skip sections
            with GPS gaps.
          </T>
          <T color={c.sub}>
            Heart rate uses the watch average or a time-weighted trace with at
            least 80% coverage. We compare whole runs in a shared range of up to
            4 bpm or 10s/km, with at least three runs per period.
          </T>
          <T color={c.sub}>
            A consistent section changes by at least 2 seconds in the median and
            in at least two thirds of recent runs against the earlier median.
          </T>
        </>
      )}
    </View>
  );
}

export function CourseTrends({ runs }: { runs: Run[] }) {
  const c = useTheme();
  const periods = useMemo(() => finishTrends(runs), [runs]);
  const attempts = useCourseMeasurements(
    periods?.spread ? runs : undefined,
    measureAttempt,
  );
  const data = useMemo(
    () => (periods && attempts ? courseTrends(periods, attempts) : undefined),
    [periods, attempts],
  );
  return (
    <>
      {periods && <Finish periods={periods} />}
      {!periods?.spread ? (
        <Card style={{ gap: 6 }}>
          <T display size={19}>
            {count(runs.length, "run")} on this course
          </T>
          <T color={c.sub}>
            Add {6 - runs.length} more {runs.length === 5 ? "run" : "runs"} to
            compare consistency, pacing and heart rate across two groups of at
            least 3.
          </T>
        </Card>
      ) : !data ? (
        <T color={c.sub}>Aligning runs…</T>
      ) : (
        <>
          <T color={c.sub} size={13}>
            Earlier → recent · Medians for comparable runs
          </T>
          <Effort data={data} />
          <Card style={{ gap: 14 }}>
            <T display size={19}>
              Pace by half
            </T>
            {data.halves ? (
              <>
                <Comparison label="First half" data={data.halves.first} />
                <Comparison label="Second half" data={data.halves.second} />
                <Balance data={data.halves.balance} />
              </>
            ) : (
              <T color={c.sub}>
                Each period needs 3 runs with complete GPS coverage.
              </T>
            )}
          </Card>
          <Sections sections={data.sections} />
          <Method reference={periods.earlier[0]} />
        </>
      )}
    </>
  );
}
