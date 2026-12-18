import { useState, useEffect, useMemo } from "react";
import { View } from "react-native";
import {
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  ArrowLeftRight,
} from "lucide-react-native";
import Slider from "@react-native-community/slider";
import Svg, { Line, Polyline } from "react-native-svg";
import { Run, sample, compare, clock } from "./race";
import { ReplayMap } from "./ReplayMap";
import { T, Row, Button, useTheme } from "./theme";

export function Replay({
  you,
  ghost,
  swap,
}: {
  you: Run;
  ghost: Run;
  swap: () => void;
}) {
  const c = useTheme(),
    race = useMemo(() => compare(you, ghost), [you, ghost]);
  const [time, set] = useState(0),
    [playing, play] = useState(false),
    [speed, rate] = useState(20);
  const end = Math.max(you.duration, ghost.duration);
  useEffect(() => {
    if (!playing) return;
    const start = Date.now(),
      from = time;
    const id = setInterval(() => {
      const t = from + ((Date.now() - start) * speed) / 1000;
      set(Math.min(end, t));
      if (t >= end) play(false);
    }, 70);
    return () => clearInterval(id);
  }, [playing, speed, end]);
  const p = sample(you, "t", time),
    g = sample(ghost, "t", time);
  const lead = Math.round(race.gap(p.d)),
    ahead = lead >= 0;
  const chart = useMemo(
    () =>
      Array.from({ length: 101 }, (_, i) => race.gap((you.distance * i) / 100)),
    [race, you],
  );
  const max = Math.max(1, ...chart.map(Math.abs));
  const rows = Array.from(
    { length: Math.ceil(you.distance / 1000) },
    (_, i) => {
      const d = Math.min(you.distance, 1000 * (i + 1)),
        start = i * 1000;
      const elapsed = sample(you, "d", d).t - sample(you, "d", start).t;
      const delta = race.gap(d) - race.gap(start);
      return { d, elapsed, delta };
    },
  );
  return (
    <>
      <Row style={{ marginBottom: 15 }}>
        <View style={{ flex: 1 }}>
          <T display size={34}>
            {you.name}
          </T>
          <T size={13} color={c.sub}>
            {(you.distance / 1000).toFixed(2)} km · {"vs " + ghost.name}
          </T>
        </View>
        <Button
          label="Swap runners"
          press={swap}
          style={{ backgroundColor: c.panel, borderRadius: 24 }}
        >
          <ArrowLeftRight size={19} color={c.ink} />
        </Button>
      </Row>
      <View
        style={{
          borderRadius: c.radius,
          overflow: "hidden",
          backgroundColor: c.panel,
        }}
      >
        <ReplayMap
          run={you}
          you={p}
          ghost={sample(you, "d", race.courseDistance(g.d))}
        >
          <View style={{ padding: 18, paddingTop: 12 }}>
            <Row>
              <T display size={40} color={ahead ? c.you : c.ghost}>
                {lead === 0
                  ? "Level"
                  : Math.abs(lead) + "s " + (ahead ? "ahead" : "behind")}
              </T>
              <T size={18}>{(p.d / 1000).toFixed(2)} km</T>
            </Row>
            <Slider
              step={0.1}
              style={{ height: 38 }}
              accessibilityLabel="Replay time"
              value={time}
              maximumValue={end}
              onSlidingStart={() => play(false)}
              onValueChange={set}
              onSlidingComplete={set}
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
            <Row style={{ paddingHorizontal: 18, marginTop: 4 }}>
              <Button
                label="Restart"
                press={() => {
                  play(false);
                  set(0);
                }}
              >
                <SkipBack fill={c.ink} color={c.ink} size={21} />
              </Button>
              <Button
                label={playing ? "Pause" : time === end ? "Replay" : "Play"}
                style={{
                  backgroundColor: c.you,
                  width: 62,
                  height: 62,
                  borderRadius: 32,
                }}
                press={() => {
                  if (time === end) set(0);
                  play(!playing);
                }}
              >
                {playing ? (
                  <Pause fill={c.onAccent} color={c.onAccent} />
                ) : time === end ? (
                  <RotateCcw color={c.onAccent} />
                ) : (
                  <Play fill={c.onAccent} color={c.onAccent} />
                )}
              </Button>
              <Button
                label="Playback speed"
                press={() =>
                  rate(
                    speed === 1 ? 5 : speed === 5 ? 20 : speed === 20 ? 60 : 1,
                  )
                }
              >
                <T size={16}>{speed}×</T>
              </Button>
            </Row>
          </View>
        </ReplayMap>
      </View>
      <Row style={{ marginTop: 22 }}>
        <T size={25} display>
          Time gap
        </T>
        <T size={12} color={c.sub}>
          {Math.round(max)}s scale
        </T>
      </Row>
      <Svg
        width="100%"
        height={90}
        viewBox="0 0 300 86"
        preserveAspectRatio="none"
      >
        <Line
          x1={0}
          x2={300}
          y1={43}
          y2={43}
          stroke={c.contour}
          strokeDasharray="4 4"
        />
        <Polyline
          points={chart
            .map((v, i) => i * 3 + "," + (43 - (38 * v) / max))
            .join(" ")}
          stroke={c.you}
          strokeWidth={2.5}
          fill="none"
        />
        <Line
          x1={(300 * p.d) / you.distance}
          x2={(300 * p.d) / you.distance}
          y1={0}
          y2={86}
          stroke={c.ink}
        />
      </Svg>
      <Row>
        <T color={c.sub} size={12}>
          0 km
        </T>
        <T color={c.sub} size={12}>
          {(you.distance / 1000).toFixed(2)} km
        </T>
      </Row>
      <T size={25} display style={{ marginTop: 20 }}>
        Kilometre splits
      </T>
      {[
        ["km", "You", "Ghost", "Gain"],
        ...rows.map(({ d, elapsed, delta }) => [
          (d / 1000).toFixed(2),
          clock(elapsed),
          clock(elapsed + delta),
          (Math.round(delta) > 0 ? "+" : "") + Math.round(delta) + "s",
        ]),
        [
          "Total",
          clock(you.duration),
          clock(ghost.duration),
          Math.round(ghost.duration - you.duration) + "s",
        ],
      ].map((row, i) => (
        <Row
          key={i}
          style={{
            paddingVertical: 12,
            borderBottomWidth: 1,
            borderColor: c.line,
          }}
        >
          {row.map((v, j) => (
            <T
              key={j}
              size={14}
              style={{ flex: 1, textAlign: j ? "right" : "left" }}
              color={j === 1 ? c.you : j === 2 ? c.ghost : c.ink}
            >
              {v}
            </T>
          ))}
        </Row>
      ))}
    </>
  );
}
