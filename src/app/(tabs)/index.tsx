import { CourseResult } from "../../summary/CourseResultPanel";
import { useScreenLayout } from "../../ui/ScreenHeader";
import { router } from "expo-router";
import { identity, importComparison } from "../../library/catalog";
import { importSummary } from "../../imports/importFiles";
import { useState } from "react";
import type { Run } from "../../engine/race";
import { View, ScrollView, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Plus, X } from "lucide-react-native";
import {
  Action,
  Card,
  IconButton,
  Loading,
  T,
  Row,
  useTheme,
} from "../../ui/theme";
import { Lockup, Mark } from "../../brand/Logo";
import { count, date, runLabel } from "../../library/runLabel";
import { Terrain } from "../../maps/Course";
import Svg from "react-native-svg";
import { Activities } from "../../library/Activities";
import { useSession, SaveWarning } from "../../library/session";
export default function Runs() {
  const layout = useScreenLayout();
  const c = useTheme();
  const [details, showDetails] = useState(false);
  const [swiped, swipe] = useState<Run>();
  const { width, fontScale } = useWindowDimensions();
  const {
    runs,
    groups,
    importProgress,
    openCourse,
    busy,
    failed,
    message,
    outcomes,
    report,
    start,
    retry,
  } = useSession();
  const comparison = importComparison(groups, outcomes);
  const imported = new Set(
    outcomes
      .filter((o) => o.status === "Imported" || o.status === "Refreshed")
      .map((o) => o.runId),
  );
  const highlight = imported.size
    ? groups
        .flatMap((g) => (g.runs.length > 1 ? g.runs : []))
        .filter((r) => imported.has(identity(r)))
        .sort((a, b) => b.start - a.start)[0]
    : undefined;
  if (busy && !runs.length) return <Loading />;
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1 }}>
      <ScrollView
        style={{ flex: 1 }}
        onScrollBeginDrag={() => swipe(undefined)}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={layout}
      >
        <Row style={{ minHeight: 44, marginBottom: 14, gap: 8 }}>
          <Lockup />
          {!!runs.length && (
            <Action
              label="Import runs"
              text="Import"
              icon={Plus}
              loading={busy}
              press={() => router.push("/import")}
            />
          )}
        </Row>
        <SaveWarning />
        {failed ? (
          <View style={{ gap: 16 }}>
            <T>
              Couldn’t load your runs. Your saved library hasn’t been changed.
            </T>
            <Action label="Retry" press={retry} />
          </View>
        ) : (
          <>
            {!runs.length ? (
              <View style={{ marginTop: 12, gap: 12 }}>
                <View
                  style={{
                    borderRadius: 28,
                    aspectRatio: 360 / 232,
                    overflow: "hidden",
                    alignItems: "center",
                    justifyContent: "center",
                    marginBottom: 12,
                  }}
                >
                  <Svg
                    style={{ position: "absolute" }}
                    width="100%"
                    height="100%"
                    viewBox="0 0 360 232"
                  >
                    <Terrain />
                  </Svg>
                  <View style={{ transform: [{ translateX: 42 }] }}>
                    <Mark size={112} color={c.ghost} eyes={c.terrain} />
                  </View>
                  <View
                    style={{
                      position: "absolute",
                      transform: [{ translateX: -32 }, { translateY: 10 }],
                    }}
                  >
                    <Mark size={128} eyes={c.terrain} outline={c.terrain} />
                  </View>
                </View>
                <T display size={width / fontScale < 360 ? 28 : 34}>
                  Race your past self
                </T>
                <T size={16} color={c.sub} style={{ lineHeight: 24 }}>
                  Bring two runs of the same route from your watch app to see
                  where you gained time. Start with just your phone.
                </T>
                <Action
                  kind="primary"
                  label="Import runs"
                  icon={Plus}
                  loading={busy}
                  press={() => router.push("/import")}
                  style={{ marginTop: 10 }}
                />
                <Action
                  kind="plain"
                  label="How do I get runs off my watch?"
                  press={() => router.push("/import")}
                />
                <T color={c.sub} size={13} style={{ textAlign: "center" }}>
                  Your recordings stay on this device.
                </T>
              </View>
            ) : (
              <View style={{ gap: 2 }}>
                <T display size={28}>
                  Your runs
                </T>
                <T color={c.sub}>
                  {count(runs.length, "run")} on{" "}
                  {count(groups.length, "course")}
                </T>
              </View>
            )}
            {!!importProgress && (
              <T color={c.you} style={{ marginTop: 12 }}>
                {importProgress}
              </T>
            )}
            {!!message && (
              <T style={{ paddingVertical: 10 }} color={c.warning}>
                {message}
              </T>
            )}
            {!!outcomes.length && (
              <Card style={{ gap: 10, marginTop: 16 }}>
                <Row>
                  <T weight="semi" size={16} style={{ flex: 1 }}>
                    {importSummary(outcomes)}
                  </T>
                  <IconButton
                    bare
                    label="Dismiss import results"
                    icon={X}
                    press={() => report([])}
                  />
                </Row>
                {highlight && (
                  <View style={{ gap: 8 }}>
                    <T color={c.sub}>
                      {runLabel(highlight) === date(highlight)
                        ? date(highlight)
                        : runLabel(highlight) + " · " + date(highlight)}
                    </T>
                    <CourseResult run={highlight} />
                  </View>
                )}
                {(details ? outcomes : outcomes.filter((o) => o.error)).map(
                  (o, i) => (
                    <View key={i}>
                      <Row style={{ gap: 10 }}>
                        <T style={{ flex: 1 }}>{o.name}</T>
                        <T
                          color={
                            o.error
                              ? c.warning
                              : o.status === "Already saved"
                                ? c.sub
                                : c.you
                          }
                        >
                          {o.status}
                        </T>
                      </Row>
                      {o.runId && o.status !== "Failed" && (
                        <Action
                          kind="plain"
                          label="View run summary"
                          press={() =>
                            router.push({
                              pathname: "/summary",
                              params: { id: o.runId },
                            })
                          }
                        />
                      )}
                      {o.error && (
                        <T color={c.warning} size={13}>
                          {o.error}
                        </T>
                      )}
                    </View>
                  ),
                )}
                <Row
                  style={{
                    gap: 8,
                    flexWrap: "wrap",
                    justifyContent: "flex-start",
                  }}
                >
                  {comparison && (
                    <Action
                      kind="ghost"
                      label="Choose a comparison"
                      press={() => openCourse(comparison.id)}
                    />
                  )}
                  <Action
                    kind="plain"
                    label={details ? "Hide details" : "Show all import results"}
                    text={
                      details ? "Hide details" : `Show all (${outcomes.length})`
                    }
                    press={() => showDetails(!details)}
                  />
                </Row>
                {!comparison && (
                  <T color={c.sub}>
                    Import another run of the same route to choose your ghost.
                  </T>
                )}
              </Card>
            )}
            <Activities
              swiped={swiped}
              swipe={swipe}
              runs={runs}
              start={start}
              busy={busy}
            />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
