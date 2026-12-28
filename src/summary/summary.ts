import { heartRate, type Run } from "../engine/recording";

export type Split = {
  distance: number;
  time: number;
  pace: number;
  avgHr?: number;
};
type Summary = {
  pace: number;
  avgHr?: number;
  maxHr?: number;
  splits: Split[];
};

const KM = 1000;
export const paceOf = (time: number, distance: number) =>
  distance > 0 ? time / (distance / KM) : 0;

/** Split length is in metres. Pace stays in s/km for any split length. */
export function summarise(run: Run, length = KM): Summary {
  if (!(length > 0 && Number.isFinite(length))) throw Error("Invalid split");
  const pts = run.indoor?.samples ?? run.points;
  const splits: Split[] = [];
  let splitStart = 0,
    hrSum = 0,
    hrTime = 0,
    totalHrSum = 0,
    totalHrTime = 0,
    lastHrTime = 0,
    previous = heartRate(pts[0]?.hr),
    maxHr = previous;
  const close = (distance: number, end: number) => {
    const split: Split = {
      distance,
      time: end - splitStart,
      pace: paceOf(end - splitStart, distance),
    };
    if (hrTime > 0) split.avgHr = hrSum / hrTime;
    splits.push(split);
    lastHrTime = hrTime;
    splitStart = end;
    hrSum = hrTime = 0;
  };
  const addHr = (hr: number | undefined, dt: number) => {
    if (hr == null || dt <= 0) return;
    const weighted = hr * dt;
    totalHrSum += weighted;
    totalHrTime += dt;
    hrSum += weighted;
    hrTime += dt;
  };
  let boundary = length;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i];
    const ha = previous,
      hb = heartRate(b.hr);
    previous = hb;
    if (hb != null && (maxHr == null || hb > maxHr)) maxHr = hb;
    let from = a.t;
    // Integrate the linear change over just the part inside this split.
    const meanUntil = (to: number) =>
      ha != null && hb != null
        ? ha + ((hb - ha) * ((from + to) / 2 - a.t)) / (b.t - a.t)
        : (ha ?? hb);
    // Only GPS points define split crossings. Indoor sensors still contribute
    // to the whole-run average, without inventing a distance for each reading.
    if (run.indoor) {
      if (b.t - a.t <= 10) addHr(meanUntil(b.t), b.t - from);
      continue;
    }
    const fromD = run.points[i - 1].d,
      toD = run.points[i].d;
    while (toD >= boundary && toD > fromD) {
      const at = a.t + ((boundary - fromD) / (toD - fromD)) * (b.t - a.t);
      addHr(meanUntil(at), at - from);
      close(length, at);
      from = at;
      boundary += length;
    }
    addHr(meanUntil(b.t), b.t - from);
  }
  const rest = run.distance - (boundary - length);
  const end = Math.max(run.duration, splitStart);
  if (!run.indoor && (rest > 1e-6 || !splits.length))
    close(Math.max(rest, 0), end);
  else if (splits.length) {
    // Trailing time after the final boundary joins the last full split.
    const last = splits[splits.length - 1];
    last.time += end - splitStart;
    last.pace = paceOf(last.time, last.distance);
    if (hrTime > 0)
      last.avgHr =
        ((last.avgHr ?? 0) * lastHrTime + hrSum) / (lastHrTime + hrTime);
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
