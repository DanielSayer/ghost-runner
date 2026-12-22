import { ScreenHeader, useScreenLayout } from "../ui/ScreenHeader";
import { useMemo, useState } from "react";
import { Redirect } from "expo-router";
import { ScrollView, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Pencil } from "lucide-react-native";
import { useSession } from "../library/session";
import { statistics } from "../library/history";
import { clock, Run } from "../engine/race";

import { suggestions } from "../library/catalog";
import { Metric, Button, Loading, Row, T, useTheme } from "../ui/theme";
import { Activities } from "../library/Activities";
import { BestSplits, Progression } from "../library/HistoryCharts";

export default function CourseHistory() {
  const layout = useScreenLayout();
  const c = useTheme();
  const { groups, courseId, busy, rename, runs, start, update, message } =
    useSession();
  const group = groups.find((g) => g.id === courseId);
  const stats = useMemo(
    () => (group ? statistics(group.runs) : undefined),
    [group],
  );
  const [editing, edit] = useState(false),
    [name, setName] = useState(""),
    [error, setError] = useState("");
  const [swiped, swipe] = useState<Run>();
  if (!group || !stats) return busy ? <Loading /> : <Redirect href="/" />;
  async function save(value: string) {
    if (busy) return;
    if (await rename(group!.id, value)) {
      edit(false);
      setError("");
    } else
      setError(
        "Couldn’t save the course name. Check device storage and try again.",
      );
  }
  const other = suggestions(stats.latest, group.runs).fastest;
  const replayLabel =
    other && Math.round(other.duration) === stats.best
      ? "Replay latest vs PB"
      : "Replay latest vs next best";
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        onScrollBeginDrag={() => swipe(undefined)}
        contentContainerStyle={{ ...layout, gap: 18 }}
      >
        {!!message && <T color={c.warning}>{message}</T>}
        <ScreenHeader
          title={group.name}
          backLabel="Back to library"
          action={
            <Button
              label="Rename course"
              style={{ marginRight: -10 }}
              press={() => {
                setName(group.name);
                edit(true);
                setError("");
              }}
            >
              <Pencil size={21} color={c.you} />
            </Button>
          }
        />
        {editing && (
          <View
            style={{
              gap: 12,
              backgroundColor: c.panel,
              padding: 16,
              borderRadius: c.radius,
            }}
          >
            <T>Course name</T>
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
                borderRadius: 10,
                padding: 12,
              }}
            />
            {!!error && <T color={c.warning}>{error}</T>}
            <Row style={{ gap: 12, flexWrap: "wrap" }}>
              <Button
                label="Save course name"
                press={() => void save(name)}
                style={{
                  backgroundColor: c.you,
                  paddingHorizontal: 20,
                  borderRadius: 12,
                  minHeight: 48,
                }}
              >
                <T color={c.onAccent}>{busy ? "Saving…" : "Save"}</T>
              </Button>
              <Button label="Cancel rename" press={() => edit(false)}>
                <T>Cancel</T>
              </Button>
              <Button
                label="Use default course name"
                press={() => void save("")}
              >
                <T color={c.sub}>Use default</T>
              </Button>
            </Row>
          </View>
        )}
        <View
          style={{
            backgroundColor: c.panel,
            borderRadius: c.radius,
            padding: 16,
            gap: 16,
          }}
        >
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
              Latest · {stats.tied(stats.latest) ? "Tied " : ""}#
              {stats.rank(stats.latest)} of {group.runs.length}
            </T>
          )}
        </View>
        {other && (
          <Button
            label={replayLabel}
            press={() => start(stats.latest, other)}
            style={{ backgroundColor: c.you, minHeight: 54, borderRadius: 16 }}
          >
            <T color={c.onAccent}>{replayLabel} →</T>
          </Button>
        )}
        {group.runs.length > 1 ? (
          <Progression runs={group.runs} />
        ) : (
          <View style={{ gap: 8 }}>
            <Button label="Import another attempt" press={() => void update()}>
              <T color={c.you}>Import another run</T>
            </Button>
          </View>
        )}
        <BestSplits runs={group.runs} />
        <View>
          <T display size={28}>
            Attempts · {group.runs.length}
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
      </ScrollView>
    </SafeAreaView>
  );
}
