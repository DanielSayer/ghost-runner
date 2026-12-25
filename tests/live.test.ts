import assert from "node:assert/strict";
import { test } from "node:test";
import { createLiveRace } from "../src/engine/live";
import { readFileSync } from "node:fs";
import { gpx } from "../src/imports/decode";
import { compare } from "../src/engine/alignment";
import { track } from "../src/engine/recording";

const fix = (x: number, t: number, y = 0) => ({
  lon: x / 111195,
  lat: y / 111195,
  t,
});
const ghost = track("straight", [fix(0, 0), fix(300, 100)]);
function near(actual: number | null, expected: number, tolerance = 0.01) {
  assert.ok(
    actual !== null && Math.abs(actual - expected) < tolerance,
    actual + " vs " + expected,
  );
}

test("signed lead compares arrival times and simultaneous positions, including stops", () => {
  const { observe } = createLiveRace(ghost);
  observe(fix(0, 0));
  const ahead = observe(fix(30, 8));
  near(ahead.secondsAhead, 2);
  near(ahead.metresAhead, 6);
  const behind = observe(fix(30, 13));
  near(behind.secondsAhead, -3);
  near(behind.metresAhead, -9);
  near(observe(fix(28, 14)).progress, 30);
  near(observe(fix(150, 60)).progress, 150);
  const end = observe(fix(300, 110));
  near(end.secondsAhead, -10);
  near(end.metresAhead, 0);
});

test("ignore poor accuracy and spikes, suppress gaps until back on course", () => {
  const { observe } = createLiveRace(ghost);
  observe(fix(0, 0));
  assert.equal(observe({ ...fix(6, 2), accuracy: 60 }).secondsAhead, null);
  assert.equal(observe(fix(250, 3)).status, "uncertain");
  near(observe(fix(12, 4)).progress, 12);
  for (let i = 5; i <= 7; i++) {
    const reading = observe(fix(i * 3, i, 60));
    assert.equal(reading.status, i === 7 ? "off-course" : "uncertain");
    assert.equal(reading.metresAhead, null);
    near(reading.progress, 12);
  }
  assert.equal(observe(fix(24, 8)).confidence, "low");
  assert.equal(observe(fix(27, 9)).confidence, "high");
});

test("reject invalid samples without advancing the clock", () => {
  const { observe } = createLiveRace(ghost);
  observe(fix(0, 1));
  for (const bad of [
    fix(0, 1),
    fix(0, 0),
    fix(NaN, 3),
    fix(0, Infinity),
    { ...fix(0, 3), lat: 91 },
  ])
    assert.throws(() => observe(bad));
  near(observe(fix(6, 2)).progress, 6);
});

test("stay on the correct leg over repeated out-and-back laps", () => {
  const route = track(
    "laps",
    [0, 90, 0, 90, 0].map((x, i) => fix(x, i * 30)),
  );
  const { observe } = createLiveRace(route);
  for (let t = 0; t <= 120; t++) {
    const x = 90 - Math.abs(90 - ((t * 3) % 180));
    near(observe(fix(x, t)).progress, t * 3);
  }
});

test("confirmed finishes use both session clocks, including missing GPS tails", () => {
  const course = track("tail", [fix(0, 0), fix(300, 100)], {
    start: 0,
    elapsed: 102,
  });
  const { observe, finish } = createLiveRace(course);
  assert.equal(finish(0), null);
  observe(fix(0, 0));
  observe(fix(150, 50));
  assert.equal(finish(50), null);
  const last = observe(fix(297, 98));
  near(last.secondsAhead, 1);
  assert.throws(() => finish(97));
  assert.equal(finish(130), null);
  const result = finish(101);
  assert.ok(result);
  near(result.secondsAhead, 1);
  near(result.progress, 300);
  assert.throws(() => observe(fix(300, 102)));
  assert.throws(() => finish(102));
});

test("no confirmed finish on a rejected observation", () => {
  const { observe, finish } = createLiveRace(ghost);
  observe(fix(0, 0));
  observe(fix(150, 50));
  observe(fix(290, 95));
  observe(fix(300, 100, 80));
  assert.equal(finish(100), null);
});

test("a dropout reduces confidence on reacquisition and does not pause time", () => {
  const { observe } = createLiveRace(ghost);
  observe(fix(0, 0));
  const recovered = observe(fix(45, 20));
  assert.equal(recovered.confidence, "low");
  near(recovered.secondsAhead, -5);
  assert.equal(observe(fix(48, 21)).confidence, "high");
  assert.equal(observe({ ...fix(51, 22), accuracy: 20 }).confidence, "low");
});

test("stream drifted GPX loops in both directions against completed replay", () => {
  const [a, b] = ["a", "b"].map((id) =>
    gpx(id, readFileSync("fixtures/loop-run-" + id + ".gpx", "utf8")),
  );
  for (const [runner, course] of [
    [a, b],
    [b, a],
  ]) {
    const replay = compare(runner, course);
    const { observe, finish } = createLiveRace(course);
    for (const { lat, lon, t, d } of runner.points) {
      const reading = observe({ lat, lon, t });
      near(reading.secondsAhead, replay.gap(d), 0.5);
      near(reading.progress, replay.ghostDistance(d), 2);
    }
    near(finish(runner.duration)!.secondsAhead, replay.gap(runner.distance));
  }
});
