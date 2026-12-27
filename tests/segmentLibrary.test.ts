import { test } from "node:test";
import assert from "node:assert/strict";
import { track } from "../src/engine/recording";
import {
  decodeSegments,
  definition,
  windows,
  best,
  duration,
} from "../src/segments/model";

const run = track(
  "Test",
  [0, 1, 2, 3].map((i) => ({ lat: i * 0.002, lon: 0, t: i * 40 })),
);
test("gate rests count in sequences despite GPS jitter, but excursions break them", () => {
  for (const rest of [15, 30, 60]) {
    for (const away of [false, true]) {
      const fixes = [
        { lat: 0, lon: 0.001, t: 0 },
        ...Array.from({ length: rest + 1 }, (_, i) => ({
          lat: 0,
          lon: away && i === 5 ? 0.0004 : (i % 2) * 0.00002,
          t: 100 + i,
        })),
        { lat: 0, lon: 0.001, t: 200 + rest },
      ];
      const source = track("Gate", fixes);
      const laps = [
        {
          source,
          start: 0,
          end: 100,
          from: 0,
          to: source.points[1].d,
          uncertain: false,
        },
        {
          source,
          start: 100 + rest,
          end: 200 + rest,
          from: source.points.at(-2)!.d,
          to: source.distance,
          uncertain: false,
        },
      ];
      const pairs = windows(laps, 2);
      assert.equal(pairs.length, away ? 0 : 1);
      if (!away) {
        assert.equal(duration(pairs[0]), 200 + rest);
        assert.equal(pairs[0].uncertain, false);
      }
    }
  }
});
test("segment records contain no track and retain boundaries on rename", () => {
  const span = { from: 100, to: 600 };
  const segment = definition(run, span, "  Hill ");
  assert.equal(segment.name, "Hill");
  const renamed = definition({ ...run, name: "New" }, span, "Other");
  assert.equal(renamed.sourceId, segment.sourceId);
  for (const { from, to } of [segment, renamed])
    assert.deepEqual({ from, to }, span);
  const raw = JSON.stringify([segment]);
  assert.equal(raw.includes("points"), false);
  assert.deepEqual(decodeSegments(raw), [segment]);
  for (const value of [[segment, segment], [{}], [{ ...segment, to: 8 }], null])
    assert.throws(() => decodeSegments(JSON.stringify(value)));
});
test("sliding sequences retain stops, exclude gaps from bests and never jump between runs or detached laps", () => {
  const laps = Array.from({ length: 5 }, (_, i) => ({
    source: run,
    start: 105 * i,
    end: 105 * i + [100, 100, 95, 100, 98][i],
    from: i * 400,
    to: (i + 1) * 400,
    uncertain: i === 1,
  }));
  const all = [
    ...laps,
    { ...laps[0], from: 2100, to: 2500 },
    { ...laps[0], source: { ...run }, from: 2500, to: 2900 },
  ];
  const pairs = windows(all, 2);
  assert.deepEqual(
    pairs.map((e) => e.number),
    [1, 2, 3, 4],
  );
  assert.deepEqual(
    pairs.map((pair) => [duration(pair), pair.uncertain]),
    [[205, true], [200, true], [205, false], [203, false]],
  );
  assert.equal(best(pairs), pairs[3]);
  assert.equal(windows(all, 5).length, 1);
  assert.equal(windows(all, 6).length, 0);
});
