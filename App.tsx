import { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
  Pressable,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { Ghost, Library, CirclePlay, X, Upload } from "lucide-react-native";
import { T, Row, Button, useTheme } from "./src/theme";
import { Terrain } from "./src/Course";
import Svg from "react-native-svg";
import { Run } from "./src/race";
import { Replay } from "./src/Replay";
import {
  pick,
  readRuns,
  saveRuns,
  readBookmark,
  saveBookmark,
} from "./src/library";
import { Activities } from "./src/Activities";
import { batch, bookmark, restore, Pair, Outcome } from "./src/catalog";
export default function App() {
  const c = useTheme();
  const { width } = useWindowDimensions();
  const [fonts, error] = useFonts({
    Sport: require("@expo-google-fonts/barlow-condensed/800ExtraBold_Italic/BarlowCondensed_800ExtraBold_Italic.ttf"),
    Inter: require("@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf"),
  });
  const [runs, store] = useState<Run[]>([]),
    [initialTime, setInitialTime] = useState(0),
    [pair, select] = useState<[Run, Run]>(),
    [open, show] = useState(false),
    [first, choose] = useState<Run>(),
    [message, say] = useState(""),
    [busy, wait] = useState(true),
    [failed, fail] = useState(false),
    [outcomes, report] = useState<Outcome[]>([]),
    [unsaved, warn] = useState(false);
  const elapsed = useRef(0),
    lastWrite = useRef(0);
  const persist = useCallback((current?: Pair) => {
    lastWrite.current = Date.now();
    void saveBookmark(
      current ? bookmark(current, elapsed.current) : undefined,
    ).then(
      () => warn(false),
      () => warn(true),
    );
  }, []);
  const progress = useCallback(
    (time: number, paused: boolean) => {
      elapsed.current = time;
      if (paused || Date.now() - lastWrite.current >= 1000) persist(pair);
    },
    [pair, persist],
  );
  const load = useCallback(
    () =>
      readRuns()
        .then(async (saved) => {
          try {
            const value = await readBookmark();
            const resume = restore(saved, value);
            if (resume) {
              elapsed.current = resume.time;
              setInitialTime(resume.time);
              select(resume.pair);
            } else if (value !== undefined) persist();
          } catch {
            say("Couldn’t restore the replay. Choose two runs to start again.");
          }
          store(saved);
        })
        .catch(() => fail(true))
        .finally(() => wait(false)),
    [persist],
  );
  useEffect(() => {
    void load();
  }, [load]);
  function start(a: Run, b: Run) {
    elapsed.current = 0;
    setInitialTime(0);
    select([a, b]);
    choose(undefined);
    show(false);
    say("");
    report([]);
  }
  async function update(deleting?: Run) {
    if (busy) return;
    wait(true);
    say("");
    report([]);
    try {
      const files = deleting ? [] : await pick();
      if (!deleting && !files.length) return;
      const { runs: next, outcomes: results } = deleting
        ? { runs: runs.filter((r) => r !== deleting), outcomes: [] }
        : batch(runs, files);
      if (next !== runs) {
        try {
          await saveRuns(next);
        } catch {
          report(
            results.map((o) =>
              o.status === "Imported" || o.status === "Refreshed"
                ? { ...o, status: "Failed", error: "Not saved." }
                : o,
            ),
          );
          say("Couldn’t save changes. Check device storage and try again.");
          return;
        }
        store(next);
        if (pair) {
          const resumed = restore(next, bookmark(pair, elapsed.current));
          select(resumed?.pair);
          elapsed.current = resumed?.time ?? 0;
          persist(resumed?.pair);
        }
        if (deleting) {
          if (first === deleting) choose(undefined);
        } else {
          const added = next
            .filter((r) => !runs.includes(r))
            .sort((a, b) => b.start - a.start);
          choose(first && next.includes(first) ? first : added[0]);
        }
      }
      report(results);
    } catch {
      say("Couldn’t open the file picker. Try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <StatusBar style="light" />
        {fonts || error ? (
          <>
            <ScrollView
              style={{ flex: 1 }}
              showsVerticalScrollIndicator={false}
              key={pair && !open ? "replay" : "runs"}
              contentContainerStyle={{
                width: "100%",
                maxWidth: 540,
                alignSelf: "center",
                paddingHorizontal: width < 360 ? 12 : 16,
                paddingBottom: 24,
              }}
            >
              <Row
                style={{
                  justifyContent: "flex-start",
                  gap: 7,
                  paddingTop: 12,
                  paddingBottom: 17,
                }}
              >
                <Ghost size={21} strokeWidth={2.5} color={c.you} />
                <T display size={21} style={{ letterSpacing: 0.6 }}>
                  GHOST RUNNER
                </T>
              </Row>
              {unsaved && (
                <Button
                  label="Retry saving progress"
                  press={() => persist(pair)}
                >
                  <T color={c.warning}>
                    Replay progress wasn’t saved. Tap to retry.
                  </T>
                </Button>
              )}
              {failed ? (
                <View style={{ gap: 16 }}>
                  <T>
                    Couldn’t load your runs. Your saved library hasn’t been
                    changed.
                  </T>
                  <Button
                    label="Retry"
                    press={() => {
                      wait(true);
                      fail(false);
                      void load();
                    }}
                  >
                    <T color={c.you}>Retry</T>
                  </Button>
                </View>
              ) : busy && !runs.length ? (
                <ActivityIndicator color={c.you} />
              ) : pair && !open ? (
                <Replay
                  initialTime={initialTime}
                  progress={progress}
                  you={pair[0]}
                  ghost={pair[1]}
                  swap={() => select([pair[1], pair[0]])}
                />
              ) : (
                <>
                  {!runs.length ? (
                    <View style={{ marginTop: 36, marginBottom: 16 }}>
                      <View
                        style={{
                          borderRadius: c.radius,
                          aspectRatio: 360 / 205,
                          overflow: "hidden",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Svg
                          style={{ position: "absolute" }}
                          width="100%"
                          height="100%"
                          viewBox="0 0 360 205"
                        >
                          <Terrain />
                        </Svg>
                        <View
                          style={{
                            transform: [
                              { rotate: "12deg" },
                              { translateX: 22 },
                            ],
                          }}
                        >
                          <Ghost
                            color={c.ghost}
                            fill={c.panel}
                            size={76}
                            strokeWidth={1.6}
                          />
                        </View>
                        <View
                          style={{
                            position: "absolute",
                            transform: [
                              { translateX: -20 },
                              { translateY: 8 },
                              { rotate: "-12deg" },
                            ],
                          }}
                        >
                          <Ghost
                            color={c.you}
                            fill={c.bg}
                            size={88}
                            strokeWidth={1.6}
                          />
                        </View>
                      </View>
                      <T
                        display
                        size={width < 360 ? 34 : 44}
                        style={{ marginTop: 24 }}
                      >
                        Race your past self
                      </T>
                      <T
                        size={16}
                        color={c.sub}
                        style={{ lineHeight: 24, marginTop: 10 }}
                      >
                        Import two runs from the same course to replay them
                        together and see where you gained time.
                      </T>
                    </View>
                  ) : (
                    <Row style={{ marginTop: 8, marginBottom: 16 }}>
                      <T display size={38}>
                        Your runs
                      </T>
                      <Button
                        label="Import GPX or FIT"
                        press={() => void update()}
                        style={{
                          backgroundColor: c.panel,
                          borderRadius: 14,
                          paddingHorizontal: 14,
                        }}
                      >
                        {busy ? (
                          <ActivityIndicator color={c.you} />
                        ) : (
                          <Row style={{ gap: 7 }}>
                            <Upload size={17} color={c.you} />
                            <T color={c.you}>Import</T>
                          </Row>
                        )}
                      </Button>
                    </Row>
                  )}
                  {!runs.length ? (
                    <Button
                      label="Import GPX or FIT"
                      press={() => void update()}
                      style={{
                        backgroundColor: c.you,
                        borderRadius: 16,
                        minHeight: 54,
                        marginVertical: 10,
                      }}
                    >
                      <Row style={{ gap: 8 }}>
                        <Upload size={18} color={c.onAccent} />
                        <T color={c.onAccent}>Import GPX or FIT</T>
                      </Row>
                    </Button>
                  ) : !first ? (
                    <T color={c.sub} style={{ lineHeight: 21 }}>
                      Choose your run, then a ghost on the same course.
                    </T>
                  ) : null}
                  {!runs.length && (
                    <T
                      color={c.sub}
                      size={12}
                      style={{ textAlign: "center", marginTop: 6 }}
                    >
                      Your recordings stay on this device.
                    </T>
                  )}
                  {!!message && (
                    <T style={{ paddingVertical: 10 }} color={c.warning}>
                      {message}
                    </T>
                  )}
                  {!!outcomes.length && (
                    <View
                      style={{
                        gap: 10,
                        marginVertical: 12,
                        backgroundColor: c.panel,
                        padding: 14,
                        borderRadius: c.radius,
                      }}
                    >
                      <Row>
                        <T>Import results</T>
                        <Button
                          label="Dismiss import results"
                          press={() => report([])}
                        >
                          <X size={18} color={c.sub} />
                        </Button>
                      </Row>
                      {outcomes.map((o, i) => (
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
                          {o.error && (
                            <T color={c.warning} size={13}>
                              {o.error}
                            </T>
                          )}
                        </View>
                      ))}
                    </View>
                  )}
                  <Activities
                    runs={runs}
                    first={first}
                    choose={choose}
                    start={start}
                    remove={update}
                    busy={busy}
                  />
                </>
              )}
            </ScrollView>
            {pair && (
              <Row
                style={{
                  borderTopWidth: 1,
                  borderColor: c.line,
                  backgroundColor: c.panel,
                  paddingBottom: 4,
                  justifyContent: "center",
                }}
              >
                {(["Replay", "Runs"] as const).map((label) => {
                  const library = label === "Runs";
                  const active = library === open;
                  const Icon = library ? Library : CirclePlay;
                  const color = active ? c.you : c.sub;
                  return (
                    <Pressable
                      key={label}
                      accessibilityLabel={label}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active, disabled: busy }}
                      disabled={busy}
                      onPress={() => {
                        if (active) return;
                        if (library) persist(pair);
                        else setInitialTime(elapsed.current);
                        show(library);
                        choose(undefined);
                        report([]);
                        say("");
                      }}
                      style={({ pressed }) => ({
                        flex: 1,
                        maxWidth: 270,
                        alignItems: "center",
                        paddingVertical: 8,
                        gap: 3,
                        opacity: pressed ? 0.6 : 1,
                      })}
                    >
                      <View
                        style={{
                          backgroundColor: active ? c.terrain : "transparent",
                          height: 32,
                          justifyContent: "center",
                          overflow: "hidden",
                          paddingHorizontal: 19,
                          borderRadius: 16,
                        }}
                      >
                        <Icon
                          size={22}
                          color={color}
                          strokeWidth={active ? 2.5 : 2}
                        />
                      </View>
                      <T size={12} color={color}>
                        {label}
                      </T>
                    </Pressable>
                  );
                })}
              </Row>
            )}
          </>
        ) : (
          <ActivityIndicator color={c.you} />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
