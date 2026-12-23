import { useMemo } from "react";
import { View } from "react-native";
import { Run, clock } from "../engine/race";
import { duration } from "../engine/analysis";
import { useSession } from "../library/session";
import { Action, Row, T, useTheme } from "../ui/theme";
import { courseResult } from "./courseResult";

export function CourseResult({ run }: { run: Run }) {
  const { groups, start } = useSession();
  const c = useTheme();
  const attempts = groups.find((g) => g.runs.includes(run))?.runs;
  const result = useMemo(
    () => attempts && courseResult(run, attempts),
    [run, attempts],
  );
  if (!result || !attempts || attempts.length < 2) return null;
  const { badge, rank, tied, comparisons, insights } = result;
  return (
    <View style={{ gap: 10 }}>
      <T display size={18}>
        {clock(run.duration)} · {tied ? "Tied " : ""}#{rank} of{" "}
        {attempts.length} on course
      </T>
      {!!badge && (
        <T weight="semi" color={c.you}>
          {badge}
        </T>
      )}
      {comparisons.map(({ label, ghost, difference }) => (
        <Row key={label} style={{ gap: 8 }}>
          <View style={{ flex: 1 }}>
            <T size={13} color={c.sub}>
              {label} · {clock(ghost.duration)}
            </T>
            <T weight="semi">
              {difference === 0
                ? "Same time"
                : duration(difference) +
                  (difference < 0 ? " faster" : " slower")}
            </T>
          </View>
          <Action
            label={"Replay against " + label.toLowerCase()}
            text="Replay"
            kind="ghost"
            press={() => start(run, ghost)}
          />
        </Row>
      ))}
      {!!insights.length && (
        <T size={14}>
          {"Vs previous · " +
            insights
              .map(
                ({ gain, where }) =>
                  (gain > 0 ? "gained " : "lost ") +
                  duration(gain) +
                  " in " +
                  where,
              )
              .join(", ")}
        </T>
      )}
    </View>
  );
}
