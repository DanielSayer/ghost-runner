import { useUnits, useAppearance } from "../ui/Appearance";
import { onPlanDistance } from "../target/plan";
import { Film } from "../share/FilmModal";

import { useState, useEffect, useMemo, useCallback } from "react";
import { Platform, View, AppState, useWindowDimensions } from "react-native";
import {
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  Share,
  ChartNoAxesColumn,
  ArrowLeftRight,
} from "lucide-react-native";
import Slider from "@react-native-community/slider";
import { GapChart } from "./GapChart";
import { AnalysisSheet } from "./AnalysisSheet";
import { Split, duration, sectionPoints } from "../engine/analysis";
import {
  playbackWindow,
  granular,
  stretch,
  changeLabel,
  preciseTime,
  leadLabel,
} from "../engine/stretch";
import { Run, sample, compare, clock } from "../engine/race";
import { TheoreticalDetails } from "./TheoreticalDetails";
import { runLabel } from "../library/runLabel";
import type { Runners } from "../maps/mapProps";
import { replayClock } from "./replayClock";
import { ReplayMap } from "../maps/ReplayMap";
import { Action, Card, T, Row, Button, useTheme } from "../ui/theme";

export function Replay({
  you: attempt,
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
  const you = useMemo(
    () => (ghost.target ? onPlanDistance(attempt, ghost.distance) : attempt),
    [attempt, ghost],
  );
  const { width } = useWindowDimensions();
  const u = useUnits();
  const c = useTheme(),
    race = useMemo(() => compare(you, ghost), [you, ghost]);
  const { prefs } = useAppearance();
  const [sharing, share] = useState(false);
  const [timeline] = useState(() => replayClock(initialTime));
  const runners = useMemo<Runners>(
    () => ({
      clock: timeline,
      at: (t) => [
        sample(you, "t", t),
        sample(you, "d", race.courseDistance(sample(ghost, "t", t).d)),
      ],
    }),
    [timeline, you, ghost, race],
  );
  const [time, display] = useState(initialTime),
    [playing, setPlaying] = useState(false),
    [speed, rate] = useState<number>(prefs.speed);
  const play = useCallback(
    (active: boolean) => {
      display(timeline.read());
      setPlaying(active);
    },
    [timeline],
  );
  function set(t: number) {
    timeline.seek(t);
    display(t);
  }
  const [heat, showHeat] = useState(false);
  const [open, expand] = useState(false);
  const [clip, select] = useState<Split>();
  const [length, setLength] = useState<number>(prefs.split);
  useEffect(() => {
    progress(time, !playing);
  }, [progress, time, playing, you, ghost]);
  const end = Math.max(you.duration, ghost.duration);
  const start = clip ? playbackWindow(clip).start : 0;
  const stop = clip ? playbackWindow(clip).end : end;
  const analysis = useMemo(
    () => granular(you, race.gap, length, race.analysisKnots(), !!ghost.target),
    [you, race, length, ghost.target],
  );
  const segments = useMemo(() => {
    const merged: { points: typeof you.points; gain: number }[] = [];
    for (const s of analysis.splits) {
      const sign = Math.abs(s.gain) < 0.05 ? 0 : Math.sign(s.gain);
      const last = merged[merged.length - 1];
      const points = sectionPoints(you, s);
      if (last && last.gain === sign) last.points.push(...points.slice(1));
      else merged.push({ points, gain: sign });
    }
    return merged;
  }, [you, analysis]);
  const selected = useMemo(
    () => (clip ? sectionPoints(you, clip) : undefined),
    [you, clip],
  );
  const section = useMemo(() => {
    if (!clip) return;
    const points = sectionPoints(you, clip);
    // Both runners move on the same clock, so the ghost may already be past this split.
    for (let i = 0; i <= 32; i++) {
      const t = start + ((stop - start) * i) / 32;
      points.push(
        sample(you, "d", race.courseDistance(sample(ghost, "t", t).d)),
      );
    }
    return points;
  }, [you, ghost, race, clip, start, stop]);
  const show = useCallback(() => {
    play(false);
    expand(true);
  }, [play]);
  const close = useCallback(() => expand(false), []);
  function seek(t: number) {
    play(false);
    const bounded = Math.min(end, Math.max(0, t));
    if (clip && (bounded < start || bounded > stop)) select(undefined);
    set(bounded);
  }
  function choose(s: Split) {
    play(false);
    select(s);
    set(playbackWindow(s).start);
  }
  function replay(s: Split) {
    select(s);
    set(playbackWindow(s).start);
    close();
    play(true);
  }
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") play(false);
    });
    return () => sub.remove();
  }, [play]);
  useEffect(() => {
    if (!playing) return;
    const from = timeline.read(),
      start = performance.now();
    let id: number;
    function tick() {
      const now = performance.now();
      const t = from + ((now - start) * speed) / 1000;
      const update = timeline.tick(t, now, stop);
      if (update !== undefined) display(update);
      if (t >= stop) setPlaying(false);
      else id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, speed, stop, timeline]);
  const p = sample(you, "t", time);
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
      <Card
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          marginBottom: 12,
          paddingVertical: 12,
        }}
      >
        <View style={{ flex: 1, gap: 1 }}>
          <T weight="semi" color={c.you} size={13}>
            You
          </T>
          <T weight="bold" size={16}>
            {runLabel(you)}
          </T>
        </View>
        {!ghost.target && !ghost.composite && (
          <Button
            label="Swap runners"
            press={() => {
              play(false);
              if (clip) {
                const next = stretch(
                  ghost,
                  compare(ghost, you).gap,
                  race.ghostDistance(clip.from),
                  race.ghostDistance(clip.to),
                );
                select(next);
                set(playbackWindow(next).start);
              }
              swap();
            }}
            style={{
              backgroundColor: c.line,
              borderRadius: 22,
              width: 44,
              height: 44,
              flexShrink: 0,
            }}
          >
            <ArrowLeftRight size={18} color={c.ink} />
          </Button>
        )}
        <View style={{ flex: 1, gap: 1, alignItems: "flex-end" }}>
          <T weight="semi" color={c.ghost} size={13}>
            Ghost
          </T>
          <T weight="bold" size={16} style={{ textAlign: "right" }}>
            {runLabel(ghost)}
          </T>
        </View>
      </Card>
      {ghost.target && (
        <T color={c.sub} size={13} style={{ marginBottom: 12 }}>
          Your {u.distance(attempt.distance)} GPS track is scaled to the target
          distance. Your time is unchanged.
        </T>
      )}
      {ghost.composite && <TheoreticalDetails ghost={ghost} />}
      <Row
        style={{
          marginBottom: 12,
          flexWrap: "wrap",
          gap: 8,
          justifyContent: "flex-start",
        }}
      >
        <Action
          kind={heat ? "ghost" : "secondary"}
          icon={ChartNoAxesColumn}
          label={heat ? "Hide gains and losses" : "Show gains and losses"}
          text="Gains and losses"
          press={() => showHeat(!heat)}
        />
        {Platform.OS !== "web" &&
          race.matches &&
          !you.effort &&
          !ghost.target &&
          !ghost.composite &&
          !you.composite && (
            <Action
              label="Share full race video"
              text="Share video"
              icon={Share}
              press={() => {
                play(false);
                share(true);
              }}
            />
          )}
        {sharing && <Film you={you} ghost={ghost} close={() => share(false)} />}
        {heat && (
          <T size={12} color={c.sub}>
            Solid line: gaining. Dashed: losing.
          </T>
        )}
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
          selected={selected}
          segments={heat ? segments : undefined}
          run={you}
          runners={runners}
        >
          <View
            style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12 }}
          >
            <Row style={{ flexWrap: "wrap", gap: 4 }}>
              <T
                display
                size={width < 360 ? 23 : 28}
                color={ahead ? c.you : c.ghost}
              >
                {lead === 0
                  ? "Level"
                  : duration(lead) + " " + (ahead ? "ahead" : "behind")}
              </T>
              <Row style={{ gap: 5, alignItems: "baseline" }}>
                <T weight="bold" size={15}>
                  {u.number(p.d)}
                </T>
                <T color={c.sub} size={13}>
                  / {u.distance(you.distance)}{" "}
                  {ghost.target ? "planned" : "GPS"}
                </T>
              </Row>
            </Row>
            <Slider
              step={0.1}
              style={{ height: 44, marginHorizontal: -10, marginVertical: -5 }}
              accessibilityLabel="Replay time"
              value={time}
              minimumValue={start}
              maximumValue={stop}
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
                {clock(stop)}
              </T>
            </Row>
            <Row style={{ paddingHorizontal: 16, marginTop: 4 }}>
              <Button
                label="Restart"
                press={() => {
                  play(false);
                  set(start);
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
                  if (time === stop) set(start);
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
                style={{
                  backgroundColor: c.line,
                  borderRadius: 22,
                  minWidth: 52,
                }}
                press={() =>
                  rate(
                    speed === 1 ? 5 : speed === 5 ? 20 : speed === 20 ? 60 : 1,
                  )
                }
              >
                <T weight="semi" size={14}>
                  {speed}×
                </T>
              </Button>
            </Row>
          </View>

          {clip && (
            <View style={{ paddingHorizontal: 16 }}>
              <Row style={{ borderTopWidth: 1, borderColor: c.line }}>
                <T weight="semi" size={13}>
                  {u.range(clip)}, {changeLabel(clip.gain)}
                </T>
                <Button label="Exit split" press={() => select(undefined)}>
                  <T weight="semi" color={c.you} size={13}>
                    Full race
                  </T>
                </Button>
              </Row>
              <T size={12}>
                You {preciseTime(clip.elapsed)}, ghost {preciseTime(clip.ghost)}
              </T>
              <T size={12} color={c.sub} style={{ marginVertical: 5 }}>
                Lead {leadLabel(clip.before)} to {leadLabel(clip.after)}
              </T>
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
              composite={!!ghost.composite}
              {...chart}
              open={open}
              replay={replay}
              choose={choose}
              length={length}
              setLength={setLength}
              custom={(a, b) => choose(stretch(you, race.gap, a, b))}
              close={close}
              show={show}
            />
          </View>
        </ReplayMap>
      </View>
      <Card style={{ marginTop: 12 }}>
        <GapChart {...chart} />
      </Card>
    </>
  );
}
