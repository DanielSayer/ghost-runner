import { useMemo, useState } from "react";
import { Redirect, router } from "expo-router";
import { ScrollView, TextInput, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChevronLeft, Pencil } from "lucide-react-native";
import { useSession } from "../session";
import { statistics } from "../history";
import { clock, Run } from "../race";

import { suggestions } from "../catalog";
import { Button, Loading, Row, T, useTheme } from "../theme";
import { Activities } from "../Activities";
import { BestSplits, Progression } from "../HistoryCharts";

export default function CourseHistory() {
  const c = useTheme(),
    { width } = useWindowDimensions();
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
        contentContainerStyle={{
          width: "100%",
          maxWidth: 540,
          alignSelf: "center",
          paddingHorizontal: width < 360 ? 12 : 16,
          paddingBottom: 32,
          gap: 22,
        }}
      >
        {!!message && <T color={c.warning}>{message}</T>}
        <Row
          style={{
            gap: 8,
            marginTop: 8,
            justifyContent: "flex-start",
            paddingRight: 44,
          }}
        >
          <Button
            label="Back to library"
            press={() =>
              router.canGoBack() ? router.back() : router.replace("/")
            }
          >
            <ChevronLeft size={26} color={c.you} />
          </Button>
          <T display size={32} style={{ flexShrink: 1 }}>
            {group.name}
          </T>
          <Button
            label="Rename course"
            press={() => {
              setName(group.name);
              edit(true);
              setError("");
            }}
          >
            <Pencil size={21} color={c.you} />
          </Button>
        </Row>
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
          <Row style={{ gap: 8, flexWrap: "wrap" }}>
            {(other
              ? [
                  ["Personal best", clock(stats.best)],
                  ["Average", clock(stats.average)],
                  ["Latest", clock(stats.latest.duration)],
                ]
              : [["First attempt", clock(stats.latest.duration)]]
            ).map(([label, value]) => (
              <View key={label} accessible style={{ gap: 4, minWidth: 72 }}>
                <T color={c.sub} size={12}>
                  {label}
                </T>
                <T
                  display
                  size={32}
                  color={label === "Personal best" ? c.you : c.ink}
                >
                  {value}
                </T>
              </View>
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
            remove={(r) => void update(r)}
            busy={busy}
            swiped={swiped}
            swipe={swipe}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
