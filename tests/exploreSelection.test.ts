import assert from "node:assert/strict";
import { test } from "node:test";
import { track } from "../src/engine/recording";
import { selectStretch, type Selection } from "../src/explore/selection";

test("stretch selection clears pass choices and requires a later finish", () => {
  const run = track("run", [
    { lat: 0, lon: 0, t: 0 },
    { lat: 0, lon: 0.005, t: 100 },
  ]);
  const hit = (d: number) => ({
    run,
    d,
    error: 0,
    point: [0, 0] as [number, number],
  });
  let state: Selection = { mode: "browse" };
  state = selectStretch(state, { type: "near", hits: [hit(50)] });
  assert.deepEqual(state, { mode: "browse", near: [hit(50)] });
  state = selectStretch(state, { type: "source", run });
  assert.deepEqual(state, { mode: "start", source: run });
  state = selectStretch(state, { type: "pick", hit: hit(50) });
  state = selectStretch(state, { type: "near", hits: [hit(20), hit(160)] });
  assert.ok(state.mode === "finish");
  assert.deepEqual(state.near, [hit(20), hit(160)]);
  state = selectStretch(state, { type: "pick", hit: hit(20) });
  assert.deepEqual(state, {
    mode: "finish",
    source: run,
    start: hit(50),
    near: undefined,
  });
  assert.deepEqual(selectStretch(state, { type: "pick", hit: hit(149) }), state);
  state = selectStretch(state, { type: "pick", hit: hit(150) });
  assert.deepEqual(state, {
    mode: "stretch",
    source: run,
    start: hit(50),
    end: hit(150),
  });
  assert.deepEqual(selectStretch(state, { type: "clear" }), { mode: "browse" });
});
