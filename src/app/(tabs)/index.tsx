import { SettingsButton, useScreenLayout } from "../../ui/ScreenHeader";
import { router, useFocusEffect } from "expo-router";
import { importComparison } from "../../library/catalog";
import { importSummary } from "../../imports/importFiles";
import { useCallback, useEffect, useRef, useState } from "react";

import { View, ScrollView, useWindowDimensions } from "react-native";
import { Screen, tabEdges } from "../../ui/Screen";
import { Play, Plus, X } from "lucide-react-native";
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

import { Terrain } from "../../maps/Course";
import Svg from "react-native-svg";
import { Latest } from "../../library/Latest";
import {
  useImport,
  useLibrary,
  useReplay,
  useResults,
  useSessionNavigation,
  SaveWarning,
} from "../../library/session";
const tabs = ["/runs", "/courses", "/segments"] as const;

export default function Home() {
  const layout = useScreenLayout();
  const c = useTheme();
  const [details, showDetails] = useState(false);

  const { width, fontScale } = useWindowDimensions();
  const { runs, groups, busy, failed, retry } = useLibrary();
  const { resume } = useReplay();
  const { importProgress } = useImport();
  const { message, outcomes, report } = useResults();
  const { openCourse } = useSessionNavigation();
  const comparison = importComparison(groups, outcomes);
  // Picker, provider and shared-file imports all return here. Show each
  // batch once, even when coming back from a summary or replay.
  const presented = useRef<typeof outcomes>([]);
  useFocusEffect(
    useCallback(() => {
      if (presented.current === outcomes) return;
      presented.current = outcomes;
      showDetails(false);
      if (
        outcomes.some(
          (o) => o.status === "Imported" || o.status === "Refreshed",
        )
      ) {
        router.push("/results");
      }
    }, [outcomes]),
  );
  // Mount the other tabs while Home is idle, so none opens on a blank frame.
  useEffect(() => {
    if (busy) return;
    const warm = () => tabs.forEach((tab) => router.prefetch(tab));
    if (typeof requestIdleCallback === "undefined") {
      const timer = setTimeout(warm, 300);
      return () => clearTimeout(timer);
    }
    const task = requestIdleCallback(warm);
    return () => cancelIdleCallback(task);
  }, [busy]);
  if (busy && !runs.length) return <Loading />;
  const importButton = (
    <Action
      kind="primary"
      label="Import runs"
      icon={Plus}
      disabled={busy}
      loading={busy}
      press={() => router.push("/import")}
    />
  );
  return (
    <Screen edges={tabEdges}>
      <ScrollView
        style={{ flex: 1 }}

        showsVerticalScrollIndicator={false}
        contentContainerStyle={layout}
      >
        <Row style={{ minHeight: 44, marginBottom: 14, gap: 8 }}>
          <Lockup />
          <SettingsButton />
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
              <Card style={{ gap: 10, marginBottom: 16 }}>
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
                {importButton}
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
              <View style={{ gap: 20 }}>
                {importButton}
                {resume && (
                  <Action
                    icon={Play}
                    label="Resume last replay"
                    press={resume}
                  />
                )}
                <Latest />
              </View>
            )}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
