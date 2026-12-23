import { test } from "node:test";
import assert from "node:assert/strict";
import { Encoder } from "@garmin/fitsdk";
import { fit } from "../src/imports/decode";
import { decodeRuns } from "../src/library/catalog";
import { mergeRuns } from "../src/library/mergeRuns";
import { heartTrace } from "../src/summary/heartTrace";

function recording(mode: "zones" | "session" | "none") {
  const e = new Encoder();
  for (let i = 0; i <= 10; i++) {
    const point = {
      mesgNum: 20,
      timestamp: new Date(1600000000000 + i * 10000),
      positionLat: 0,
      positionLong: i * 1000,
      heartRate: 110 + i * 5,
    };
    e.writeMesg(point);
  }
  const lap = { mesgNum: 216, referenceMesg: 19, timeInHrZone: [0, 10, 0] };
  e.writeMesg(lap);
  if (mode === "zones") {
    const zones = {
      mesgNum: 216,
      referenceMesg: 18,
      referenceIndex: 0,
      timeInHrZone: [5, 35, 60],
      hrZoneHighBoundary: [115, 130],
    };
    e.writeMesg(zones);
  }
  const session = {
    mesgNum: 18,
    totalElapsedTime: 100,
    ...(mode === "session" ? { timeInHrZone: [0, 45, 55] } : {}),
  };
  e.writeMesg(session);
  return fit("Test", e.close());
}

test("FIT session zones survive storage and refresh without counting laps", () => {
  const old = recording("none");
  assert.equal(old.session?.hrZones, undefined);
  const runs = mergeRuns([old], [recording("zones")]);
  assert.equal(runs.length, 1);
  assert.deepEqual(decodeRuns(JSON.stringify(runs))[0].session?.hrZones, {
    seconds: [5, 35, 60],
    boundaries: [115, 130],
  });
  assert.deepEqual(recording("session").session?.hrZones, {
    seconds: [0, 45, 55],
  });
});
test("heart trace breaks across missing measurements and hides absent data", () => {
  const run = recording("none");
  delete run.points[3].hr;
  assert.equal(heartTrace(run)?.path.match(/M/g)?.length, 2);
  for (const point of run.points) delete point.hr;
  assert.equal(heartTrace(run), undefined);
});

test("heart axis uses evenly spaced whole bpm labels with clearance for peaks", () => {
  const run = recording("none");
  run.points.forEach((p, i) => (p.hr = i ? 207 : 109));
  const trace = heartTrace(run)!;
  assert.ok(trace.high >= 211 && trace.low <= 105);
  assert.deepEqual(trace.ticks, [225, 195, 165, 135, 105]);
});
