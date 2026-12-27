import { useMemo } from "react";
import { View, useWindowDimensions } from "react-native";
import type { Run } from "../engine/recording";
import { clock } from "../engine/clock";
import { duration } from "../engine/analysis";
import { useLibrary, useSessionNavigation } from "../library/session";
import { Action, Card, Row, T, useTheme } from "../ui/theme";
import { date } from "../library/runLabel";
import { courseResult } from "./courseResult";

type Result = ReturnType<typeof courseResult>;

function comparisonText({
  baseline,
  difference,
}: Result["comparisons"][number]) {
  if (baseline === "previous") {
    if (!difference) return "Matched your last run";
    return (
      duration(difference) +
      (difference < 0 ? " faster" : " slower") +
      " than last\u00a0time"
    );
  }
  if (!difference) return "Matched your PB";
  return difference < 0
    ? "Beat your PB by " + duration(difference)
    : duration(difference) + " off your PB";
}

function insightText(insights: Result["insights"]) {
  const changes = insights.map(
    ({ gain, where }) =>
      (gain > 0 ? "gained " : "lost ") +
      duration(gain) +
      " in " +
      where.replace("km ", "km\u00a0"),
  );
  return "You " + changes.join(" and ") + ".";
}

export function CourseResult({ run }: { run: Run }) {
  const { groups } = useLibrary();
  const c = useTheme();
  const attempts = groups.find((g) => g.runs.includes(run))?.runs;
  const result = useMemo(
    () =>
      attempts && attempts.length >= 2
        ? { ...courseResult(run, attempts), count: attempts.length }
        : undefined,
    [run, attempts],
  );
  if (!result) return null;
  return (
    <View style={{ gap: 12 }}>
      <Row style={{ gap: 8, flexWrap: "wrap" }}>
        <T display size={18}>
          {result.tied ? "Tied " : ""}#{result.rank} of {result.count} on course
        </T>
        {!!result.badge && (
          <T weight="semi" color={c.you}>
            {result.badge}
          </T>
        )}
      </Row>
      <CourseComparisons run={run} result={result} />
    </View>
  );
}

export function CourseComparisons({
  run,
  result,
}: {
  run: Run;
  result: Result;
}) {
  const { start } = useSessionNavigation();
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 360;
  const space = compact ? 10 : 14;
  const { comparisons, insights } = result;
  if (!comparisons.length) return null;
  return (
    <Card style={{ gap: space, padding: compact ? 12 : 16 }}>
      {comparisons.map((comparison) => {
        const { baseline, ghost, difference } = comparison;
        const previous = baseline !== "pb";
        const reference = baseline === "both" ? "Previous run" : date(ghost);
        return (
          <View
            key={baseline}
            style={{
              gap: 8,
              ...(!previous
                ? { borderTopWidth: 1, borderColor: c.line, paddingTop: space }
                : {}),
            }}
          >
            <Row style={{ gap: 10 }}>
              <View style={{ flex: 1, gap: 3 }}>
                <T
                  display
                  size={compact ? 16 : 18}
                  color={difference < 0 ? c.you : c.ink}
                >
                  {comparisonText(comparison)}
                </T>
                <T color={c.sub} size={13}>
                  {reference} · {clock(ghost.duration)}
                </T>
              </View>
              <Action
                kind="ghost"
                text="Replay"
                label={`Replay against ${previous ? "previous run" : "prior PB"}, ${date(ghost)}`}
                press={() => start(run, ghost)}
              />
            </Row>
            {previous && insights.length > 0 && (
              <T style={{ lineHeight: 20 }}>{insightText(insights)}</T>
            )}
          </View>
        );
      })}
    </Card>
  );
}
