import type { Run } from "./race";

const fingerprints = new WeakMap<Run, string>();
export function identity(run: Run) {
  let id = fingerprints.get(run);
  if (id) return id;
  // Use absolute fix times so refreshing a legacy run keeps its bookmark.
  let a = 2166136261,
    b = 5381;
  for (const point of run.points) {
    const key = [point.lat, point.lon, run.start + point.t].join(",") + ";";
    for (let i = 0; i < key.length; i++) {
      const code = key.charCodeAt(i);
      a = Math.imul(a ^ code, 16777619);
      b = Math.imul(b, 33) ^ code;
    }
  }
  id = [run.gpsStart ?? run.start, run.points.length, a, b].join("/");
  fingerprints.set(run, id);
  return id;
}

// Older saves have only fix-relative timestamps. Identify the original recording
// by every timed coordinate, never just the filename or rounded totals.
export function sameRecording(old: Run, run: Run) {
  return (
    (old.gpsStart ?? old.start) === (run.gpsStart ?? run.start) &&
    old.points.length === run.points.length &&
    old.points.every((p, i) => {
      const q = run.points[i];
      return (
        p.lat === q.lat &&
        p.lon === q.lon &&
        old.start + p.t === run.start + q.t
      );
    })
  );
}
