import { test } from "node:test";
import assert from "node:assert/strict";
import {
  analyse,
  sectionPoints,
  gainSections,
  signed,
  duration,
} from "../src/engine/analysis";
import { track } from "../src/engine/recording";
const run = track(
  "test",
  [0, 1, 2, 2.5].map((km, i) => ({
    lat: 0,
    lon: (km * 1000) / 111195,
    t: [0, 300, 580, 750][i],
  })),
);
test("split changes add to the finish gap and highlight both directions", () => {
  const a = analyse(run, (d) => (d <= 1000 ? d / 100 : 10 - (d - 1000) / 50));
  assert.equal(a.best?.index, 0);
  assert.equal(a.worst?.index, 1);
  assert.equal(a.splits[1].ghost, 260);
  assert.equal(
    a.splits.reduce((s, x) => s + x.gain, 0),
    -20,
  );
  const last = a.splits[2];
  assert.equal(last.start, 580);
  assert.equal(last.end, 750);
  assert.deepEqual(
    sectionPoints(run, last).map((p) => p.d),
    [2000, 2500],
  );
});
test("ties and one-sided races do not manufacture highlights", () => {
  const tie = analyse(run, () => 0);
  assert.equal(tie.best, undefined);
  assert.equal(tie.worst, undefined);
  assert.equal(analyse(run, (d) => d / 10).worst, undefined);
  assert.equal(analyse(run, (d) => -d / 10).best, undefined);
});
test("display gaps across the minute boundary", () => {
  assert.equal(duration(127), "2:07");
  assert.equal(signed(-86), "−1:26");
  assert.equal(signed(59.8), "+1:00");
  assert.equal(signed(-0.2), "0s");
});

test("overlay sections interpolate edges and join adjacent gains only once", () => {
  const paused = track(
    "pause",
    [0, 1, 1, 1.5, 2, 2, 3].map((km, i) => ({
      lat: 0,
      lon: (km * 1000) / 111195,
      t: i * 60,
    })),
  );
  assert.deepEqual(
    sectionPoints(paused, { from: 1000, to: 2000 }).map((p) => p.d),
    [1000, 1500, 2000],
  );
  assert.deepEqual(
    sectionPoints(paused, { from: 1250, to: 1750 }).map((p) => [p.d, p.t]),
    [
      [1250, 150],
      [1500, 180],
      [1750, 210],
    ],
  );
  const layers = gainSections(paused, analyse(paused, (d) => d / 100).splits);
  assert.equal(layers.length, 1);
  assert.deepEqual(
    layers[0].points.map((p) => p.d),
    [0, 1000, 1500, 2000, 3000],
  );
});
