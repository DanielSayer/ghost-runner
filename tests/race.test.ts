import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Encoder } from "@garmin/fitsdk";
import { gpx, fit } from "../src/imports/decode";
import { mergeRuns } from "../src/library/mergeRuns";
import { compare } from "../src/engine/alignment";
import { identity, track } from "../src/engine/recording";
import { batch } from "../src/library/catalog";
import { decodeRuns } from "../src/library/decodeRuns";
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

test("refresh upgrades the same recording and preserves saved names", () => {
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
  // A different start time is another run, even along the same line.
  const later = { ...updated, start: updated.start + 60, gpsStart: 60 };
  assert.equal(mergeRuns(saved, [later]).length, 3);
});

// A 20 minute run with a fix every second.
const watch = Array.from({ length: 1200 }, (_, i) => ({
  lat: -33.8 + Math.sin(i / 180) * 0.005,
  lon: 151.2 + Math.cos(i / 180) * 0.005,
  t: 1_700_000_000 + i,
}));
const session = { start: 1_699_999_998, elapsed: 1204, avgHr: 150 };

test("another export of a saved run adds sensors without duplicating or moving it", () => {
  const rounded = watch
    .filter((_, i) => i % 3 === 0)
    .map((p) => ({
      ...p,
      lat: Number(p.lat.toFixed(5)),
      lon: Number(p.lon.toFixed(5)),
    }));
  const original = track(
    "run.fit",
    watch.map((p) => ({ ...p, hr: 150 })),
    session,
  );
  const saved = track("Morning", rounded);
  const { runs, outcomes } = batch([saved], [{ name: "fit", run: original }]);
  assert.equal(runs.length, 1);
  assert.equal(outcomes[0].status, "Refreshed");
  assert.equal(outcomes[0].runId, identity(saved));
  assert.equal(identity(runs[0]), identity(saved));
  assert.equal(runs[0].name, "Morning");
  assert.equal(runs[0].distance, saved.distance);
  assert.equal(runs[0].duration, 1204);
  assert.equal(runs[0].session?.avgHr, 150);
  assert.ok(runs[0].points.every((p) => p.hr === 150));
  assert.equal(decodeRuns(JSON.stringify(runs)).length, 1);
  // The reverse order has nothing to add, as does a second attempt.
  assert.equal(mergeRuns([original], [saved])[0], original);
  assert.equal(mergeRuns(runs, [original])[0], runs[0]);
});

test("a watch clock that misses saved fixes leaves their times alone", () => {
  const saved = track("gpx", watch);
  const late = track("fit", watch.slice(5), {
    ...session,
    start: watch[5].t,
    elapsed: 1195,
  });
  const [run] = mergeRuns([saved], [late]);
  assert.equal(identity(run), identity(saved));
  assert.equal(run.start, saved.start);
  assert.equal(run.session?.avgHr, 150);
});

test("a partner running alongside stays a separate recording", () => {
  const partner = track(
    "partner",
    watch.map((p, i) => ({
      ...p,
      lat: p.lat + (2.5 + Math.sin(i / 20)) / 111195,
    })),
    session,
  );
  assert.equal(mergeRuns([track("me", watch, session)], [partner]).length, 2);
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
