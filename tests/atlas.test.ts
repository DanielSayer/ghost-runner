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

test("buffered panning reuses geometry but lists only the current viewport", () => {
  const r = run(1);
  const runs = [r];
  const atlas = drain(indexRuns(runs));
  assert.equal(drain(indexRuns(runs)), atlas);
  const first = drain(paint(atlas, [-0.001, -0.0001, 0.005, 0.002], 0.0001));
  const shifted = drain(paint(atlas, [-0.001, 0.0001, 0.005, 0.0022], 0.0001));
  assert.equal(first.lines, shifted.lines);
  assert.equal(first.visible.size, 1);
  assert.equal(shifted.visible.size, 0);
  const renamed = { ...r, name: "New name" };
  const updated = drain(indexRuns([renamed]));
  assert.equal(updated.tracks.get(renamed), atlas.tracks.get(r));
  assert.equal(hits(updated, [0.001, 0], 0.0001)[0].run, renamed);
});
test("distant short paths keep their heat band and dense grids stay bounded", () => {
  const atlas = drain(indexRuns(Array.from({ length: 10 }, (_, i) => run(i))));
  assert.ok(drain(paint(atlas, [-1, -1, 1, 1], 0.02)).lines[3].length);
  const tracks = Array.from({ length: 80 }, (_, i) => {
    const r = run(i);
    for (const p of r.points) p.lat = i * 0.00005;
    return r;
  });
  const scene = drain(
    paint(drain(indexRuns(tracks)), [-0.001, -0.001, 0.005, 0.005], 0.00002),
  );
  assert.ok(scene.lines.flat().length <= 6000);
  assert.equal(scene.visible.size, 80);
});

test("ten laps heat the oval ten times but count as one unique run", () => {
  const oval = run(1);
  oval.points = Array.from({ length: 641 }, (_, i) => {
    const angle = ((i % 64) * Math.PI) / 32;
    return {
      lat: 0.0004 * Math.sin(angle),
      lon: 0.0007 * Math.cos(angle),
      t: i,
      d: i * 6,
    };
  });
  oval.distance = 3840;
  oval.duration = 640;
  const atlas = drain(indexRuns([oval]));
  const bounds: Box = [-0.001, -0.001, 0.001, 0.001];
  const scene = drain(paint(atlas, bounds, 0.00003));
  assert.ok(scene.lines[0].length > 0);
  assert.deepEqual(scene.lines[0], scene.passLines[3]);
  assert.equal(scene.lines.flat().length, scene.lines[0].length);
  assert.equal(drain(paint(atlas, bounds, 0.00003)).passLines, scene.passLines);
});
test("a return trip adds another pass while stationary fixes add none", () => {
  const r = run(1);
  const bounds: Box = [0.0019, -0.001, 0.0021, 0.001];
  const draw = (trip: typeof r) =>
    drain(paint(drain(indexRuns([trip])), bounds, 0.00002));
  const scene = draw(r);
  assert.ok(scene.lines[0].length > 0);
  assert.deepEqual(scene.lines[0], scene.passLines[1]);
  const paused = run(1);
  paused.points = [
    ...r.points.slice(0, 2),
    ...Array.from({ length: 20 }, (_, i) => ({ ...r.points[1], t: 26 + i })),
    ...r.points.slice(2).map((p) => ({ ...p, t: p.t + 20 })),
  ];
  paused.duration += 20;
  assert.deepEqual(draw(paused).passLines, scene.passLines);
});
