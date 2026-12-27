import assert from "node:assert/strict";
import test from "node:test";
import { track } from "../src/engine/recording";
import { historyLines, indexRuns, paint } from "../src/explore/atlas";
import { periodAtlas, timelineAtlas, year } from "../src/explore/periods";
import { initialZoomButtons } from "../src/explore/view";

function drain<T>(work: Generator<void, T>) {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

test("native zoom controls remain accessible when the screen reader query fails", async () => {
  assert.equal(
    await initialZoomButtons(Promise.reject(Error("unavailable"))),
    true,
  );
  assert.equal(await initialZoomButtons(Promise.resolve(false)), false);
  assert.equal(await initialZoomButtons(Promise.resolve(true)), true);
});

test("applying dates reuses the filtered map until the library changes", () => {
  const run = track("loop", [
    { lat: 0, lon: 0, t: 0 },
    { lat: 0, lon: 0.002, t: 60 },
  ]);
  const dates = { first: year(new Date(run.start * 1000).getFullYear()) };
  const library = drain(indexRuns([run]));
  const filtered = periodAtlas(library, dates);
  assert.deepEqual(filtered.bounds, library.bounds);
  assert.equal(periodAtlas(library, dates), filtered);
  assert.equal(periodAtlas(drain(indexRuns([])), dates).tracks.size, 0);
});

test("a buffered history scene uses static heat bands without a cursor", () => {
  const runs = Array.from({ length: 5 }, (_, i) =>
    track(String(i), [
      { lat: 0, lon: 0, t: 0 },
      { lat: 0, lon: 0.002, t: 60 },
      { lat: 0, lon: 0, t: 120 },
    ]),
  );
  const atlas = timelineAtlas(drain(indexRuns(runs)));
  const scene = drain(paint(atlas, [-0.001, -0.001, 0.003, 0.001], 0.00002));
  assert.ok(scene.history?.length);
  for (const passes of [false, true]) {
    const bands = historyLines(scene, undefined, passes);
    assert.equal(bands, passes ? scene.passLines : scene.lines);
    assert.deepEqual(bands, historyLines(scene, runs.length, passes));
  }
});
