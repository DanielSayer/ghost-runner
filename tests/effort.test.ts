import { test } from "node:test";
import assert from "node:assert/strict";
import { clipEffort } from "../src/engine/effort";
import { compare } from "../src/engine/alignment";
import { track } from "../src/engine/recording";
import { bookmark, restore } from "../src/library/replayBookmark";
import { decodeRuns } from "../src/library/decodeRuns";

const source = track(
  "Park",
  Array.from({ length: 161 }, (_, i) => {
    const angle = (i * Math.PI) / 40;
    return {
      lat: Math.sin(angle) * 0.0006,
      lon: Math.cos(angle) * 0.0006,
      t: 500 + i * 2 + Math.max(0, i - 80) * 0.25,
      hr: 140,
    };
  }),
  { start: 494, elapsed: 353, avgHr: 141 },
);
function lap(i: number) {
  const a = source.points[80 * i],
    b = source.points[80 * (i + 1)];
  return clipEffort(
    { source, from: a.d, to: b.d, start: a.t, end: b.t, uncertain: false },
    "Lap " + (i + 1),
  );
}
test("two attempts from one activity race from zero without leaking session edges", () => {
  const a = lap(0),
    b = lap(1);
  assert.equal(a.duration, 160);
  assert.equal(b.duration, 180);
  assert.equal(b.points[0].t, 0);
  assert.equal(b.points[0].d, 0);
  assert.equal(b.session, undefined);
  assert.equal(b.points[10].hr, 140);
  const race = compare(a, b);
  assert.ok(race.matches, race.reason);
  assert.equal(race.gap(0), 0);
  assert.equal(race.gap(a.distance), 20);
  assert.throws(() => decodeRuns(JSON.stringify([b])));
});
test("effort recipes restore same-run swaps without copying tracks or accepting stale timings", () => {
  const saved = bookmark([lap(1), lap(0)], 200);
  assert.ok(!JSON.stringify(saved).includes("points"));
  const resumed = restore([{ ...source, name: "Renamed" }], saved);
  assert.equal(resumed?.time, 180);
  assert.deepEqual(
    resumed?.pair.map(({ effort, duration }) => [
      effort?.from, effort?.to, effort?.start, effort?.end, duration,
    ]),
    [
      [source.points[80].d, source.distance, 166, 346, 180],
      [0, source.points[80].d, 6, 166, 160],
    ],
  );
  assert.equal(restore([], saved), undefined);
  assert.equal(restore([{ ...source, duration: 354 }], saved), undefined);
  assert.equal(restore([source], bookmark([lap(0), lap(0)], 0)), undefined);
});
