import { test } from "node:test";
import assert from "node:assert/strict";
import { track } from "../src/engine/recording";
import { bookmark } from "../src/library/replayBookmark";
import { launchReplay, resolveReplay } from "../src/library/replayDecisions";
import type { Pair } from "../src/library/catalog";

function run(start: number) {
  return track("Run", [
    { lat: 0, lon: 0, t: start },
    { lat: 0, lon: 0.001, t: start + 30 },
  ]);
}
const pair: Pair = [run(100), run(200)];
const value = bookmark(pair, 10);

test("launch offers an unfinished replay or discards a stale one", () => {
  assert.deepEqual(launchReplay(pair, value, false), {
    action: "offer",
    pair,
    time: 10,
  });
  assert.deepEqual(launchReplay([], value, false), {
    action: "discard",
    message: "",
  });
  assert.equal(launchReplay(pair, undefined, false).action, "ignore");
});

test("launch does not offer a replay that never started or already finished", () => {
  for (const time of [0, 30])
    assert.equal(
      launchReplay(pair, bookmark(pair, time), false).action,
      "ignore",
    );
});

test("incoming imports and manual starts take precedence over both valid and stale bookmarks", () => {
  assert.equal(launchReplay(pair, value, true).action, "ignore");
  assert.equal(launchReplay([], value, true).action, "ignore");
});

test("run updates keep, re-resolve or drop a replay", () => {
  assert.equal(resolveReplay(pair, pair, pair, 10).action, "keep");
  assert.equal(resolveReplay(pair, [], undefined, 10).action, "keep");
  const renamed = { ...pair[0], name: "Renamed" };
  const resolved = resolveReplay(pair, [renamed, pair[1]], pair, 10);
  assert.equal(resolved.action, "resolve");
  assert.equal(resolved.pair?.[0], renamed);
  assert.equal(resolved.time, 10);
  assert.deepEqual(resolveReplay(pair, [pair[1]], pair, 10), {
    action: "drop",
    message: "",
  });
});
