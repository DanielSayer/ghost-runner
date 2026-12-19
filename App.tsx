import { useState, useEffect } from "react";
import {
  View,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { Ghost, FolderOpen, X, Upload, Trash2 } from "lucide-react-native";
import { T, Row, Button, useTheme } from "./src/theme";
import { Terrain } from "./src/Course";
import Svg from "react-native-svg";
import { Run, compare, clock, mergeRuns } from "./src/race";
import { Replay } from "./src/Replay";
import { pick, readRuns, saveRuns } from "./src/library";
export default function App() {
  const c = useTheme();
  const { width } = useWindowDimensions();
  const [fonts, error] = useFonts({
    Sport: require("@expo-google-fonts/barlow-condensed/800ExtraBold_Italic/BarlowCondensed_800ExtraBold_Italic.ttf"),
    Inter: require("@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf"),
  });
  const [runs, store] = useState<Run[]>([]),
    [pair, select] = useState<[Run, Run]>(),
    [open, show] = useState(false),
    [first, choose] = useState<Run>(),
    [message, say] = useState(""),
    [busy, wait] = useState(true),
    [remove, confirm] = useState<Run>();
  useEffect(() => {
    readRuns()
      .then(store)
      .catch(() => say("Could not load saved runs."))
      .finally(() => wait(false));
  }, []);
  function start(a: Run, b: Run) {
    select([a, b]);
    choose(undefined);
    show(false);
    say("");
  }
  async function update(deleting?: Run) {
    wait(true);
    say("");
    try {
      if (deleting) {
        const next = runs.filter((r) => r !== deleting);
        await saveRuns(next);
        store(next);
        if (pair?.includes(deleting)) select(undefined);
        if (first === deleting) choose(undefined);
        confirm(undefined);
        return;
      }
      const added = await pick();
      if (!added.length) return;
      const next = mergeRuns(runs, added);
      const a = next.find((r) => !runs.includes(r));
      if (!a) {
        say("Already in your library.");
        return;
      }
      await saveRuns(next);
      store(next);
      if (pair?.some((r) => !next.includes(r))) select(undefined);
      confirm(undefined);
      const b = next.find((r) => r !== a && compare(a, r).matches);
      choose(a);
      say(
        b
          ? "Matching route found. Select a ghost below."
          : "Import another run on this course to compare.",
      );
    } catch (e) {
      say(e instanceof Error ? e.message : "Unable to update your runs.");
    } finally {
      wait(false);
    }
  }
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <StatusBar style="light" />
        {fonts || error ? (
          <ScrollView
            key={String(open)}
            contentContainerStyle={{
              width: "100%",
              maxWidth: 540,
              alignSelf: "center",
              paddingHorizontal: 20,
              paddingBottom: 40,
            }}
          >
            <Row style={{ paddingVertical: 12 }}>
              <Row style={{ gap: 7 }}>
                <Ghost size={25} strokeWidth={2.5} color={c.you} />
                <T display size={24}>
                  GHOST RUNNER
                </T>
              </Row>
              {pair && (
                <Button
                  label={open ? "Close library" : "Runs"}
                  press={() => {
                    show(!open);
                    choose(undefined);
                    confirm(undefined);
                    say("");
                  }}
                >
                  <Row style={{ gap: 7 }}>
                    {open ? (
                      <X color={c.ink} />
                    ) : (
                      <>
                        <FolderOpen size={18} color={c.ink} />
                        <T>Runs</T>
                      </>
                    )}
                  </Row>
                </Button>
              )}
            </Row>
            {pair && !open ? (
              <Replay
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
                          transform: [{ rotate: "12deg" }, { translateX: 22 }],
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
                  <>
                    <T display size={38}>
                      Your runs
                    </T>
                    <T color={c.sub} style={{ marginVertical: 12 }}>
                      {first
                        ? "Choose a ghost for " + first.name
                        : "Choose your run, then a ghost on the same course."}
                    </T>
                  </>
                )}
                <Button
                  label="Import GPX or FIT"
                  press={() => {
                    if (!busy) void update();
                  }}
                  style={{
                    backgroundColor: c.you,
                    borderRadius: 16,
                    height: 54,
                    marginVertical: 10,
                  }}
                >
                  {busy ? (
                    <ActivityIndicator color={c.onAccent} />
                  ) : (
                    <Row style={{ gap: 8 }}>
                      <Upload size={18} color={c.onAccent} />
                      <T color={c.onAccent}>Import GPX or FIT</T>
                    </Row>
                  )}
                </Button>
                {!runs.length && (
                  <T
                    color={c.sub}
                    size={12}
                    style={{ textAlign: "center", marginTop: 6 }}
                  >
                    Your recordings stay on this device.
                  </T>
                )}
                {message ? (
                  <T
                    style={{ paddingVertical: 10 }}
                    color={message.startsWith("Matching") ? c.you : c.warning}
                  >
                    {message}
                  </T>
                ) : null}
                {runs.map((r, i) => {
                  const selected = r === first,
                    reason =
                      first && !selected ? compare(first, r).reason : undefined,
                    match = first && !selected && !reason;
                  return (
                    <Row
                      key={i}
                      style={{
                        paddingVertical: 14,
                        borderBottomWidth: 1,
                        borderColor: c.line,
                      }}
                    >
                      <Button
                        label={r.name}
                        style={{ flex: 1, alignItems: "flex-start", gap: 6 }}
                        press={() => {
                          say("");
                          if (selected) choose(undefined);
                          else if (first && match) start(first, r);
                          else if (first)
                            say(reason + " Tap the selected run to reset.");
                          else choose(r);
                        }}
                      >
                        <T color={selected ? c.you : match ? c.ghost : c.ink}>
                          {r.name}
                        </T>
                        <T size={12} color={c.sub}>
                          {(r.distance / 1000).toFixed(2)} km GPS ·{" "}
                          {clock(r.duration)} {r.watchTime ? "elapsed" : "GPS"}{" "}
                          ·{" "}
                          {new Date(r.start * 1000).toLocaleDateString("en-AU")}
                        </T>
                        {r.session && (
                          <T size={12} color={c.sub}>
                            {[
                              r.session.distance &&
                                (r.session.distance / 1000).toFixed(3) +
                                  " km watch",
                              r.session.timer &&
                                clock(r.session.timer) + " timer",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </T>
                        )}
                        {r.gpsStart == null && (
                          <T size={12} color={c.sub}>
                            Import the original again to refresh watch totals.
                          </T>
                        )}
                        {r.warning && (
                          <T size={12} color={c.warning}>
                            {r.warning}
                          </T>
                        )}
                        {first ? (
                          <T
                            size={12}
                            color={selected ? c.you : match ? c.ghost : c.sub}
                          >
                            {selected
                              ? "You"
                              : match
                                ? "Race this ghost →"
                                : reason}
                          </T>
                        ) : null}
                      </Button>
                      {remove === r ? (
                        <>
                          <Button
                            label="Cancel"
                            press={() => confirm(undefined)}
                          >
                            <X size={18} color={c.ink} />
                          </Button>
                          <Button
                            label="Confirm delete"
                            press={() => {
                              if (!busy) void update(r);
                            }}
                          >
                            <T color={c.warning}>Delete</T>
                          </Button>
                        </>
                      ) : (
                        <Button label="Delete run" press={() => confirm(r)}>
                          <Trash2 size={18} color={c.sub} />
                        </Button>
                      )}
                    </Row>
                  );
                })}
              </>
            )}
          </ScrollView>
        ) : (
          <ActivityIndicator color={c.you} />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
