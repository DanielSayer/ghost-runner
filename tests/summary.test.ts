import { test } from "node:test";
import assert from "node:assert/strict";
import type { Run } from "../src/engine/recording";
import { summarise } from "../src/summary/summary";

type P = { t: number; d: number; hr?: number };
function run(points: P[], extra: Partial<Run> = {}): Run {
  const last = points[points.length - 1];
  return {
    name: "synthetic",
    start: 0,
    distance: last.d,
    duration: last.t,
    points: points.map((p) => ({ lat: 0, lon: 0, ...p })),
    ...extra,
  };
}
const near = (a: number, b: number) =>
  assert.ok(Math.abs(a - b) < 1e-9, a + " ≠ " + b);

test("km splits interpolate boundaries and keep partial", () => {
  const s = summarise(
    run([
      { t: 0, d: 0 },
      { t: 400, d: 800 },
      { t: 700, d: 1400 }, // 1 km at t=500
      { t: 1250, d: 2500 }, // 2 km at t=1000
    ]),
  );
  near(s.pace, 1250 / 2.5);
  assert.equal(s.splits.length, 3);
  assert.deepEqual(
    s.splits.map((x) => [x.distance, x.time]),
    [
      [1000, 500],
      [1000, 500],
      [500, 250],
    ],
  );
  near(s.splits[2].pace, 500);
  assert.equal(s.avgHr, undefined);
  assert.equal(s.maxHr, undefined);
  assert.ok(s.splits.every((x) => x.avgHr === undefined));
});

test("one segment crossing several km and watch time outside GPS", () => {
  const s = summarise(
    run(
      [
        { t: 10, d: 0 },
        { t: 610, d: 3000 },
      ],
      { duration: 640, distance: 3000 },
    ),
  );
  assert.deepEqual(
    s.splits.map((x) => [x.distance, x.time]),
    [
      [1000, 210],
      [1000, 200],
      [1000, 230],
    ],
  );
  near(
    s.splits.reduce((a, x) => a + x.time, 0),
    640,
  );
});

test("heart rate time-weighted, missing and session overrides", () => {
  const pts = [
    { t: 0, d: 0, hr: 100 },
    { t: 300, d: 1000, hr: 140 },
    { t: 400, d: 1200 }, // missing hr uses neighbour
    { t: 600, d: 1500, hr: NaN },
  ];
  const s = summarise(run(pts));
  near(s.splits[0].avgHr!, 120);
  near(s.splits[1].avgHr!, 140);
  near(s.avgHr!, (120 * 300 + 140 * 100) / 400);
  assert.equal(s.maxHr, 140);
  const o = summarise(run(pts, { session: { avgHr: 130, maxHr: 170 } }));
  assert.equal(o.avgHr, 130);
  assert.equal(o.maxHr, 170);
});

test("a rising heart rate is split at the kilometre boundary", () => {
  const s = summarise(
    run([
      { t: 0, d: 0, hr: 120 },
      { t: 600, d: 2000, hr: 160 },
    ]),
  );
  assert.deepEqual(
    s.splits.map((split) => split.avgHr),
    [130, 150],
  );
  assert.equal(s.avgHr, 140);
});

test("short and empty runs stay finite", () => {
  const s = summarise(
    run([
      { t: 0, d: 0 },
      { t: 60, d: 200 },
    ]),
  );
  assert.deepEqual(s.splits, [{ distance: 200, time: 60, pace: 300 }]);
  const z = summarise({
    name: "z",
    start: 0,
    distance: 0,
    duration: 0,
    points: [],
  });
  assert.equal(z.pace, 0);
  assert.deepEqual(z.splits, [{ distance: 0, time: 0, pace: 0 }]);
});

test("exact km end folds trailing time and hr into last split", () => {
  const s = summarise(
    run(
      [
        { t: 0, d: 0, hr: 120 },
        { t: 300, d: 1000, hr: 120 },
        { t: 320, d: 1000, hr: 180 },
      ],
      { duration: 330 },
    ),
  );
  assert.equal(s.splits.length, 1);
  assert.equal(s.splits[0].time, 330);
  near(s.splits[0].avgHr!, (120 * 300 + 150 * 20) / 320);
  assert.equal(s.maxHr, 180);
});
