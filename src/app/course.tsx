import {
  ReturnToLibrary,
  ScreenHeader,
  useScreenLayout,
} from "../ui/ScreenHeader";
import { useMemo, useState } from "react";
import { router } from "expo-router";
import { ScrollView, TextInput, View } from "react-native";
import { Screen } from "../ui/Screen";
import { Pencil, Play } from "lucide-react-native";
import {
  useLibrary,
  useResults,
  useSelectedCourse,
  useSessionNavigation,
} from "../library/session";
import { statistics } from "../library/history";
import { clock } from "../engine/clock";
import type { Run } from "../engine/recording";

import { useAppearance } from "../ui/Appearance";
import { suggestions, preferredGhost } from "../library/catalog";
import { confirm } from "../ui/haptics";
import { Reveal, Swap } from "../ui/motion";
import {
  Action,
  Card,
  IconButton,
  Metric,
  Loading,
  Row,
  Segmented,
  T,
  useTheme,
} from "../ui/theme";
import { Activities } from "../library/Activities";
import { BestSplits, Progression } from "../library/HistoryCharts";
import { TargetPlanner } from "../target/TargetPlanner";
import { CourseTrends } from "../library/CourseTrends";

export default function CourseHistory() {
  const layout = useScreenLayout();
  const c = useTheme();
  const { prefs } = useAppearance();
  const { groups, busy, editCourse, runs } = useLibrary();
  const { message } = useResults();
  const { start } = useSessionNavigation();
  const { courseId, showTarget } = useSelectedCourse();
  const group = groups.find((g) => g.id === courseId);
  const stats = useMemo(
    () => (group ? statistics(group.runs) : undefined),
    [group],
  );
  const [editing, edit] = useState(false),
    [name, setName] = useState(""),
    [error, setError] = useState("");
  const [swiped, swipe] = useState<Run>();
  const [tab, setTab] = useState<"history" | "trends" | "target">(
    showTarget ? "target" : "history",
  );
  if (!group || !stats) return busy ? <Loading /> : <ReturnToLibrary />;
  const save = async (value: string) => {
    if (busy) return;
    if (await editCourse(group.id, { name: value })) {
      confirm();
      edit(false);
      setError("");
    } else
      setError(
        "Couldn’t save the course name. Check device storage and try again.",
      );
  };
  const { fastest, previous } = suggestions(stats.latest, group.runs);
  const { ghost: other, usePrevious: prefer } = preferredGhost(
    prefs.ghost,
    previous,
    fastest,
  );
  const replayLabel = prefer
    ? "Replay latest vs previous"
    : other && Math.round(other.duration) === stats.best
      ? "Replay latest vs PB"
      : "Replay latest vs next best";
  return (
    <Screen>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        onScrollBeginDrag={() => swipe(undefined)}
        contentContainerStyle={{ ...layout, gap: 16 }}
      >
        {!!message && <T color={c.warning}>{message}</T>}
        <ScreenHeader
          title={group.name}
          backLabel="Back to library"
          action={
            <IconButton
              label="Rename course"
              icon={Pencil}
              press={() => {
                setName(group.name);
                edit(true);
                setError("");
              }}
            />
          }
        />
        {editing && (
          <Reveal>
            <Card style={{ gap: 12 }}>
              <T weight="semi">Course name</T>
              <TextInput
                keyboardAppearance={c.dark ? "dark" : "light"}
                selectionColor={c.you}
                accessibilityLabel="Course name"
                autoFocus
                value={name}
                onChangeText={setName}
                maxLength={40}
                returnKeyType="done"
                onSubmitEditing={() => void save(name)}
                style={{
                  color: c.ink,
                  fontFamily: c.body,
                  fontSize: 18,
                  borderWidth: 1,
                  borderColor: c.sub,
                  borderRadius: 14,
                  padding: 12,
                }}
              />
              {!!error && <T color={c.warning}>{error}</T>}
              <Row
                style={{
                  gap: 8,
                  flexWrap: "wrap",
                  justifyContent: "flex-start",
                }}
              >
                <Action
                  kind="primary"
                  label="Save course name"
                  text={busy ? "Saving…" : "Save"}
                  press={() => void save(name)}
                  style={{ paddingHorizontal: 24 }}
                />
                <Action
                  kind="plain"
                  label="Cancel rename"
                  text="Cancel"
                  press={() => edit(false)}
                />
                <Action
                  kind="plain"
                  label="Use default course name"
                  text="Use default"
                  press={() => void save("")}
                />
              </Row>
            </Card>
          </Reveal>
        )}
        <Segmented
          role="tab"
          value={tab}
          options={[
            { value: "history", text: "History" },
            { value: "trends", text: "Trends" },
            { value: "target", text: "Target time" },
          ]}
          change={(value) => {
            swipe(undefined);
            setTab(value);
          }}
        />
        <Swap id={tab} style={{ gap: 16 }}>
          {tab === "target" ? (
            <TargetPlanner key={group.id} id={group.id} runs={group.runs} />
          ) : tab === "trends" ? (
            <CourseTrends runs={group.runs} />
          ) : (
            <>
              <Card style={{ gap: 14 }}>
                <Row style={{ gap: 8, alignItems: "flex-end" }}>
                  {(other
                    ? [
                        ["Personal best", clock(stats.best)],
                        ["Average", clock(stats.average)],
                        ["Latest", clock(stats.latest.duration)],
                      ]
                    : [["First attempt", clock(stats.latest.duration)]]
                  ).map(([label, value]) => (
                    <Metric
                      key={label}
                      label={label}
                      value={value}
                      color={label === "Personal best" ? c.you : c.ink}
                    />
                  ))}
                </Row>
                {other && (
                  <T color={c.sub} size={13}>
                    Latest is {stats.tied(stats.latest) ? "tied " : ""}#
                    {stats.rank(stats.latest)} of {group.runs.length}
                  </T>
                )}
              </Card>
              {other && (
                <Action
                  kind="primary"
                  label={replayLabel}
                  icon={Play}
                  press={() => start(stats.latest, other)}
                />
              )}
              {group.runs.length > 1 ? (
                <Progression runs={group.runs} />
              ) : (
                <Action
                  label="Import another attempt"
                  text="Import another run"
                  press={() => router.push("/import")}
                />
              )}
              <BestSplits runs={group.runs} />
              <View>
                <T display size={20}>
                  Attempts
                </T>
                <Activities
                  runs={runs}
                  onlyCourse={group.id}
                  start={start}
                  busy={busy}
                  swiped={swiped}
                  swipe={swipe}
                />
              </View>
            </>
          )}
        </Swap>
      </ScrollView>
    </Screen>
  );
}
