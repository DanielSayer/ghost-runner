import type { Split } from "../engine/analysis";
import { playbackWindow } from "../engine/stretch";

import { choices } from "../settings/preferences";

const speeds = [...choices.speed].sort((a, b) => a - b);

export type Playback = {
  time: number;
  playing: boolean;
  speed: number;
  clip?: Split;
};

export type PlaybackAction =
  | { type: "toggle" }
  | { type: "restart" }
  | { type: "seek"; time: number }
  | { type: "clip"; clip: Split; playing: boolean }
  | { type: "clearClip" }
  | { type: "cycleSpeed" };

export function bounds(clip: Split | undefined, end: number) {
  return clip ? playbackWindow(clip) : { start: 0, end };
}

export function transition(
  state: Playback,
  action: PlaybackAction,
  actualTime: number,
  end: number,
): { state: Playback; seek?: number } {
  const window = bounds(state.clip, end);
  switch (action.type) {
    case "toggle": {
      const seek = state.time === window.end ? window.start : undefined;
      return {
        state: { ...state, time: seek ?? actualTime, playing: !state.playing },
        seek,
      };
    }
    case "restart":
      return {
        state: { ...state, time: window.start, playing: false },
        seek: window.start,
      };
    case "seek": {
      const time = Math.min(end, Math.max(0, action.time));
      const clip =
        time < window.start || time > window.end ? undefined : state.clip;
      return { state: { ...state, time, clip, playing: false }, seek: time };
    }
    case "clip": {
      const time = bounds(action.clip, end).start;
      return {
        state: { ...state, clip: action.clip, time, playing: action.playing },
        seek: time,
      };
    }
    case "clearClip":
      return { state: { ...state, clip: undefined } };
    case "cycleSpeed": {
      const speed = speeds.find((value) => value > state.speed) ?? speeds[0];
      return { state: { ...state, speed } };
    }
  }
}

export function pausePlayback(state: Playback, time: number): Playback {
  return { ...state, time, playing: false };
}
