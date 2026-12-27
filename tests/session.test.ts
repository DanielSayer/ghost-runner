// Synthetic FIT sessions only: invented coordinates on the equator, no personal data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Encoder } from "@garmin/fitsdk";
import { fit } from "../src/imports/decode";
import { compare } from "../src/engine/alignment";
import { sample } from "../src/engine/sampling";
import { clock } from "../src/engine/clock";
import { analyse } from "../src/engine/analysis";

const T0 = 1_700_000_000;
const semi = (deg: number) => Math.round((deg * 2 ** 31) / 180);
type Fix = { t: number; d: number };
type Session = {
  start?: number;
  elapsed?: number;
  timer?: number;
  distance?: number;
};

// Straight eastward line: d metres from origin at second t.
function line(distance: number, span: number): Fix[] {
  const n = Math.ceil(span / 10);
  return Array.from({ length: n + 1 }, (_, i) => ({
    t: Math.round((i * span) / n),
    d: (i * distance) / n,
  }));
}
function encode(fixes: Fix[], sessions: Session[]) {
  const e = new Encoder();
  for (const f of fixes) {
    const record = {
      mesgNum: 20,
      timestamp: new Date((T0 + f.t) * 1000),
      positionLat: 0,
      positionLong: semi(f.d / 111195),
    };
    e.writeMesg(record);
  }
  for (const s of sessions) {
    const session = {
      mesgNum: 18,
      timestamp: new Date((T0 + fixes[fixes.length - 1].t) * 1000),
      startTime: new Date((s.start ?? T0) * 1000),
      ...(s.elapsed != null && { totalElapsedTime: s.elapsed }),
      ...(s.timer != null && { totalTimerTime: s.timer }),
      ...(s.distance != null && { totalDistance: s.distance }),
    };
    e.writeMesg(session);
  }
  return e.close();
}
const finish = (run: ReturnType<typeof fit>) =>
  sample(run, "d", run.distance).t;
const near = (a: number, b: number, tol = 0.5) =>
  assert.ok(Math.abs(a - b) <= tol, `${a} ≉ ${b}`);

test("valid session elapsed sets duration, holding position over short tail", () => {
  const fixes = line(2030, 1414);
  const run = fit(
    "valid",
    encode(fixes, [{ elapsed: 1416, timer: 1416, distance: 2051 }]),
  );
  assert.equal(run.duration, 1416);
  assert.equal(finish(run), 1416);
  near(run.distance, 2030, 2);
  assert.deepEqual(run.session, {
    elapsed: 1416,
    timer: 1416,
    distance: 2051,
    start: T0,
  });
  assert.equal(run.gpsStart, T0);
  assert.equal(run.gpsEnd, T0 + 1414);
  near(sample(run, "t", 1415).d, run.distance, 0.01);
});

test("stationary pause stays in elapsed time but not timer time", () => {
  const moving = line(1000, 300);
  const paused = [310, 330, 350].map((t) => ({ t, d: 1000 }));
  const resumed = line(1000, 300).map((f) => ({ t: f.t + 360, d: f.d + 1000 }));
  const fixes = [...moving, ...paused, ...resumed];
  const run = fit(
    "pause",
    encode(fixes, [{ elapsed: 662, timer: 600, distance: 2000 }]),
  );
  assert.equal(run.duration, 662);
  assert.equal(run.session?.timer, 600);
  assert.equal(run.session?.elapsed, 662);
  assert.equal(finish(run), 662);
  near(sample(run, "t", 320).d, 1000, 1);
  near(sample(run, "t", 355).d, 1000, 1);
  near(sample(run, "d", 1500).t, 510, 1);
});

test("missing session falls back to first and last fixes", () => {
  const run = fit("missing", encode(line(2030, 1414), []));
  assert.equal(run.session, undefined);
  assert.equal(run.duration, 1414);
  assert.equal(finish(run), 1414);
  assert.equal(run.gpsStart, T0);
  assert.equal(run.gpsEnd, T0 + 1414);
});

test("elapsed shorter than the fixes is invalid and ignored", () => {
  const run = fit(
    "invalid",
    encode(line(2030, 1414), [{ elapsed: 1400, timer: 1400 }]),
  );
  assert.equal(run.duration, 1414);
  assert.equal(finish(run), 1414);
});

test("multiple sessions fall back to GPS bounds", () => {
  const run = fit(
    "multi",
    encode(line(2030, 1414), [
      { elapsed: 1416, timer: 1416 },
      { elapsed: 1420, timer: 1420 },
    ]),
  );
  assert.equal(run.session, undefined);
  assert.equal(run.duration, 1414);
  assert.equal(finish(run), 1414);
  assert.equal(run.gpsStart, T0);
  assert.equal(run.gpsEnd, T0 + 1414);
});

// Mirrors the private check: GPS spans differ by 2:07, watch times by 2:08.
const you = fit("you", encode(line(2030, 1414), [{ elapsed: 1415 }]));
const ghost = fit("ghost", encode(line(2030, 1541), [{ elapsed: 1543 }]));

test("finish gap uses session times and reverses on swap", () => {
  assert.equal(clock(you.duration), "23:35");
  assert.equal(clock(ghost.duration), "25:43");
  const race = compare(you, ghost);
  assert.ok(race.matches);
  assert.equal(race.gap(you.distance), 128);
  assert.equal(compare(ghost, you).gap(ghost.distance), -128);
  assert.equal(clock(race.gap(you.distance)), "2:08");
});

test("tiny trailing split folds into the previous row", () => {
  const race = compare(you, ghost);
  const { splits } = analyse(you, race.gap);
  assert.equal(splits.length, 2);
  const last = splits[splits.length - 1];
  assert.equal(last.from, 1000);
  near(last.to, you.distance, 1e-9);
  assert.equal(last.end, you.duration);
  near(
    splits.reduce((s, x) => s + x.gain, 0),
    race.gap(you.distance),
    1e-6,
  );
  assert.ok(splits.every((s) => s.elapsed > 1));
});
