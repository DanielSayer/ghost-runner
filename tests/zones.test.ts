import { test } from "node:test";
import assert from "node:assert/strict";
import { Encoder } from "@garmin/fitsdk";
import { fit } from "../src/imports/decode";
import { decodeRuns } from "../src/library/catalog";
import { mergeRuns } from "../src/library/mergeRuns";
import { heartTrace } from "../src/summary/heartTrace";

import { zoneLimits, zoneTimes } from "../src/summary/zoneTimes";

function recording(mode: "zones" | "session" | "none", fields = {}) {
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
    ...fields,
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

test("watch readings enrich old runs without overwriting names or duplicating activities", () => {
  const old = recording("none");
  old.name = "Saved";
  const fresh = recording("none", {
    sport: "running",
    avgCadence: 82,
    avgFractionalCadence: 0.5,
    maxCadence: 91,
    totalCycles: 140,
    totalCalories: 114,
    totalAscent: 0,
    totalDescent: 6,
    avgTemperature: -1,
    avgStepLength: 1210,
    avgPower: 210,
    avgStanceTime: 225,
    avgVerticalOscillation: 95,
    avgVerticalRatio: 7.8,
    minHeartRate: 90,
  });
  const runs = decodeRuns(JSON.stringify(mergeRuns([old], [fresh])));
  assert.equal(runs.length, 1);
  assert.equal(runs[0].name, "Saved");
  assert.deepEqual(runs[0].session, {
    elapsed: 100,
    avgSpm: 165,
    maxSpm: 182,
    steps: 280,
    calories: 114,
    ascent: 0,
    descent: 6,
    temperature: -1,
    stepLength: 1210,
    avgPower: 210,
    groundContact: 225,
    oscillation: 95,
    verticalRatio: 7.8,
    minHr: 90,
  });
  assert.equal(mergeRuns(runs, [fresh])[0], runs[0]);
  assert.equal(
    recording("none", { sport: "cycling", avgCadence: 82 }).session?.avgSpm,
    undefined,
  );
});
test("zone estimates include each starting bpm and skip missing or widely spaced samples", () => {
  const run = recording("none");
  const limits = zoneLimits("115 130, 150")!;
  assert.deepEqual(limits, [114, 129, 149]);
  assert.equal(zoneLimits("120 120"), undefined);
  assert.equal(zoneLimits("130 120"), undefined);
  assert.equal(zoneLimits("100 x"), undefined);
  assert.deepEqual(zoneTimes(run, limits).seconds, [10, 30, 40, 20]);
  delete run.points[5].hr;
  run.points.pop();
  run.points.at(-1)!.t += 1;
  assert.deepEqual(zoneTimes(run, limits).seconds, [10, 30, 20, 0]);
});
