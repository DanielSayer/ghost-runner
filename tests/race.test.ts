import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Encoder } from "@garmin/fitsdk";
import { gpx, fit } from "../src/imports/decode";
import { mergeRuns } from "../src/library/mergeRuns";
import { compare } from "../src/engine/alignment";
import { track } from "../src/engine/recording";
import { sample } from "../src/engine/sampling";
const [a, b] = ["a", "b"].map((id) =>
  gpx(id, readFileSync("fixtures/loop-run-" + id + ".gpx", "utf8")),
);
test("drifted GPX loop matches, lead reverses on swap", () => {
  const race = compare(a, b);
  assert.ok(race.matches);
  assert.ok(Math.abs(race.gap(a.distance / 2) - 10) < 3);
  assert.equal(race.gap(a.distance), 20);
  assert.equal(compare(b, a).gap(b.distance), -20);
  assert.equal(sample(a, "t", 4).d, a.points[1].d / 2);
});
test("invalid tracks are rejected", () => {
  assert.throws(() => gpx("invalid", "<gpx/>"));
  assert.throws(() => fit("invalid", new Uint8Array(20)));
  assert.throws(() => track("bad", [a.points[1], a.points[0]]));
});
test("out and back keeps return leg", () => {
  const run = track(
    "return",
    [0, 0.001, 0.002, 0.001, 0].map((lon, i) => ({ lat: 0, lon, t: i * 30 })),
  );
  assert.ok(Math.abs(compare(run, run).gap(run.distance * 0.75)) < 0.01);
});
test("FIT round trip converts semicircles and timestamps", () => {
  const e = new Encoder();
  for (const p of a.points) {
    const record = {
      mesgNum: 20,
      timestamp: new Date((p.t + a.start) * 1000),
      positionLat: Math.round((p.lat * 2 ** 31) / 180),
      positionLong: Math.round((p.lon * 2 ** 31) / 180),
    };
    e.writeMesg(record);
  }
  const run = fit("fit", e.close());
  assert.ok(compare(a, run).matches);
  assert.equal(run.start, a.start);
  assert.equal(run.duration, 300);
  assert.equal(run.points.length, a.points.length);
  const halfSemicircleUnit = 180 / 2 ** 32;
  for (const [i, point] of run.points.entries()) {
    const original = a.points[i];
    assert.equal(point.t, original.t);
    assert.ok(Math.abs(point.lat - original.lat) <= halfSemicircleUnit);
    assert.ok(Math.abs(point.lon - original.lon) <= halfSemicircleUnit);
  }
});

test("ghost marker maps back to the aligned position", () => {
  const race = compare(a, b);
  for (const f of [0, 0.2, 0.5, 0.9, 1]) {
    const d = a.distance * f;
    assert.ok(Math.abs(race.courseDistance(race.ghostDistance(d)) - d) < 1);
  }
});

test("refresh upgrades only identical timed fixes and preserves saved names", () => {
  const old = { ...a, gpsStart: undefined, gpsEnd: undefined };
  const updated = track(
    "renamed",
    a.points.map((p) => ({ ...p, t: p.t + a.start })),
    {
      start: a.start - 1,
      elapsed: 303,
      timer: 300,
    },
  );
  const saved = [old, b];
  const next = mergeRuns(saved, [updated, updated]);
  assert.equal(next.length, 2);
  assert.equal(next[0].name, a.name);
  assert.equal(next[0].duration, 303);
  assert.equal(next[1], b);
  assert.equal(old.duration, 300);
  const changed = {
    ...updated,
    points: updated.points.map((p, i) =>
      i === 2 ? { ...p, lat: p.lat + 0.00001 } : p,
    ),
  };
  assert.equal(mergeRuns(saved, [changed]).length, 3);
  const retimed = {
    ...updated,
    points: updated.points.map((p, i) => (i === 2 ? { ...p, t: p.t + 1 } : p)),
  };
  assert.equal(mergeRuns(saved, [retimed]).length, 3);
});

test("unobserved session edges are flagged and long tails prevent matching", () => {
  const extended = track("tail", a.points, {
    start: 0,
    elapsed: a.duration + 45,
  });
  assert.match(extended.warning ?? "", /GPS gap/);
  assert.equal(compare(a, extended).matches, false);
});

test("coverage rejection defers projection and retains mismatch mapping", () => {
  const elsewhere = track(
    "far away",
    b.points.map((p) => ({ ...p, lat: p.lat + 1 })),
  );
  let interiorReads = 0;
  const interior = elsewhere.points[1];
  Object.defineProperty(elsewhere.points, 1, {
    get() {
      interiorReads++;
      return interior;
    },
  });

  const alignment = compare(a, elsewhere);
  assert.equal(alignment.matches, false);
  assert.equal(alignment.reason, "Start points are too far apart.");
  assert.equal(interiorReads, 0);
  assert.equal(alignment.ghostDistance(a.distance), elsewhere.distance);
  assert.equal(alignment.gap(a.distance), elsewhere.duration - a.duration);
  assert.ok(interiorReads > 0);
  const readsAfterProjection = interiorReads;
  alignment.ghostDistance(a.distance / 2);
  assert.equal(interiorReads, readsAfterProjection);
});
