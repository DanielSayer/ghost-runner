import { useUnits, useAppearance } from "../ui/Appearance";
import { onPlanDistance } from "../target/plan";
import { Film } from "../share/FilmModal";

import { useState, useEffect, useMemo, useCallback } from "react";
import { Platform, View, useWindowDimensions } from "react-native";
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
import {
  Split,
  duration,
  sectionPoints,
  gainSections,
} from "../engine/analysis";
import {
  granular,
  stretch,
  changeLabel,
  preciseTime,
  leadLabel,
} from "../engine/stretch";
import { type Run } from "../engine/recording";
import { sample } from "../engine/sampling";
import { compare } from "../engine/alignment";
import { clock } from "../engine/clock";
import { TheoreticalDetails } from "./TheoreticalDetails";
import { runLabel } from "../library/runLabel";
import type { Runners } from "../maps/mapProps";
import { usePlayback } from "./usePlayback";
import { ReplayMap } from "../maps/ReplayMap";
import { IconSwap } from "../ui/motion";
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
  const { time, playing, speed, clip, start, stop, timeline, act, pause } =
    usePlayback(
      initialTime,
      prefs.speed,
      Math.max(you.duration, ghost.duration),
    );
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
  const [heat, showHeat] = useState(false);
  const [open, expand] = useState(false);
  const [length, setLength] = useState<number>(prefs.split);
  useEffect(() => {
    progress(time, !playing);
  }, [progress, time, playing, you, ghost]);
  const analysis = useMemo(
    () => granular(you, race.gap, length, race.analysisKnots(), !!ghost.target),
    [you, race, length, ghost.target],
  );
  const segments = useMemo(
    () => (heat ? gainSections(you, analysis.splits) : undefined),
    [heat, you, analysis],
  );
  const selected = useMemo(
    () => (clip ? sectionPoints(you, clip) : undefined),
    [you, clip],
  );
  const section = useMemo(() => {
    if (!selected) return;
    const points = [...selected];
    // Both runners move on the same clock, so the ghost may already be past this split.
    for (let i = 0; i <= 32; i++) {
      const t = start + ((stop - start) * i) / 32;
      points.push(
        sample(you, "d", race.courseDistance(sample(ghost, "t", t).d)),
      );
    }
    return points;
  }, [you, ghost, race, selected, start, stop]);
  const show = useCallback(() => {
    pause();
    expand(true);
  }, [pause]);
  const close = useCallback(() => expand(false), []);
  const seek = (time: number) => act({ type: "seek", time });
  const choose = (clip: Split) => act({ type: "clip", clip, playing: false });
  function replay(clip: Split) {
    act({ type: "clip", clip, playing: true });
    close();
  }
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
              if (clip) {
                const next = stretch(
                  ghost,
                  compare(ghost, you).gap,
                  race.ghostDistance(clip.from),
                  race.ghostDistance(clip.to),
                );
                choose(next);
              } else pause();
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
                pause();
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
          segments={segments}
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
              onSlidingStart={pause}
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
              <Button label="Restart" press={() => act({ type: "restart" })}>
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
                press={() => act({ type: "toggle" })}
              >
                <IconSwap
                  id={playing ? "pause" : time === stop ? "replay" : "play"}
                >
                  {playing ? (
                    <Pause fill={c.onAccent} color={c.onAccent} />
                  ) : time === stop ? (
                    <RotateCcw color={c.onAccent} />
                  ) : (
                    <Play fill={c.onAccent} color={c.onAccent} />
                  )}
                </IconSwap>
              </Button>
              <Button
                label="Playback speed"
                style={{
                  backgroundColor: c.line,
                  borderRadius: 22,
                  minWidth: 52,
                }}
                press={() => act({ type: "cycleSpeed" })}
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
                <Button
                  label="Exit split"
                  press={() => act({ type: "clearClip" })}
                >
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
