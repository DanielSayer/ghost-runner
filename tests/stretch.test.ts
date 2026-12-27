import { test } from "node:test";
import assert from "node:assert/strict";
import { track } from "../src/engine/recording";
import { customBounds } from "../src/replay/customBounds";
import { compare } from "../src/engine/alignment";
import {
  granular,
  stretch,
  changeLabel,
  preciseTime,
  playbackWindow,
} from "../src/engine/stretch";
const make = (distances: number[], times: number[]) =>
  track(
    "synthetic",
    distances.map((d, i) => ({ lat: 0, lon: d / 111195, t: times[i] })),
  );
test("fine splits retain every final metre, including short tracks", () => {
  const run = make([0, 1040], [0, 300]);
  for (const length of [100, 250, 500, 1000]) {
    const a = granular(run, (d) => -d / 100, length);
    assert.equal(a.values.length, 201);
    assert.equal(a.values[200], -run.distance / 100);
    assert.equal(a.splits.length, Math.ceil(run.distance / length));
    assert.equal(a.splits.at(-1)!.to, run.distance);
    assert.ok(Math.abs(a.splits.reduce((s, x) => s + x.gain, 0) + 10.4) < 1e-6);
  }
  assert.equal(granular(make([0, 70], [0, 30]), () => 0).splits.length, 1);
});
test("rolling loss spans a split boundary, ties choose earliest window", () => {
  const run = make([0, 750, 1250, 2500], [0, 225, 400, 800]);
  const gap = (d: number) => (d <= 750 ? 0 : d < 1250 ? -(d - 750) / 10 : -50);
  const a = granular(run, gap, 1000, [0, 750, 1250, 2500]);
  assert.equal(a.worst!.from, 250);
  assert.equal(a.worst!.gain, -50);
  assert.ok(a.splits.every((s) => s.gain > -50));
  assert.equal(granular(run, () => 0).worst, undefined);
  assert.equal(granular(run, (d) => d / 100).worst, undefined);
});
test("custom reversed/clamped endpoints, fractions and cumulative lead", () => {
  const run = make([0, 2000], [0, 600]);
  const s = stretch(run, (d) => 20 - d / 100, 1000, 500);
  assert.equal(s.from, 500);
  assert.equal(s.to, 1000);
  assert.equal(s.before, 15);
  assert.equal(s.after, 10);
  assert.equal(s.gain, -5);
  assert.equal(s.elapsed, 150);
  assert.equal(s.ghost, 145);
  const full = stretch(run, () => 0, -10, 99999);
  assert.equal(full.from, 0);
  assert.equal(full.to, run.distance);
  assert.equal(changeLabel(-0.04), "Level");
  assert.equal(changeLabel(-0.14), "0.1s lost");
  assert.equal(preciseTime(59.96), "1:00.0");
});
test("aligned timing knots find extrema and swaps reverse changes", () => {
  const a = make([0, 750, 1250, 2500], [0, 225, 425, 800]);
  const b = make([0, 750, 1250, 2500], [0, 225, 375, 750]);
  const ab = compare(a, b),
    ba = compare(b, a);
  const x = granular(a, ab.gap, 1000, ab.analysisKnots());
  assert.ok(Math.abs(x.worst!.gain + 50) < 0.01);
  assert.ok(
    Math.abs(
      stretch(a, ab.gap, 750, 1250).gain + stretch(b, ba.gap, 750, 1250).gain,
    ) < 0.01,
  );
});

test("stretch playback includes both crossings for ahead, behind and swapped leads", () => {
  const run = make([0, 2000], [0, 600]);
  const behind = stretch(run, () => -20, 500, 1000);
  assert.deepEqual(playbackWindow(behind), { start: 130, end: 300 });
  const ahead = stretch(run, () => 20, 500, 1000);
  assert.deepEqual(playbackWindow(ahead), { start: 150, end: 320 });
  const crossing = stretch(run, (d) => 75 - d / 10, 500, 1000);
  assert.deepEqual(playbackWindow(crossing), { start: 150, end: 300 });
});
test("custom drafts must span ground after rounding the finish", () => {
  assert.equal(customBounds("100.4", "100.8", 100.2), undefined);
  assert.equal(customBounds("100.2", "101", 100.2), undefined);
  assert.equal(customBounds("", "101", 100.2), undefined);
  assert.equal(customBounds("99", "102", 100.2), undefined);
  assert.deepEqual(customBounds("99.5", "101", 100.6), {
    from: 99.5,
    to: 100.6,
  });
});
test("continuous rolling knot search agrees with a dense independent scan", () => {
  const run = make([0, 325, 725, 1150, 1500], [0, 95, 235, 345, 450]);
  const knots = [0, 325, 725, 1150, 1500],
    values = [0, 3, -12, 8, -2];
  const gap = (d: number) => {
    let i = 0;
    while (i < knots.length - 2 && d > knots[i + 1]) i++;
    return (
      values[i] +
      ((values[i + 1] - values[i]) * (d - knots[i])) / (knots[i + 1] - knots[i])
    );
  };
  for (const n of [100, 250, 500, 1000]) {
    const found = granular(run, gap, n, knots).worst?.gain;
    let brute = Infinity;
    for (let d = 0; d <= run.distance - n; d += 0.5)
      brute = Math.min(brute, gap(d + n) - gap(d));
    if (brute >= -0.05) assert.equal(found, undefined);
    else assert.ok(Math.abs(found! - brute) < 0.03);
  }
});
