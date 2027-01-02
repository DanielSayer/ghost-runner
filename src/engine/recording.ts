import { metres } from "./geometry";
import { clock } from "./clock";
import type { RunLog } from "./runLog";

// hr: heart rate in bpm, present only when the recording measured it.
export const sensorKeys = ["hr", "spm", "power", "altitude"] as const;
export type SensorSample = { t: number } & Partial<
  Record<(typeof sensorKeys)[number], number>
>;
export type Fix = SensorSample & { lat: number; lon: number };
export type Point = Fix & { d: number };
export const watchFields = [
  "calories",
  "avgSpm",
  "maxSpm",
  "steps",
  "avgPower",
  "maxPower",
  "ascent",
  "descent",
  "stepLength",
  "groundContact",
  "oscillation",
  "verticalRatio",
  "temperature",
  "minHr",
  "aerobicEffect",
  "anaerobicEffect",
  "maxSpeed",
] as const;
export type Session = Partial<Record<(typeof watchFields)[number], number>> & {
  sport?: string;
  start?: number;
  elapsed?: number;
  timer?: number;
  distance?: number;
  avgHr?: number;
  maxHr?: number;
  hrZones?: { seconds: number[]; boundaries?: number[] };
};
export function validZoneTimes(values: unknown): values is number[] {
  return (
    Array.isArray(values) &&
    values.length >= 2 &&
    values.length <= 16 &&
    values.every((v) => Number.isFinite(v) && v >= 0) &&
    values.some((v) => v > 0)
  );
}
export function validBoundaries(
  values: unknown,
  count: number,
): values is number[] {
  return (
    Array.isArray(values) &&
    values.length === count - 1 &&
    values.every(
      (v, i) =>
        Number.isInteger(v) && v > 0 && v < 255 && (!i || v > values[i - 1]),
    )
  );
}
// Drop sensor dropouts and invalid markers instead of rejecting the run.
export function heartRate(value: unknown) {
  const n = typeof value === "string" && value.trim() ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) && n >= 20 && n <= 250
    ? n
    : undefined;
}
function cleanSession(session?: Session): Session | undefined {
  if (!session) return;
  const { avgHr, maxHr, ...rest } = session;
  for (const key of watchFields) if (rest[key] == null) delete rest[key];
  const avg = heartRate(avgHr),
    max = heartRate(maxHr);
  return {
    ...rest,
    ...(avg == null ? {} : { avgHr: avg }),
    ...(max == null ? {} : { maxHr: max }),
  };
}
export type Run = {
  log?: RunLog;
  // Derived replay only. Never stored as an activity.
  effort?: {
    title?: string;
    source: Run;
    from: number;
    to: number;
    start: number;
    end: number;
    uncertain: boolean;
  };
  target?: { distance: number; seconds: number[] };
  composite?: {
    reference: Run;
    sources: Run[];
    sections: {
      from: number;
      to: number;
      seconds: number;
      run: Run;
      ties: Run[];
    }[];
  };
  // Indoor samples have elapsed times and no geographic position.
  indoor?: { kind: "treadmill" | "indoorRunning"; samples: SensorSample[] };
  gpsStart?: number;
  gpsEnd?: number;
  session?: Session;
  watchTime?: boolean;
  warning?: string;
  name: string;
  points: Point[];
  distance: number;
  duration: number;
  start: number;
};
export const hasRoute = (run: Run) => run.points.length >= 2;
export function indoorLabel(run: Run) {
  if (run.indoor)
    return run.indoor.kind === "treadmill" ? "Treadmill" : "Indoor run";
}

export class RecordingError extends Error {}

export function indoorRun(
  name: string,
  kind: NonNullable<Run["indoor"]>["kind"],
  raw: Session,
  records: SensorSample[],
): Run {
  const session = cleanSession(raw)!;
  const { start, distance } = session;
  const duration = session.elapsed ?? session.timer;
  if (!distance || !Number.isFinite(distance) || distance <= 0)
    throw new RecordingError("Indoor run has no usable watch distance.");
  if (
    start == null ||
    !Number.isFinite(start) ||
    !duration ||
    !Number.isFinite(duration) ||
    duration <= 0
  )
    throw new RecordingError(
      "Indoor run needs a start time and a positive duration.",
    );
  const samples: SensorSample[] = [];
  for (const record of records) {
    const t = record.t - start;
    if (!Number.isFinite(t) || t < 0 || t > duration) continue;
    const last = samples.at(-1);
    if (last && t < last.t) continue;
    const sample = last?.t === t ? last : { t };
    for (const key of sensorKeys) {
      const v = key === "hr" ? heartRate(record.hr) : record[key];
      if (v != null && Number.isFinite(v)) sample[key] = v;
    }
    if (sample !== last) samples.push(sample);
  }
  return {
    name,
    start,
    distance,
    duration,
    watchTime: true,
    session,
    points: [],
    indoor: { kind, samples },
  };
}

export function track(name: string, fixes: Fix[], raw?: Session): Run {
  const session = cleanSession(raw);
  const gpsStart = fixes[0]?.t,
    gpsEnd = fixes[fixes.length - 1]?.t;
  const startTime = session?.start,
    elapsed = session?.elapsed;
  const watchTime =
    startTime != null &&
    elapsed != null &&
    startTime <= gpsStart &&
    elapsed >= gpsEnd - startTime;
  const start = watchTime ? startTime : gpsStart;
  const duration = watchTime ? elapsed : gpsEnd - gpsStart;
  let gap = Math.max(gpsStart - start, duration - (gpsEnd - start));
  let distance = 0;
  const points = fixes.map((p, i) => {
    if (
      ![p.lat, p.lon, p.t].every(Number.isFinite) ||
      Math.abs(p.lat) > 90 ||
      Math.abs(p.lon) > 180 ||
      (i && p.t <= fixes[i - 1].t)
    )
      throw new RecordingError("Check GPS coordinates and recording times.");
    if (i) {
      distance += metres(fixes[i - 1], p);
      gap = Math.max(gap, p.t - fixes[i - 1].t);
    }
    const point: Point = {
      lat: p.lat,
      lon: p.lon,
      t: p.t - start,
      d: distance,
    };
    for (const key of sensorKeys) {
      const value = key === "hr" ? heartRate(p.hr) : p[key];
      if (value != null && Number.isFinite(value)) point[key] = value;
    }
    return point;
  });
  if (distance < 50)
    throw new RecordingError(
      "Choose a recorded route with at least 50 m of timed GPS points.",
    );
  return {
    name,
    start,
    distance,
    points,
    duration,
    gpsStart,
    gpsEnd,
    session,
    watchTime,
    warning:
      gap > 10
        ? "GPS gap of " +
          clock(gap) +
          ". Positions between fixes are estimates."
        : undefined,
  };
}

// Saved references contain this hash, so its value can never change. It runs over
// every character of every fix at launch. Plain arithmetic replaces Math.imul,
// which Hermes calls as a function: a * 16777619 is (a << 24) + a * 403, and
// neither product leaves the exact integer range.
export function pointHash(points: Point[], keyFor: (point: Point) => string) {
  let a = 2166136261,
    b = 5381;
  for (const point of points) {
    const key = keyFor(point);
    for (let i = 0; i < key.length; i++) {
      const code = key.charCodeAt(i);
      a ^= code;
      a = ((a << 24) + a * 403) | 0;
      b = (b * 33) ^ code;
    }
  }
  return [a, b];
}

const fingerprints = new WeakMap<Run, string>();
export function identity(run: Run) {
  let id = fingerprints.get(run);
  if (id) return id;
  // Keep the exact watch totals independent of the filename, label and optional sensors.
  if (run.indoor) {
    id = ["indoor", run.start, run.duration, run.distance].join("/");
    fingerprints.set(run, id);
    return id;
  }
  // Use absolute fix times so refreshing a legacy run keeps its bookmark.
  const [a, b] = pointHash(
    run.points,
    (point) => `${point.lat},${point.lon},${run.start + point.t};`,
  );
  id = [run.gpsStart ?? run.start, run.points.length, a, b].join("/");
  fingerprints.set(run, id);
  return id;
}

// Older saves have only fix-relative timestamps. Identify the original recording
// by every timed coordinate, never just the filename or rounded totals.
export function sameRecording(old: Run, run: Run) {
  if (old.indoor || run.indoor)
    return !!old.indoor && !!run.indoor && identity(old) === identity(run);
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

// Exports of one activity can round coordinates, trim milliseconds or thin out
// fixes. Compare fixes from the same second. Two watches on the same run drift
// apart by more than rounding does, so a running partner stays separate.
const exportRounding = { median: 1, p95: 2 };
export function sameActivity(old: Run, run: Run) {
  if (sameRecording(old, run)) return true;
  if (!hasRoute(old) || !hasRoute(run)) return false;
  const [sparse, dense] =
    old.points.length <= run.points.length ? [old, run] : [run, old];
  const at = (r: Run, i: number) => r.start + r.points.at(i)!.t;
  if (
    Math.abs(at(sparse, 0) - at(dense, 0)) > 30 ||
    Math.abs(at(sparse, -1) - at(dense, -1)) > 30
  )
    return false;
  const errors: number[] = [];
  const counterpart = fixAt(dense);
  for (const p of sparse.points) {
    const q = counterpart(sparse.start + p.t);
    if (q) errors.push(metres(p, q));
  }
  if (errors.length < 10 || errors.length < sparse.points.length * 0.9)
    return false;
  errors.sort((a, b) => a - b);
  const quantile = (f: number) => errors[Math.floor((errors.length - 1) * f)];
  return (
    quantile(0.5) <= exportRounding.median &&
    quantile(0.95) <= exportRounding.p95
  );
}

// Look up the fix recorded within the same second. Ask in time order.
export function fixAt(run: Run) {
  let i = 0;
  return (time: number): Point | undefined => {
    const t = time - run.start;
    const { points } = run;
    while (
      i + 1 < points.length &&
      Math.abs(points[i + 1].t - t) <= Math.abs(points[i].t - t)
    )
      i++;
    return Math.abs(points[i].t - t) < 0.5 ? points[i] : undefined;
  };
}
