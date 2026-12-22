import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import Svg, { Circle, Line, Polyline, Text as SvgText } from "react-native-svg";
import { Run, clock } from "./race";
import { recordedSplits, statistics } from "./history";
import {
  bestSections,
  courseReference,
  theoreticalBest,
  sectionClocks,
} from "./theoretical";
import { useSession } from "./session";
import { date } from "./runLabel";
import { Row, T, Button, useTheme } from "./theme";

export function Progression({ runs }: { runs: Run[] }) {
  const c = useTheme();
  const data = useMemo(() => statistics(runs), [runs]);
  const [selected, select] = useState(runs.length - 1);
  const [width, measure] = useState(300);
  const index = Math.min(selected, runs.length - 1),
    run = data.chronological[index];
  const low = data.best,
    high = Math.max(...runs.map((r) => Math.round(r.duration)));
  const first = data.chronological[0].start,
    last = data.latest.start;
  const x = (r: Run, i: number) =>
    54 +
    (last === first
      ? i / Math.max(1, runs.length - 1)
      : (r.start - first) / (last - first)) *
      250;
  const y = (r: Run) =>
    24 + ((Math.round(r.duration) - low) / Math.max(1, high - low)) * 108;
  const label = `${date(run)}, ${clock(run.duration)}, ${data.tied(run) ? "tied " : ""}rank ${data.rank(run)} of ${runs.length}`;
  return (
    <View style={{ gap: 10 }}>
      <Row style={{ flexWrap: "wrap", gap: 6 }}>
        <T display size={26}>
          Finish times
        </T>
        {run !== data.latest && (
          <T size={13} color={c.you}>
            {date(run)} · {clock(run.duration)}
          </T>
        )}
      </Row>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Finish progression over time"
        accessibilityValue={{ text: label }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) =>
          select((i) =>
            Math.max(
              0,
              Math.min(
                runs.length - 1,
                i + (e.nativeEvent.actionName === "increment" ? 1 : -1),
              ),
            ),
          )
        }
        onLayout={(e) => measure(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderRelease={(e) => {
          const at = (e.nativeEvent.locationX / width) * 320;
          select(
            data.chronological.reduce(
              (best, r, i) =>
                Math.abs(x(r, i) - at) <
                Math.abs(x(data.chronological[best], best) - at)
                  ? i
                  : best,
              0,
            ),
          );
        }}
      >
        <Svg
          width="100%"
          height={132}
          viewBox="0 6 320 144"
          preserveAspectRatio="none"
        >
          {[24, 132].map((v, i) => (
            <Line
              key={v}
              x1={54}
              x2={310}
              y1={v}
              y2={v}
              stroke={c.line}
              strokeDasharray="4 4"
            />
          ))}
          <SvgText x={0} y={28} fill={c.sub} fontSize={12}>
            {clock(low)}
          </SvgText>
          {high !== low && (
            <SvgText x={0} y={136} fill={c.sub} fontSize={12}>
              {clock(high)}
            </SvgText>
          )}
          <Polyline
            points={data.chronological
              .map((r, i) => `${x(r, i)},${y(r)}`)
              .join(" ")}
            fill="none"
            stroke={c.ghost}
            strokeWidth={2}
          />
          {data.chronological.map((r, i) => (
            <Circle
              key={i}
              cx={x(r, i)}
              cy={y(r)}
              r={i === index ? 6 : 4}
              fill={i === index ? c.you : c.ghost}
              stroke={Math.round(r.duration) === low ? c.you : c.panel}
              strokeWidth={2}
            />
          ))}
        </Svg>
      </View>
      <Row style={{ gap: 8, flexWrap: "wrap" }}>
        <T color={c.sub} size={11}>
          {date(data.chronological[0])}
        </T>
        <T color={c.sub} size={11}>
          {date(data.latest)}
        </T>
      </Row>
    </View>
  );
}

export function BestSplits({ runs }: { runs: Run[] }) {
  const c = useTheme();
  const { start } = useSession();
  // Oldest saved trace defines a shared route, including the final remainder.
  const reference = useMemo(() => courseReference(runs), [runs]);
  const [loaded, setLoaded] = useState<{
    runs: Run[];
    rows: ReturnType<typeof recordedSplits>[];
  }>();
  useEffect(() => {
    let cancelled = false,
      frame: number;
    const rows: ReturnType<typeof recordedSplits>[] = [];
    let i = 0;
    function step() {
      if (cancelled) return;
      rows.push(recordedSplits(reference, runs[i++]));
      if (i < runs.length) frame = requestAnimationFrame(step);
      else setLoaded({ runs, rows });
    }
    frame = requestAnimationFrame(step);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [reference, runs]);
  const rows = loaded?.runs === runs ? loaded.rows : undefined;
  const result = useMemo(
    () => (rows ? theoreticalBest(runs) : undefined),
    [rows, runs],
  );
  const sections = rows ? bestSections(rows) : [];
  const clocks = sectionClocks(sections);
  return (
    <View
      style={{
        backgroundColor: c.panel,
        borderRadius: c.radius,
        padding: 16,
        gap: 12,
      }}
    >
      <T display size={26}>
        {runs.length === 1 ? "Splits" : "Best splits"}
      </T>
      {!rows ? (
        <T color={c.sub}>Calculating recorded splits…</T>
      ) : (
        sections.map((section, i) => {
          const best = section.run ? section.seconds : undefined;
          const owners = section.ties;
          return (
            <Row
              key={i}
              style={{
                borderTopWidth: 1,
                borderColor: c.line,
                paddingTop: 10,
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <T size={13} style={{ minWidth: 82 }}>
                {section.from / 1000}–{Number((section.to / 1000).toFixed(2))}{" "}
                km
              </T>
              <T
                size={12}
                style={{ flex: 1, textAlign: "center" }}
                color={c.sub}
              >
                {owners.length
                  ? date(owners[0]) + (owners.length > 1 ? " · Tied" : "")
                  : "GPS gap"}
              </T>
              <T
                display
                size={24}
                style={{ minWidth: 60, textAlign: "right" }}
                color={c.you}
              >
                {best === undefined ? "—" : clock(clocks[i])}
              </T>
            </Row>
          );
        })
      )}
      {result?.ghost ? (
        <View
          style={{
            borderTopWidth: 1,
            borderColor: c.line,
            paddingTop: 14,
            gap: 10,
          }}
        >
          <Row style={{ flexWrap: "wrap", gap: 8 }}>
            <T display size={26}>
              Theoretical best
            </T>
            <T display size={32} color={c.ghost}>
              {clock(result.ghost.duration)}
            </T>
          </Row>
          <T size={12} color={c.sub}>
            Fastest recorded sections combined. Not a recorded run or
            prediction.
          </T>
          {result.ghost.duration >
            Math.min(...runs.map((r) => r.duration)) + 0.5 && (
            <T size={12} color={c.sub}>
              Some PB sections have insufficient GPS coverage. This uses the
              fastest eligible sections.
            </T>
          )}
          <Button
            label="Replay latest vs theoretical best"
            press={() => start(statistics(runs).latest, result.ghost!)}
            style={{ backgroundColor: c.line, borderRadius: 14, minHeight: 52 }}
          >
            <T color={c.ghost} style={{ textAlign: "center" }}>
              Replay latest vs theoretical best
            </T>
          </Button>
          <T size={12} color={c.sub}>
            Or choose Race on an attempt below.
          </T>
        </View>
      ) : result?.reason ? (
        <T size={12} color={c.sub}>
          {result.reason}
        </T>
      ) : null}
      {rows?.some((row) => row.some((split) => split.gap)) && (
        <T size={12} color={c.sub}>
          GPS gaps or incomplete coverage excluded.
        </T>
      )}
    </View>
  );
}
