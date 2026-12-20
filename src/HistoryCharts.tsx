import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import Svg, { Circle, Line, Polyline, Text as SvgText } from "react-native-svg";
import { Run, clock } from "./race";
import { recordedSplits, statistics } from "./history";
import { date } from "./runLabel";
import { Row, T, useTheme } from "./theme";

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
      <T display size={26}>
        Finish progression
      </T>
      <T color={c.sub} size={12}>
        Faster ↑ · Recorded finish times · Tap a point
      </T>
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
          height={166}
          viewBox="0 0 320 166"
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
      <T color={c.you} size={13}>
        {label}
        {run === data.latest ? " · Latest" : ""}
        {Math.round(run.duration) === low ? " · PB" : ""}
      </T>
    </View>
  );
}

export function BestSplits({ runs }: { runs: Run[] }) {
  const c = useTheme();
  // Oldest saved trace defines a shared route, including the final remainder.
  const reference = useMemo(
    () => [...runs].sort((a, b) => a.start - b.start)[0],
    [runs],
  );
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
        {runs.length === 1 ? "Recorded splits" : "Fastest recorded splits"}
      </T>
      <T size={12} color={c.sub}>
        Same GPS sections for every attempt. Final remainder included. Splits
        with GPS gaps over 10s are excluded from bests.
      </T>
      {!rows ? (
        <T color={c.sub}>Calculating recorded splits…</T>
      ) : (
        rows[0].map((section, i) => {
          const eligible = rows.map((r) => r[i]).filter((s) => s && !s.gap);
          const best = eligible.length
            ? Math.min(...eligible.map((s) => s.seconds))
            : undefined;
          const owners = eligible.filter((s) => s.seconds === best);
          return (
            <View
              key={i}
              style={{
                borderTopWidth: 1,
                borderColor: c.line,
                paddingTop: 10,
                gap: 4,
              }}
            >
              <Row style={{ gap: 12, flexWrap: "wrap" }}>
                <T>
                  {(section.from / 1000).toFixed(0)}–
                  {(section.to / 1000).toFixed(2)} km
                </T>
                <T display color={c.you} size={26}>
                  {best === undefined ? "—" : clock(best)}
                </T>
              </Row>
              <T color={c.sub} size={12}>
                {owners.length
                  ? `${date(owners[0].run)}${owners.length > 1 ? ` · Tied across ${owners.length} attempts` : ""}`
                  : "No gap-free recording for this section"}
              </T>
            </View>
          );
        })
      )}
      <T size={11} color={c.sub}>
        Each section may come from a different attempt.
      </T>
    </View>
  );
}
