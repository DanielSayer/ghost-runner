import { readFileSync } from "node:fs";
import { fit, gpx } from "../src/imports/decode";
import { compare } from "../src/engine/alignment";
import { sample } from "../src/engine/sampling";
import type { Run } from "../src/engine/recording";
import { createLiveRace } from "../src/engine/live";

function load(path: string) {
  const data = readFileSync(path);
  return /\.fit$/i.test(path) ? fit("run", data) : gpx("run", data.toString());
}

function simulate(runner: Run, ghost: Run) {
  const replay = compare(runner, ghost);
  if (!replay.matches) throw Error(replay.reason);
  const { observe, finish } = createLiveRace(ghost);
  const errors: number[] = [];
  let low = 0,
    off = 0,
    worstAt = 0,
    max = 0;
  let last;
  for (const { lat, lon, t, d } of runner.points) {
    last = observe({ lat, lon, t });
    if (last.status === "off-course") off++;
    if (last.confidence === "low") low++;
    if (last.secondsAhead === null) continue;
    // Same elapsed instant even if the runner is stationary.
    const reference = sample(ghost, "d", replay.ghostDistance(d)).t - t;
    const error = Math.abs(last.secondsAhead - reference);
    errors.push(error);
    if (error > max) {
      max = error;
      worstAt = t;
    }
  }
  errors.sort((a, b) => a - b);
  const percentile = (p: number) =>
    errors[Math.ceil(errors.length * p) - 1]?.toFixed(2) ?? "n/a";
  console.log({
    fixes: runner.points.length,
    lowConfidence: low,
    suppressed: runner.points.length - errors.length,
    offCourse: off,
    medianErrorSeconds: percentile(0.5),
    p95ErrorSeconds: percentile(0.95),
    maxErrorSeconds: percentile(1),
    worstAt,
    lastFixLeadSeconds: last?.secondsAhead?.toFixed(2) ?? "n/a",
    lastFixElapsed: last?.elapsed,
    confirmedFinishLeadSeconds:
      finish(runner.duration)?.secondsAhead.toFixed(2) ?? "n/a",
    replayFinishLeadSeconds: replay.gap(runner.distance).toFixed(2),
  });
}

const paths = process.argv.slice(2);
if (paths.length !== 2)
  throw Error("Usage: npm run simulate -- first.fit second.gpx");
const [a, b] = paths.map(load);
console.log("First run against second");
simulate(a, b);
console.log("Second run against first");
simulate(b, a);
