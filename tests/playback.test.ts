import assert from "node:assert/strict";
import { test } from "node:test";
import {
  pausePlayback,
  transition,
  type Playback,
} from "../src/replay/playback";
import { stretch } from "../src/engine/stretch";
import { track } from "../src/engine/recording";

const run = track(
  "run",
  [0, 0.001, 0.002].map((lon, i) => ({ lat: 0, lon, t: i * 30 })),
);
const clip = stretch(run, () => 0, run.distance / 4, run.distance / 2);
const paused: Playback = { time: 0, playing: false, speed: 1 };

test("playing a split and restarting from its end keeps playback in the clip", () => {
  const selected = transition(
    paused,
    { type: "clip", clip, playing: true },
    0,
    60,
  );
  const finished = { ...selected.state, time: 30, playing: false };
  const restarted = transition(finished, { type: "toggle" }, 30, 60);
  for (const result of [selected, restarted]) {
    assert.equal(result.seek, 15);
    assert.equal(result.state.clip, clip);
    assert.deepEqual(result.state, { time: 15, playing: true, speed: 1, clip });
  }
});

test("seeking to a clip boundary retains it, and seeking past it clears it", () => {
  const state = { ...paused, clip, playing: true };
  const within = transition(state, { type: "seek", time: 30 }, 20, 60);
  assert.equal(within.state.clip, clip);
  assert.equal(within.state.playing, false);
  const pastClip = transition(state, { type: "seek", time: 31 }, 20, 60);
  assert.equal(pastClip.seek, 31);
  assert.equal(pastClip.state.clip, undefined);
  const outside = transition(state, { type: "seek", time: 61 }, 20, 60);
  assert.equal(outside.seek, 60);
  assert.equal(outside.state.clip, undefined);
});

test("pause catches the controls up to the map clock and speed changes keep the clip", () => {
  const state = { time: 20, playing: true, speed: 20, clip };
  const paused = pausePlayback(state, 20.4);
  assert.deepEqual(paused, { ...state, time: 20.4, playing: false });
  const faster = transition(state, { type: "cycleSpeed" }, 20.4, 60);
  assert.deepEqual(faster.state, { ...state, speed: 60 });
});
