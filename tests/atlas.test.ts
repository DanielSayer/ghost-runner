import test from "node:test";
import assert from "node:assert/strict";
import {
  hits,
  indexRuns,
  paint,
  intersects,
  project,
  geographic,
  type Box,
} from "../src/explore/atlas";
function drain<T>(g: Generator<void, T>) {
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
}
const run = (start: number) => ({
  name: "Test",
  start,
  distance: 800,
  duration: 100,
  points: [0, 0.002, 0.004, 0.002, 0].map((lon, i) => ({
    lon,
    lat: 0,
    d: i * 200,
    t: i * 25,
  })),
});
const box: Box = [0.0009, -0.001, 0.0011, 0.001];
test("a viewport crossing an edge finds both passes and only intersecting spans", () => {
  const r = run(1),
    atlas = drain(indexRuns([r]));
  assert.deepEqual(
    hits(atlas, [0.001, 0], 0.0001, r).map((h) => h.d),
    [100, 700],
  );
  assert.equal(hits(atlas, [0.001, 0], 0.0001).length, 1);
  assert.ok(intersects(r, 0, 120, box));
  assert.ok(!intersects(r, 140, 500, box));
  assert.equal(drain(paint(atlas, box, 0.00002)).visible.size, 1);
});
test("frequency counts recordings, not laps, and resets on delete and restore", () => {
  const a = run(1),
    b = run(2);
  for (const runs of [[a, b], [a], [], [run(1), run(2)]]) {
    const scene = drain(paint(drain(indexRuns(runs)), box, 0.00002));
    assert.equal(scene.visible.size, runs.length);
    assert.equal(scene.lines[1].length > 0, runs.length === 2);
    assert.equal(scene.lines[0].length > 0, runs.length === 1);
  }
});
test("gaps, invalid fixes and empty histories", () => {
  const a = run(1);
  a.points[1].lat = NaN;
  a.points[3].t = 300;
  a.points.pop();
  assert.equal(drain(indexRuns([a])).tracks.size, 0);
  assert.ok(Math.abs(geographic(project(153, -27))[1] + 27) < 1e-9);
});
