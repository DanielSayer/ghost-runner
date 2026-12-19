import {
  useState,
  useEffectEvent,
  useEffect,
  useMemo,
  useCallback,
} from "react";
import { View, AppState, useWindowDimensions } from "react-native";
import {
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  ArrowLeftRight,
} from "lucide-react-native";
import Slider from "@react-native-community/slider";
import { AnalysisSheet, GapChart } from "./AnalysisSheet";
import { analyse, Split, duration, sectionPoints, signed } from "./analysis";
import { Run, sample, compare, clock } from "./race";
import { runLabel } from "./runLabel";
import { ReplayMap } from "./ReplayMap";
import { T, Row, Button, useTheme } from "./theme";

export function Replay({
  you,
  ghost,
  swap,
  initialTime,
  progress,
}: {
  you: Run;
  ghost: Run;
  swap: () => void;
  initialTime: number;
  progress: (time: number, paused: boolean) => void;
}) {
  const { width } = useWindowDimensions();
  const c = useTheme(),
    race = useMemo(() => compare(you, ghost), [you, ghost]);
  const [time, set] = useState(initialTime),
    [playing, play] = useState(false),
    [speed, rate] = useState(20);
  const [open, expand] = useState(false);
  const [clip, select] = useState<Split>();
  useEffect(() => {
    progress(time, !playing);
  }, [progress, time, playing, you, ghost]);
  const end = Math.max(you.duration, ghost.duration);
  const stop = clip?.end ?? end;
  const analysis = useMemo(() => analyse(you, race.gap), [you, race]);
  const section = useMemo(() => {
    if (!clip) return;
    const points = sectionPoints(you, clip);
    // Both runners move on the same clock, so the ghost may already be past this split.
    for (let i = 0; i <= 32; i++) {
      const t = clip.start + (clip.elapsed * i) / 32;
      points.push(
        sample(you, "d", race.courseDistance(sample(ghost, "t", t).d)),
      );
    }
    return points;
  }, [you, ghost, race, clip]);
  const show = useCallback(() => {
    play(false);
    expand(true);
  }, []);
  const close = useCallback(() => expand(false), []);
  function seek(t: number) {
    play(false);
    select(undefined);
    set(Math.min(end, Math.max(0, t)));
  }
  function replay(s: Split) {
    select(s);
    set(s.start);
    close();
    play(true);
  }
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") play(false);
    });
    return () => sub.remove();
  }, []);
  const playhead = useEffectEvent(() => time);
  useEffect(() => {
    if (!playing) return;
    const from = playhead(),
      start = performance.now();
    let id: number;
    function tick() {
      const t = from + ((performance.now() - start) * speed) / 1000;
      set(Math.min(stop, t));
      if (t >= stop) play(false);
      else id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, speed, stop]);
  const p = sample(you, "t", time),
    g = sample(ghost, "t", time);
  const lead = Math.round(race.gap(p.d)),
    ahead = lead >= 0;
  const chart = {
    analysis,
    clip,
    run: you,
    distance: p.d,
    gap: lead,
    seek: (d: number) => seek(sample(you, "d", d).t),
  };
  return (
    <>
      <Row style={{ gap: 10, marginBottom: 10 }}>
        <View style={{ flex: 1, gap: 3 }}>
          <T color={c.you} size={12} style={{ letterSpacing: 1 }}>
            YOU
          </T>
          <T display size={width < 360 ? 20 : width < 390 ? 23 : 27}>
            {runLabel(you)}
          </T>
        </View>
        <Button
          label="Swap runners"
          press={() => {
            select(undefined);
            swap();
          }}
          style={{
            backgroundColor: c.panel,
            borderRadius: 24,
            width: 44,
            height: 44,
            flexShrink: 0,
          }}
        >
          <ArrowLeftRight size={19} color={c.ink} />
        </Button>
        <View style={{ flex: 1, gap: 3, alignItems: "flex-end" }}>
          <T color={c.ghost} size={12} style={{ letterSpacing: 1 }}>
            GHOST
          </T>
          <T
            display
            size={width < 360 ? 20 : width < 390 ? 23 : 27}
            style={{ textAlign: "right" }}
          >
            {runLabel(ghost)}
          </T>
        </View>
      </Row>
      <View
        style={{
          borderRadius: c.radius,
          overflow: "hidden",
          backgroundColor: c.panel,
        }}
      >
        <ReplayMap
          section={section}
          run={you}
          you={p}
          ghost={sample(you, "d", race.courseDistance(g.d))}
        >
          <View
            style={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 8 }}
          >
            <Row style={{ flexWrap: "wrap", gap: 4 }}>
              <T
                display
                size={width < 360 ? 29 : 34}
                color={ahead ? c.you : c.ghost}
              >
                {lead === 0
                  ? "Level"
                  : duration(lead) + " " + (ahead ? "ahead" : "behind")}
              </T>
              <Row style={{ gap: 5, alignItems: "baseline" }}>
                <T size={16}>{(p.d / 1000).toFixed(2)}</T>
                <T color={c.sub} size={12}>
                  / {(you.distance / 1000).toFixed(2)} km GPS
                </T>
              </Row>
            </Row>
            <Slider
              step={0.1}
              style={{ height: 44, marginHorizontal: -10, marginVertical: -5 }}
              accessibilityLabel="Replay time"
              value={time}
              maximumValue={end}
              onSlidingStart={() => play(false)}
              onValueChange={seek}
              onSlidingComplete={seek}
              minimumTrackTintColor={c.you}
              maximumTrackTintColor={c.contour}
              thumbTintColor={c.you}
            />
            <Row>
              <T size={12}>{clock(time)}</T>
              <T size={12} color={c.sub}>
                {clock(end)}
              </T>
            </Row>
            <Row style={{ paddingHorizontal: 22, marginTop: 2 }}>
              <Button
                label="Restart"
                press={() => {
                  play(false);
                  set(clip?.start ?? 0);
                }}
              >
                <SkipBack fill={c.ink} color={c.ink} size={21} />
              </Button>
              <Button
                label={playing ? "Pause" : time === stop ? "Replay" : "Play"}
                style={{
                  backgroundColor: c.you,
                  width: 56,
                  height: 56,
                  borderRadius: 32,
                }}
                press={() => {
                  if (time === stop) set(clip?.start ?? 0);
                  play(!playing);
                }}
              >
                {playing ? (
                  <Pause fill={c.onAccent} color={c.onAccent} />
                ) : time === stop ? (
                  <RotateCcw color={c.onAccent} />
                ) : (
                  <Play fill={c.onAccent} color={c.onAccent} />
                )}
              </Button>
              <Button
                label="Playback speed"
                style={{ backgroundColor: c.line, borderRadius: 22 }}
                press={() =>
                  rate(
                    speed === 1 ? 5 : speed === 5 ? 20 : speed === 20 ? 60 : 1,
                  )
                }
              >
                <T size={14}>{speed}×</T>
              </Button>
            </Row>
          </View>

          {clip && (
            <View style={{ paddingHorizontal: 18 }}>
              <Row style={{ borderTopWidth: 1, borderColor: c.line }}>
                <T size={13}>
                  KM {clip.index + 1} {"\u00b7"} {signed(clip.gain)} this split
                </T>
                <Button label="Exit split" press={() => select(undefined)}>
                  <T color={c.you} size={13}>
                    Full race
                  </T>
                </Button>
              </Row>
            </View>
          )}
          <View
            style={{
              marginHorizontal: 16,
              borderTopWidth: 1,
              borderColor: c.line,
            }}
          >
            <AnalysisSheet
              {...chart}
              open={open}
              replay={replay}
              close={close}
              show={show}
            />
          </View>
        </ReplayMap>
      </View>
      <View style={{ marginTop: 10, paddingHorizontal: 4 }}>
        <GapChart {...chart} />
      </View>
    </>
  );
}
