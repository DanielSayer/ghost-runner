import { heartRate, type Run } from "../engine/recording";

export type Split = {
  distance: number;
  time: number;
  pace: number;
  avgHr?: number;
};
export type Summary = {
  pace: number;
  avgHr?: number;
  maxHr?: number;
  splits: Split[];
};

const KM = 1000;
export const paceOf = (time: number, distance: number) =>
  distance > 0 ? time / (distance / KM) : 0;

/** Pace (s/km), heart rate (bpm) and GPS km splits; split times sum to run duration. */
export function summarise(run: Run, length = KM): Summary {
  if (!(length > 0 && Number.isFinite(length))) throw Error("Invalid split");
  const pts = run.points;
  const splits: Split[] = [];
  let splitStart = 0,
    hrSum = 0,
    hrTime = 0,
    totalHrSum = 0,
    totalHrTime = 0,
    lastHrTime = 0,
    maxHr: number | undefined;
  const close = (distance: number, end: number) => {
    const split: Split = {
      distance,
      time: end - splitStart,
      pace: paceOf(end - splitStart, distance),
    };
    if (hrTime > 0) split.avgHr = hrSum / hrTime;
    splits.push(split);
    totalHrSum += hrSum;
    totalHrTime += hrTime;
    lastHrTime = hrTime;
    splitStart = end;
    hrSum = hrTime = 0;
  };
  const addHr = (hr: number | undefined, dt: number) => {
    if (hr == null || dt <= 0) return;
    hrSum += hr * dt;
    hrTime += dt;
  };
  let nextKm = length;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i];
    const ha = heartRate(a.hr),
      hb = heartRate(b.hr);
    let from = a.t;
    // Integrate the linear change over just the part inside this split.
    const meanUntil = (to: number) =>
      ha != null && hb != null
        ? ha + ((hb - ha) * ((from + to) / 2 - a.t)) / (b.t - a.t)
        : (ha ?? hb);
    while (b.d >= nextKm && b.d > a.d) {
      const at = a.t + ((nextKm - a.d) / (b.d - a.d)) * (b.t - a.t);
      addHr(meanUntil(at), at - from);
      close(length, at);
      from = at;
      nextKm += length;
    }
    addHr(meanUntil(b.t), b.t - from);
  }
  for (const p of pts) {
    const h = heartRate(p.hr);
    if (h != null && (maxHr == null || h > maxHr)) maxHr = h;
  }
  const rest = run.distance - (nextKm - length);
  const end = Math.max(run.duration, splitStart);
  if (rest > 1e-6 || !splits.length) close(Math.max(rest, 0), end);
  else {
    // Trailing time after the final boundary joins the last full km.
    const last = splits[splits.length - 1];
    last.time += end - splitStart;
    last.pace = paceOf(last.time, last.distance);
    if (hrTime > 0)
      last.avgHr =
        ((last.avgHr ?? 0) * lastHrTime + hrSum) / (lastHrTime + hrTime);
    totalHrSum += hrSum;
    totalHrTime += hrTime;
  }
  return {
    pace: paceOf(run.duration, run.distance),
    avgHr:
      heartRate(run.session?.avgHr) ??
      (totalHrTime > 0 ? totalHrSum / totalHrTime : undefined),
    maxHr: heartRate(run.session?.maxHr) ?? maxHr,
    splits,
  };
}
