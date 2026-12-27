import { median, recentCut } from "../engine/statistics";
import { heartRate, type Run } from "../engine/recording";
import { paceOf } from "../summary/summary";
import { chronological } from "./history";
import { eligibleSection, recordedTiming } from "./splitTiming";

function change(earlier: number[], recent: number[]) {
  const before = Math.round(median(earlier));
  const now = Math.round(median(recent));
  return {
    before,
    now,
    delta: now - before,
    earlier: earlier.length,
    recent: recent.length,
  };
}
export type Change = ReturnType<typeof change>;

function deviations(times: number[]) {
  const centre = median(times);
  return times.map((t) => Math.abs(t - centre));
}

export function finishTrends(runs: Run[]) {
  if (runs.length < 2) return;
  const ordered = [...runs].sort(chronological);
  const cut = recentCut(runs.length);
  const earlier = ordered.slice(0, cut);
  const recent = ordered.slice(cut);
  const seconds = (r: Run) => Math.round(r.duration);
  const a = earlier.map(seconds),
    b = recent.map(seconds);
  return {
    earlier,
    recent,
    finish: change(a, b),
    spread:
      recent.length >= 3 ? change(deviations(a), deviations(b)) : undefined,
  };
}

// Integrate only measured intervals within the requested time range.
export function observedHeartRate(
  points: Run["points"],
  start: number,
  end: number,
) {
  let low = 0,
    high = points.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (points[mid].t <= start) low = mid + 1;
    else high = mid;
  }
  let time = 0,
    sum = 0;
  for (let i = Math.max(1, low); i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    if (a.t >= end) break;
    const left = heartRate(a.hr),
      right = heartRate(b.hr);
    const dt = b.t - a.t;
    if (left == null || right == null || dt > 10) continue;
    const from = Math.max(a.t, start),
      to = Math.min(b.t, end);
    const fraction = ((from + to) / 2 - a.t) / dt;
    time += to - from;
    sum += (left + fraction * (right - left)) * (to - from);
  }
  if (time >= (end - start) * 0.8) return sum / time;
}

// A watch average alone doesn't tell us how much of the run was observed.
function reliableAverage(run: Run) {
  const average = observedHeartRate(run.points, 0, run.duration);
  if (average !== undefined)
    return Math.round(heartRate(run.session?.avgHr) ?? average);
}

export function measureAttempt(reference: Run, run: Run) {
  const { splits, halfway } = recordedTiming(reference, run);
  // Use the same course distance for every pace so GPS drift can't create a gain.
  const complete =
    halfway != null &&
    halfway > 0 &&
    halfway < run.duration &&
    !run.warning &&
    splits.every(eligibleSection);
  const half = reference.distance / 2;
  const halves = complete
    ? {
        first: paceOf(halfway, half),
        second: paceOf(run.duration - halfway, half),
      }
    : undefined;
  const hr = complete ? reliableAverage(run) : undefined;
  const effort =
    hr == null
      ? undefined
      : { hr, pace: Math.round(paceOf(run.duration, reference.distance)) };
  return { run, halves, effort, splits };
}
type Attempt = ReturnType<typeof measureAttempt>;
type Effort = NonNullable<Attempt["effort"]>;

// Choose a shared band by sample support alone, never by the size or direction
// of the result. Maximise the smaller sample first, then total observations.
function matched(a: Effort[], b: Effort[], key: keyof Effort, width: number) {
  const rows = [
    ...a.map((value) => ({ value, recent: false })),
    ...b.map((value) => ({ value, recent: true })),
  ].sort((x, y) => x.value[key] - y.value[key]);
  let left = 0,
    recent = 0,
    bestSize = 0,
    bestSupport = 2;
  let best: { from: number; end: number } | undefined;
  for (const [i, row] of rows.entries()) {
    if (row.recent) recent++;
    if (rows[i + 1]?.value[key] === row.value[key]) continue;
    while (row.value[key] - rows[left].value[key] > width) {
      if (rows[left++].recent) recent--;
    }
    const size = i + 1 - left;
    const support = Math.min(recent, size - recent);
    if (
      support >= 3 &&
      (support > bestSupport || (support === bestSupport && size > bestSize))
    ) {
      best = { from: left, end: i + 1 };
      bestSize = size;
      bestSupport = support;
    }
  }
  if (!best) return;
  const band = rows.slice(best.from, best.end);
  const metric = key === "hr" ? "pace" : "hr";
  const values = (recent: boolean) =>
    band.filter((r) => r.recent === recent).map((r) => r.value[metric]);
  return {
    low: band[0].value[key],
    high: band.at(-1)!.value[key],
    ...change(values(false), values(true)),
  };
}

function sectionTrends(a: Attempt[], b: Attempt[]) {
  return a[0].splits.flatMap(({ from, to, gap }, i) => {
    if (gap || to - from < 100) return [];
    const times = (group: Attempt[]) =>
      group.flatMap(({ splits }) => {
        const s = splits[i];
        return eligibleSection(s) ? [s.seconds] : [];
      });
    const before = times(a),
      now = times(b);
    if (before.length < 3 || now.length < 3) return [];
    const result = change(before, now);
    // Count repeated gains/losses against the earlier median. A tie is
    // evidence for neither direction, and sub-two-second changes are noise.
    const repeats = now.filter(
      (t) => (t - result.before) * Math.sign(result.delta) >= 2,
    ).length;
    const consistent =
      Math.abs(result.delta) >= 2 && repeats * 3 >= now.length * 2;
    return [{ from, to, ...result, repeats, consistent }];
  });
}

export function courseTrends(
  periods: NonNullable<ReturnType<typeof finishTrends>>,
  attempts: Attempt[],
) {
  const byRun = new Map(attempts.map((a) => [a.run, a]));
  const earlier = periods.earlier.map((r) => byRun.get(r)!);
  const recent = periods.recent.map((r) => byRun.get(r)!);
  const a = earlier.flatMap((r) => r.effort ?? []),
    b = recent.flatMap((r) => r.effort ?? []);
  const first = earlier.flatMap((r) => r.halves ?? []),
    last = recent.flatMap((r) => r.halves ?? []);
  // Compare within each run before taking a median. The two median half
  // paces can come from different attempts.
  const balance = (h: (typeof first)[number]) => h.second - h.first;
  const halves =
    first.length >= 3 && last.length >= 3
      ? {
          balance: change(first.map(balance), last.map(balance)),
          first: change(
            first.map((r) => r.first),
            last.map((r) => r.first),
          ),
          second: change(
            first.map((r) => r.second),
            last.map((r) => r.second),
          ),
        }
      : undefined;
  return {
    halves,
    sections: sectionTrends(earlier, recent),
    coverage: { earlier: a.length, recent: b.length },
    paceAtHr: matched(a, b, "hr", 4),
    hrAtPace: matched(a, b, "pace", 10),
  };
}

export type Trends = ReturnType<typeof courseTrends>;
export type Periods = NonNullable<ReturnType<typeof finishTrends>>;
export type Topic = "finish" | "effort" | "pacing" | "consistency";

// These cut-offs only choose what gets top billing. The breakdown always
// shows recorded differences, including small changes and contrary results.
export function trendHighlights(periods: Periods, data?: Trends) {
  const { finish, spread } = periods;
  const { hrAtPace, paceAtHr } = data ?? {};
  const rateDown = hrAtPace && hrAtPace.delta <= -2;
  const paceFaster = paceAtHr && paceAtHr.delta <= -3;
  const showPace = !hrAtPace || (!rateDown && paceFaster);
  let lead: Topic = "finish";
  if (spread && Math.abs(finish.delta) < 5) {
    if (rateDown || paceFaster) lead = "effort";
    else if (spread.delta <= -5) lead = "consistency";
  }
  const topics: Topic[] = ["finish"];
  if (hrAtPace || paceAtHr) topics.push("effort");
  if (data?.halves || data?.sections.length) topics.push("pacing");
  if (spread) topics.push("consistency");
  return {
    lead,
    rows: topics.filter((topic) => topic !== lead),
    effort: showPace ? ("paceAtHr" as const) : ("hrAtPace" as const),
  };
}
