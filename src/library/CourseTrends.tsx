import { useUnits } from "../ui/Appearance";
import { useMemo, useState } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import {
  ChevronDown,
  ChevronUp,
  Timer,
  HeartPulse,
  Footprints,
  Activity,
} from "lucide-react-native";
import { duration } from "../engine/analysis";
import { clock } from "../engine/clock";
import type { Run } from "../engine/recording";
import { Action, Card, Row, T, useTheme } from "../ui/theme";
import { count, date } from "./runLabel";
import {
  courseTrends,
  finishTrends,
  measureAttempt,
  trendHighlights,
  type Change,
  type Periods,
  type Topic,
  type Trends,
} from "./trends";
import { useCourseMeasurements } from "./useRecordedSections";

const bpm = (n: number) => n + " bpm";

const times = (delta: number, unit = "") =>
  delta === 0
    ? "Unchanged"
    : duration(delta) + unit + (delta < 0 ? " faster" : " slower");
const samples = (data: Change) =>
  count(data.earlier, "earlier run") +
  " and " +
  count(data.recent, "recent run");

function periodDates(runs: Run[]) {
  const start = date(runs[0]),
    end = date(runs.at(-1)!);
  return start === end ? start : start + " – " + end;
}

function FinishDetails({ periods }: { periods: Periods }) {
  const c = useTheme();
  return (
    <>
      {[periods.earlier, periods.recent].map((runs, i) => (
        <Row key={i} style={{ gap: 12 }}>
          <View style={{ flex: 1, gap: 3 }}>
            <T weight="semi">
              {i ? "Recent" : "Earlier"} · {count(runs.length, "run")}
            </T>
            <T size={13} color={c.sub}>
              {periodDates(runs)}
            </T>
          </View>
          <T display size={20}>
            {clock(i ? periods.finish.now : periods.finish.before)}
          </T>
        </Row>
      ))}
    </>
  );
}

function EffortDetails({ data }: { data: Trends }) {
  const u = useUnits();
  const c = useTheme();
  return (
    <>
      {(["hrAtPace", "paceAtHr"] as const).map((key) => {
        const match = data[key];
        if (!match) return null;
        const rate = key === "hrAtPace";
        const pace = (n: number) => clock(u.pace(n)) + u.per;
        const unit = rate ? (n: number) => clock(u.pace(n)) : String;
        const format = rate ? bpm : pace;
        const range =
          unit(match.low) +
          (match.low === match.high ? "" : "–" + unit(match.high)) +
          (rate ? u.per : " bpm");
        return (
          <View key={key} accessible style={{ gap: 4 }}>
            <T weight="semi">At {range}</T>
            <T display size={19}>
              {format(match.before)} → {format(match.now)}
            </T>
            <T size={13} color={c.sub}>
              {samples(match)}
            </T>
          </View>
        );
      })}
    </>
  );
}

function SectionChart({
  sections,
  recent,
}: {
  sections: Trends["sections"];
  recent: number;
}) {
  const u = useUnits();
  const c = useTheme();
  const [all, setAll] = useState(false);
  const [selected, select] = useState<number>();
  if (!sections.length) return null;
  const scale = Math.max(1, ...sections.map((s) => Math.abs(s.delta)));
  const repeated = sections.filter((s) => s.consistent);
  const preview = (repeated.length ? repeated : sections).slice(0, 6);
  const visible = all || sections.length <= 6 ? sections : preview;
  return (
    <View>
      <T weight="semi" style={{ marginBottom: 6 }}>
        Time by section
      </T>
      {visible.map((s) => {
        const open = selected === s.from;
        const faster = s.delta < 0,
          color = faster ? c.you : c.sub;
        const label = u.range(s, 2);
        return (
          <View key={s.from}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={label + ", " + times(s.delta)}
              accessibilityState={{ expanded: open }}
              onPress={() => select(open ? undefined : s.from)}
            >
              <Row style={{ minHeight: 44, gap: 8 }}>
                <T size={14} style={{ width: "31%" }}>
                  {label}
                </T>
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
                  {!!s.delta && (
                    <View
                      style={{
                        position: "absolute",
                        ...(faster ? { right: "50%" } : { left: "50%" }),
                        width: `${(Math.abs(s.delta) * 50) / scale}%`,
                        height: 9,
                        minWidth: 2,
                        borderRadius: 3,
                        backgroundColor: color,
                      }}
                    />
                  )}
                </View>
                <T
                  display
                  size={15}
                  color={faster ? c.you : c.ink}
                  style={{ width: "35%", textAlign: "right" }}
                >
                  {s.delta ? times(s.delta) : "Level"}
                </T>
              </Row>
            </Pressable>
            {open && (
              <View style={{ gap: 4, paddingBottom: 10 }}>
                <T weight="semi">
                  {clock(s.before)} → {clock(s.now)}
                </T>
                <T color={c.sub}>{samples(s)}</T>
                {s.consistent && (
                  <T>
                    {s.repeats} of {s.recent} recent runs were{" "}
                    {faster ? "faster" : "slower"}.
                  </T>
                )}
              </View>
            )}
          </View>
        );
      })}
      <T color={c.sub} size={13}>
        {!repeated.length
          ? "No consistent changes yet."
          : repeated.length === sections.filter((s) => s.delta !== 0).length &&
              repeated.every((s) => s.repeats === recent)
            ? `These changes repeated on all ${recent} recent runs.`
            : count(repeated.length, "section") + " with a consistent change."}
      </T>
      {sections.length > 6 && (
        <Action
          kind="plain"
          label={
            all ? "Show fewer sections" : `All ${sections.length} sections`
          }
          press={() => setAll(!all)}
        />
      )}
    </View>
  );
}

function PacingDetails({ data, recent }: { data: Trends; recent: number }) {
  const u = useUnits();
  const c = useTheme();
  const { halves } = data;
  return (
    <>
      {halves && (
        <>
          <Row style={{ flexWrap: "wrap", gap: 4 }}>
            <T>First half</T>
            <T display size={16}>
              {times(u.pace(halves.first.delta), u.per)}
            </T>
          </Row>
          <Row style={{ flexWrap: "wrap", gap: 4 }}>
            <T>Second half</T>
            <T display size={16}>
              {times(u.pace(halves.second.delta), u.per)}
            </T>
          </Row>
          <T color={c.sub} size={13}>
            {samples(halves.first)}
          </T>
        </>
      )}
      <SectionChart sections={data.sections} recent={recent} />
    </>
  );
}

function Method({ periods, data }: { periods: Periods; data: Trends }) {
  const u = useUnits();
  const c = useTheme();
  const [open, toggle] = useState(false);
  return (
    <View style={{ gap: 10 }}>
      <Action
        kind="plain"
        label={open ? "Hide calculation details" : "How trends are calculated"}
        press={() => toggle(!open)}
      />
      {open && (
        <>
          <T color={c.sub}>
            We compare the latest half of your runs (up to five) with all
            earlier runs. Typical values are medians. Consistency measures the
            typical gap from each group’s median finish.
          </T>
          <T color={c.sub}>
            Paces use elapsed time on the same{" "}
            {u.distance(periods.earlier[0].distance)} route. Sections with GPS
            gaps are excluded. A consistent change is at least 2 seconds in the
            median and in two thirds of recent runs.
          </T>
          <T color={c.sub}>
            Heart rate needs 80% coverage and complete GPS. We match at least 3
            runs per group within 4 bpm or {Math.round(u.pace(10))}s{u.per}.
          </T>
          {(!data.hrAtPace || !data.paceAtHr) && (
            <T color={c.sub}>
              Enough heart rate coverage on {data.coverage.earlier} earlier and{" "}
              {data.coverage.recent} recent runs. Comparisons without enough
              matches stay hidden.
            </T>
          )}
        </>
      )}
    </View>
  );
}

function Overview({ periods, data }: { periods: Periods; data?: Trends }) {
  const u = useUnits();
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const [open, setOpen] = useState<Topic>();
  const { lead, rows, effort } = trendHighlights(periods, data);
  const { finish, spread } = periods;
  const match = data?.[effort];
  const rate = effort === "hrAtPace";
  const balance = data?.halves?.balance.now;
  const items = {
    finish: {
      title: "Finish time",
      icon: Timer,
      result: times(finish.delta),
      caption:
        finish.delta === 0
          ? clock(finish.now) + " in both groups"
          : clock(finish.before) + " → " + clock(finish.now),
      positive: finish.delta <= -5,
    },
    effort: {
      title: rate ? "Heart rate" : "Pace",
      icon: HeartPulse,
      result:
        !match || !match.delta
          ? "Unchanged"
          : rate
            ? Math.abs(match.delta) +
              " bpm " +
              (match.delta < 0 ? "lower" : "higher")
            : times(u.pace(match.delta), u.per),
      caption: rate ? "At a similar pace" : "At a similar heart rate",
      positive: true,
    },
    pacing: {
      title: "Pacing",
      icon: Footprints,
      result:
        balance == null
          ? "View sections"
          : Math.abs(balance) < 3
            ? "Even halves"
            : balance < 0
              ? "Faster second half"
              : "Faster first half",
      caption: "",
      positive: false,
    },
    consistency: {
      title: "Consistency",
      icon: Activity,
      result:
        !spread || !spread.delta
          ? "Unchanged"
          : spread.delta < 0
            ? lead === "consistency"
              ? "More consistent"
              : "Improved"
            : "More variable",
      caption: spread
        ? duration(spread.now) +
          " typical variation, down from " +
          duration(spread.before)
        : "",
      positive: true,
    },
  };
  function item(topic: Topic) {
    const hero = topic === lead,
      expanded = topic === open;
    const { title, result, icon: Icon, caption, positive } = items[topic];
    const Chevron = expanded ? ChevronUp : ChevronDown;
    return (
      <View key={topic}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={[title, result, hero ? caption : ""]
            .filter(Boolean)
            .join(", ")}
          onPress={() => setOpen(expanded ? undefined : topic)}
          style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}
        >
          {hero ? (
            <View style={{ gap: 8, paddingVertical: 4 }}>
              <Row style={{ gap: 8 }}>
                <Icon size={19} color={c.sub} />
                <T size={16} weight="semi" style={{ flex: 1 }}>
                  {title}
                </T>
                <Chevron size={20} color={c.sub} />
              </Row>
              <T
                display
                size={width / fontScale < 360 ? 32 : 38}
                color={positive ? c.you : c.ink}
              >
                {result}
              </T>
              <T size={16} color={c.sub}>
                {caption}
              </T>
            </View>
          ) : (
            <Row style={{ minHeight: 62, paddingVertical: 12, gap: 8 }}>
              <Row style={{ flex: 1, gap: 5, flexWrap: "wrap" }}>
                <T size={16} color={c.sub}>
                  {title}
                </T>
                <T size={16} weight="semi">
                  {result}
                </T>
              </Row>
              <Chevron size={19} color={c.sub} />
            </Row>
          )}
        </Pressable>
        {expanded && (
          <View
            style={{
              gap: 14,
              paddingTop: hero ? 14 : 0,
              paddingBottom: hero ? 4 : 16,
            }}
          >
            {topic === "finish" && <FinishDetails periods={periods} />}
            {topic === "effort" && data && <EffortDetails data={data} />}
            {topic === "pacing" && data && (
              <PacingDetails data={data} recent={finish.recent} />
            )}
            {topic === "consistency" && spread && (
              <T size={16}>
                Your finishes were typically within {duration(spread.now)} of
                your usual time, compared with {duration(spread.before)}{" "}
                earlier.
              </T>
            )}
          </View>
        )}
      </View>
    );
  }
  return (
    <>
      <T size={15} color={c.sub}>
        {finish.recent === 1 ? "Latest run" : "Last " + finish.recent + " runs"}{" "}
        vs {count(finish.earlier, "earlier run")}
      </T>
      <Card>{item(lead)}</Card>
      {!!rows.length && (
        <Card style={{ paddingVertical: 0 }}>
          {rows.map((topic, i) => (
            <View
              key={topic}
              style={{ borderTopWidth: i ? 1 : 0, borderColor: c.line }}
            >
              {item(topic)}
            </View>
          ))}
        </Card>
      )}
      {data && <Method periods={periods} data={data} />}
    </>
  );
}

export function CourseTrends({ runs }: { runs: Run[] }) {
  const c = useTheme();
  const periods = useMemo(() => finishTrends(runs), [runs]);
  const { value: attempts, failure } = useCourseMeasurements(
    periods?.spread ? runs : undefined,
    measureAttempt,
  );
  const data = useMemo(
    () => (periods && attempts ? courseTrends(periods, attempts) : undefined),
    [periods, attempts],
  );
  if (failure) return <T color={c.sub}>Couldn’t calculate course trends.</T>;
  if (periods?.spread && !data) return <T color={c.sub}>Aligning runs…</T>;
  return (
    <>
      {periods && <Overview periods={periods} data={data} />}
      {!periods?.spread && (
        <Card style={{ gap: 6 }}>
          {!periods && (
            <T display size={22}>
              First run · {clock(runs[0].duration)}
            </T>
          )}
          <T color={c.sub} size={16}>
            {count(6 - runs.length, "more run")} until you can compare trends.
          </T>
        </Card>
      )}
    </>
  );
}
