import { test } from "node:test";
import assert from "node:assert/strict";
import { track } from "../src/engine/recording";
import {
  initialSpan,
  minimumSpan,
  moveBoundary,
  readDraft,
  slice,
  spanName,
  spanSummary,
  toDraft,
  trace,
  usable,
} from "../src/segments/editorSpan";

const run = (metres: number, fixes = 101) =>
  track(
    "synthetic",
    Array.from({ length: fixes }, (_, i) => ({
      lat: 0,
      lon: (metres * i) / (fixes - 1) / 111195,
      t: (metres * i) / (fixes - 1) / 4,
    })),
  );

test("defaults to the first km or the whole shorter run", () => {
  assert.deepEqual(initialSpan(8042.6), { from: 0, to: 1000 });
  assert.deepEqual(initialSpan(640.4), { from: 0, to: 640.4 });
  assert.equal(usable(run(90)), false);
  assert.equal(usable(run(120)), true);
});

test("every slider position is a valid segment of the run", () => {
  for (const distance of [100, 100.6, 640.4, 5023.7, 42195.5])
    for (const key of ["from", "to"] as const)
      for (let i = -1; i <= 101; i++) {
        const base = initialSpan(distance);
        const s = moveBoundary(distance, base, key, (distance * i) / 100);
        assert.ok(s.from >= 0 && s.to <= distance, `${distance} ${key} ${i}`);
        assert.ok(s.to - s.from >= minimumSpan, `${distance} ${key} ${i}`);
        assert.deepEqual(readDraft(distance, toDraft(s)).span, s);
      }
});

test("pushes the other boundary only when needed", () => {
  const base = { from: 500, to: 1500 };
  assert.deepEqual(moveBoundary(5000, base, "from", 1000), {
    from: 1000,
    to: 1500,
  });
  assert.deepEqual(moveBoundary(5000, base, "from", 2000), {
    from: 2000,
    to: 2100,
  });
  assert.deepEqual(moveBoundary(5000, base, "to", 300), { from: 200, to: 300 });
});

test("typed metres are used exactly or explained", () => {
  const read = (from: string, to: string) => readDraft(5023.7, { from, to });
  assert.deepEqual(read("0", "5024").span, { from: 0, to: 5023.7 });
  assert.deepEqual(read("1234", "5001").span, { from: 1234, to: 5001 });
  assert.match(read("0", "5025").error!, /5024 m/);
  assert.match(read("900", "800").error!, /before/);
  assert.match(read("900", "999").error!, /100 m/);
  for (const bad of ["", "1.5", "-1", "1e3"])
    assert.match(read(bad, "1000").error!, /whole metres/);
});

test("names and summarises a span", () => {
  assert.equal(spanName({ from: 0, to: 1000 }), "0–1 km");
  assert.equal(spanName({ from: 1250, to: 5023.7 }), "1.25–5.02 km");
  const s = spanSummary(run(2000), { from: 500, to: 1500 });
  assert.deepEqual(s, { length: "1000 m", pace: "4:10 · 4:10/km" });
});
test("whole recording preview excludes time before and after the observed route", () => {
  const source = run(1000);
  const extended = {
    ...source,
    duration: 300,
    points: source.points.map((p) => ({ ...p, t: p.t + 20 })),
  };
  assert.deepEqual(
    spanSummary(extended, initialSpan(extended.distance)),
    spanSummary(source, initialSpan(source.distance)),
  );
});

test("preview keeps exact boundaries and zoomed detail on long runs", () => {
  const long = run(40000, 12001);
  const span = { from: 1001, to: 1101 };
  const coarse = trace(long.points, 1200);
  const zoomed = trace(long.points, 1200, span);
  assert.ok(coarse.length <= 1202 && zoomed.length <= 2402);
  const drawn = slice(long, zoomed, span);
  assert.ok(Math.abs(drawn[0].d - 1001) < 1e-6);
  assert.ok(Math.abs(drawn.at(-1)!.d - 1101) < 1e-6);
  assert.ok(drawn.length > slice(long, coarse, span).length * 3);
});
