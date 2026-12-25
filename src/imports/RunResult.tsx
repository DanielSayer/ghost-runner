import { useUnits } from "../ui/Appearance";
import { router } from "expo-router";
import { useMemo } from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { clock } from "../engine/clock";
import { identity } from "../engine/recording";
import { date, runLabel } from "../library/runLabel";
import { CourseComparisons } from "../summary/CourseResultPanel";
import { courseResult } from "../summary/courseResult";
import { paceOf } from "../summary/summary";
import { Action, T, useTheme } from "../ui/theme";
import { FinishRoute } from "./FinishRoute";
import type { ImportResult } from "./results";

function headline(
  updated: boolean,
  result: ReturnType<typeof courseResult>,
  count: number,
) {
  if (updated) return "Run updated";
  if (result.badge === "New PB")
    return result.rank === 1 ? "New course PB!" : "A PB at the time!";
  if (result.badge === "Matched PB") return "You matched your PB!";
  return count === 1 ? "First run here!" : "Nice work!";
}

export function RunResult({
  page,
  width,
}: {
  page: ImportResult;
  width: number;
}) {
  const { run, course, updated } = page;
  const u = useUnits();
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
  const result = useMemo(() => courseResult(run, course.runs), [run, course]);
  const { rank, tied } = result;
  const count = course.runs.length;
  const name = runLabel(run);
  const when = date(run);
  const distance = u.distance(run.distance);
  const narrow = width / fontScale < 360;
  return (
    <ScrollView
      style={{ flex: 1 }}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ flexGrow: 1, paddingBottom: 16 }}
    >
      <View
        style={{ width: "100%", aspectRatio: 360 / 154, overflow: "hidden" }}
      >
        <FinishRoute run={run} />
      </View>
      <View
        style={{
          paddingHorizontal: narrow ? 14 : 22,
          flexGrow: 1,
          gap: narrow ? 14 : 22,
        }}
      >
        <View
          style={{
            gap: 5,
            alignItems: "center",
            flexGrow: 1,
            justifyContent: "center",
          }}
        >
          <T display size={narrow ? 26 : 32} style={{ textAlign: "center" }}>
            {headline(updated, result, count)}
          </T>
          <T size={15} color={c.sub} style={{ textAlign: "center" }}>
            {course.named || name === when ? course.name : name} · {when}
          </T>
          <T
            display
            fit
            size={narrow ? 62 : 80}
            color={c.you}
            style={{ textAlign: "center", width: "100%" }}
          >
            {clock(run.duration)}
          </T>
          <T size={17} weight="semi">
            {distance} · {clock(u.pace(paceOf(run.duration, run.distance)))}{" "}
            {u.per}
          </T>
          {count > 1 && (
            <T color={c.sub} style={{ textAlign: "center" }}>
              {tied ? "Tied " : ""}#{rank} of {count} runs on this course
            </T>
          )}
        </View>
        <CourseComparisons run={run} result={result} />
        {!result.comparisons.length && (
          <T
            size={16}
            style={{
              textAlign: "center",
              lineHeight: 23,
              paddingHorizontal: 12,
            }}
          >
            {count === 1
              ? "You’ve set your first time on this course. Run it again to race your " +
                clock(run.duration) +
                " ghost."
              : "This was your first recorded run on this course. It set the time to beat."}
          </T>
        )}
        <View style={{ flexGrow: 1, justifyContent: "flex-end" }}>
          <Action
            kind="primary"
            label="View run summary"
            press={() =>
              router.push({
                pathname: "/summary",
                params: { id: identity(run) },
              })
            }
          />
        </View>
      </View>
    </ScrollView>
  );
}
