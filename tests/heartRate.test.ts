// Heart rate import and storage. Synthetic equatorial route, invented times.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Encoder } from "@garmin/fitsdk";
import { gpx, fit } from "../src/imports/decode";
import { mergeRuns } from "../src/library/mergeRuns";
import { sample } from "../src/engine/sampling";
import { track } from "../src/engine/recording";
import type { Fix } from "../src/engine/recording";
import { identity } from "../src/engine/recording";
import { batch } from "../src/library/catalog";
import { decodeRuns } from "../src/library/decodeRuns";

const T0 = 1_600_000_000;
const fixes: Fix[] = Array.from({ length: 11 }, (_, i) => ({
  lat: 0,
  lon: i / 10000,
  t: T0 + i * 10,
  hr: 120 + i,
}));
const iso = (t: number) => new Date(t * 1000).toISOString();
const gpxDoc = (ext: (f: Fix, i: number) => string) =>
  `<?xml version="1.0"?><gpx xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1"><trk><trkseg>${fixes
    .map(
      (f, i) =>
        `<trkpt lat="${f.lat}" lon="${f.lon}"><time>${iso(f.t)}</time>${ext(f, i)}</trkpt>`,
    )
    .join("")}</trkseg></trk></gpx>`;
const garmin = (f: Fix) =>
  `<extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${f.hr}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions>`;
const plain = () => "";

function fitFile(hr: boolean, session = true) {
  const e = new Encoder();
  for (const f of fixes) {
    const record = {
      mesgNum: 20,
      timestamp: new Date(f.t * 1000),
      positionLat: Math.round((f.lat * 2 ** 31) / 180),
      positionLong: Math.round((f.lon * 2 ** 31) / 180),
      ...(hr ? { heartRate: f.hr } : {}),
    };
    e.writeMesg(record);
  }
  const summary = {
    mesgNum: 18,
    timestamp: new Date((T0 + 100) * 1000),
    startTime: new Date(T0 * 1000),
    totalElapsedTime: 100,
    totalTimerTime: 100,
    totalDistance: 111,
    ...(hr ? { avgHeartRate: 125, maxHeartRate: 130 } : {}),
  };
  if (session) e.writeMesg(summary);
  return e.close();
}

test("GPX reads Garmin and bare heart rate extensions", () => {
  const run = gpx("hr", gpxDoc(garmin));
  assert.deepEqual(
    run.points.map((p) => p.hr),
    fixes.map((f) => f.hr),
  );
  const bare = gpx(
    "bare",
    gpxDoc((f, i) =>
      i % 2 ? `<extensions><heartrate>${f.hr}</heartrate></extensions>` : "",
    ),
  );
  assert.equal(bare.points[1].hr, 121);
  assert.ok(!("hr" in bare.points[0]));
});

test("GPX without heart rate stays unchanged and drops invalid bpm", () => {
  const run = gpx("plain", gpxDoc(plain));
  assert.ok(run.points.every((p) => !("hr" in p)));
  const bad = gpx(
    "bad",
    gpxDoc(
      (_, i) =>
        `<extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${["0", "255", "abc", "-5"][i % 4]}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions>`,
    ),
  );
  assert.ok(bad.points.every((p) => !("hr" in p)));
});

test("FIT reads record and session heart rate", () => {
  const run = fit("hr", fitFile(true));
  assert.deepEqual(
    run.points.map((p) => p.hr),
    fixes.map((f) => f.hr),
  );
  assert.equal(run.session?.avgHr, 125);
  assert.equal(run.session?.maxHr, 130);
  const none = fit("none", fitFile(false));
  assert.ok(none.points.every((p) => !("hr" in p)));
  assert.ok(!("avgHr" in none.session!) && !("maxHr" in none.session!));
});

test("sample interpolates heart rate only between measured fixes", () => {
  const run = track("hr", fixes);
  assert.equal(sample(run, "t", 15).hr, 121.5);
  const gap = track(
    "gap",
    fixes.map(({ hr, ...f }, i) => (i === 2 ? f : { ...f, hr })),
  );
  assert.equal(sample(gap, "t", 15).hr, undefined);
  assert.equal(sample(gap, "t", 5).hr, 120.5);
});

test("heart rate survives storage and invalid saved bpm is rejected", () => {
  const run = fit("hr", fitFile(true));
  const [back] = decodeRuns(JSON.stringify([run]));
  assert.deepEqual(back, JSON.parse(JSON.stringify(run)));
  assert.equal(back.points[3].hr, 123);
  assert.equal(back.session?.maxHr, 130);
  // Saves from before heart rate support still load.
  const legacy = fit("old", fitFile(false));
  assert.equal(decodeRuns(JSON.stringify([legacy])).length, 1);
  const corrupt = {
    ...run,
    points: run.points.map((p) => ({ ...p, hr: "x" })),
  };
  assert.throws(() => decodeRuns(JSON.stringify([corrupt])));
  const badSession = {
    ...run,
    session: { ...run.session, avgHr: null, maxHr: -1 },
  };
  assert.throws(() => decodeRuns(JSON.stringify([badSession])));
});

test("re-import enriches saved run with heart rate and keeps its identity", () => {
  const saved = { ...fit("My name", fitFile(false)) };
  const other = track(
    "other",
    fixes.map((f) => ({ ...f, lat: 1, t: f.t + 9999 })),
  );
  const id = identity(saved);
  const result = batch(
    [other, saved],
    [{ name: "hr.fit", run: fit("hr.fit", fitFile(true)) }],
  );
  assert.deepEqual(
    result.outcomes.map((o) => o.status),
    ["Refreshed"],
  );
  const enriched = result.runs[1];
  assert.equal(result.runs[0], other);
  assert.equal(enriched.name, "My name");
  assert.equal(enriched.points[4].hr, 124);
  assert.equal(enriched.session?.avgHr, 125);
  assert.equal(enriched.session?.timer, 100);
  assert.equal(identity(enriched), id);
  // Same file again, or an older HR-less copy, changes nothing.
  for (const again of [fitFile(true), fitFile(false)]) {
    const next = batch(result.runs, [
      { name: "again", run: fit("again", again) },
    ]);
    assert.deepEqual(
      next.outcomes.map((o) => o.status),
      ["Already saved"],
    );
    assert.equal(next.runs, result.runs);
  }
});

// Same timed coordinates decoded from different sources (e.g. watch file vs
// an HR-bearing export with identical fixes).
const bare = fixes.map(({ hr: _, ...f }) => f);
const watch = { start: T0 - 2, elapsed: 104, timer: 100, distance: 111 };

test("HR-only copy enriches a watch-timed run without losing timing", () => {
  const saved = track("watch", bare, watch);
  const [merged] = mergeRuns([saved], [track("hr.gpx", fixes)]);
  assert.notEqual(merged, saved);
  assert.equal(merged.name, "watch");
  assert.ok(merged.watchTime);
  assert.equal(merged.duration, 104);
  assert.deepEqual(merged.session, saved.session);
  assert.equal(merged.points[10].hr, 130);
  assert.equal(merged.points[10].t, saved.points[10].t);
});

test("legacy upgrade keeps heart rate the old save already had", () => {
  const { gpsStart: _a, gpsEnd: _b, ...legacy } = track("saved", fixes);
  const [merged] = mergeRuns(
    [legacy],
    [track("watch", bare, { ...watch, avgHr: 125 })],
  );
  assert.equal(merged.name, "saved");
  assert.equal(merged.gpsStart, T0);
  assert.equal(merged.duration, 104);
  assert.equal(merged.session?.avgHr, 125);
  assert.equal(merged.points[7].hr, 127);
  assert.equal(merged.points[7].t, 72);
});

test("session heart rate fills in without overwriting saved values", () => {
  const saved = track("saved", fixes, { ...watch, maxHr: 140 });
  const [merged] = mergeRuns(
    [saved],
    [track("new", fixes, { ...watch, avgHr: 125, maxHr: 150 })],
  );
  assert.equal(merged.session?.avgHr, 125);
  assert.equal(merged.session?.maxHr, 140);
  assert.equal(mergeRuns([merged], [track("again", fixes, watch)])[0], merged);
});
