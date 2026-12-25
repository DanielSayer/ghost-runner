import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import {
  bounds,
  pausePlayback,
  transition,
  type Playback,
  type PlaybackAction,
} from "./playback";
import { replayClock } from "./replayClock";

export function usePlayback(
  initialTime: number,
  initialSpeed: number,
  end: number,
) {
  const [timeline] = useState(() => replayClock(initialTime));
  const [state, setState] = useState<Playback>({
    time: initialTime,
    playing: false,
    speed: initialSpeed,
  });
  const { start, end: stop } = bounds(state.clip, end);
  const act = (action: PlaybackAction) => {
    const next = transition(state, action, timeline.read(), end);
    if (next.seek !== undefined) timeline.seek(next.seek);
    setState(next.state);
  };
  const pause = useCallback(() => {
    const time = timeline.read();
    setState((current) => pausePlayback(current, time));
  }, [timeline]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next !== "active") pause();
    });
    return () => sub.remove();
  }, [pause]);

  const { playing, speed } = state;
  useEffect(() => {
    if (!playing) return;
    const from = timeline.read();
    const started = performance.now();
    let id: number;
    function tick() {
      const now = performance.now();
      const time = from + ((now - started) * speed) / 1000;
      const update = timeline.tick(time, now, stop);
      if (update !== undefined)
        setState((current) => ({
          ...current,
          time: update,
          playing: time >= stop ? false : current.playing,
        }));
      if (time < stop) id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, speed, stop, timeline]);

  return { ...state, start, stop, timeline, act, pause };
}
