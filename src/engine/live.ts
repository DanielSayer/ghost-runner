import { maxProgress, offset, projectNear } from "./geometry";
import { sample } from "./sampling";
import { hasRoute, type Fix, type Run } from "./recording";

type Observation = Fix & { accuracy?: number };
type LiveReading = {
  elapsed: number;
  progress: number;
  ghostProgress: number;
} & (
  | {
      status: "tracking";
      confidence: "high" | "low";
      secondsAhead: number;
      metresAhead: number;
    }
  | {
      status: "uncertain" | "off-course";
      confidence: "none";
      secondsAhead: null;
      metresAhead: null;
    }
);

// t is elapsed seconds since the start signal, including stops.
// Keep the last good fix separate from the last received timestamp.
export function createLiveRace(ghost: Run) {
  if (!hasRoute(ghost)) throw Error("A ghost needs a GPS route.");
  let received = -1;
  let anchor: Fix | undefined;
  let progress = 0;
  let speed = 0;
  let misses = 0;
  let finished = false;

  function observe(fix: Observation): LiveReading {
    if (finished) throw Error("Race already finished.");
    const { lat, lon, t, accuracy = 0 } = fix;
    if (
      ![lat, lon, t, accuracy].every(Number.isFinite) ||
      Math.abs(lat) > 90 ||
      Math.abs(lon) > 180 ||
      accuracy < 0 ||
      t < 0 ||
      t <= received
    )
      throw Error("Expected valid coordinates and increasing elapsed seconds.");
    received = t;
    const ghostProgress = sample(ghost, "t", t).d;
    function lost(): LiveReading {
      return {
        elapsed: t,
        progress,
        ghostProgress,
        status: misses >= 3 ? "off-course" : "uncertain",
        confidence: "none",
        secondsAhead: null,
        metresAhead: null,
      };
    }
    if (accuracy > 35) return lost();

    const dt = t - (anchor?.t ?? 0);
    // A short prediction separates overlapping legs at turns. Never assume
    // the runner kept moving throughout a dropout.
    const delta = offset(anchor ?? ghost.points[0], fix);
    const moved = Math.hypot(delta.x, delta.y);
    const prediction = anchor && dt <= 10 ? (speed * dt + moved) / 2 : moved;
    const limit = maxProgress(dt);
    const expected = progress + Math.min(prediction, limit);
    const match = projectNear(
      fix,
      expected,
      ghost,
      progress - 15,
      progress + limit,
    );
    // Segments crossing the search edges can project beyond the window.
    if (
      match.error > 35 ||
      match.d < progress - 15 ||
      match.d > progress + limit
    ) {
      misses++;
      return lost();
    }

    const low = match.error > 15 || accuracy > 15 || dt > 10 || misses > 0;
    const advance = Math.max(0, match.d - progress);
    if (anchor && dt <= 10)
      speed = 0.65 * speed + 0.35 * Math.min(9, advance / dt);
    else speed = 0;
    progress += advance;
    anchor = { lat, lon, t };
    misses = 0;
    return {
      elapsed: t,
      progress,
      ghostProgress,
      status: "tracking",
      confidence: low ? "low" : "high",
      secondsAhead: sample(ghost, "d", progress).t - t,
      metresAhead: progress - ghostProgress,
    };
  }

  // Only the caller can confirm a finish. Proximity alone is ambiguous on laps.
  function finish(elapsed: number) {
    if (finished) throw Error("Race already finished.");
    if (!Number.isFinite(elapsed) || elapsed < received)
      throw Error("Finish must be at or after the last observation.");
    if (
      !anchor ||
      anchor.t !== received ||
      elapsed - received > 30 ||
      ghost.distance - progress > 35
    )
      return null;
    finished = true;
    const ghostProgress = sample(ghost, "t", elapsed).d;
    return {
      status: "finished" as const,
      elapsed,
      progress: ghost.distance,
      ghostProgress,
      secondsAhead: ghost.duration - elapsed,
      metresAhead: ghost.distance - ghostProgress,
    };
  }

  return { observe, finish };
}
