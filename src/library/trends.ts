import { heartRate, type Run } from "../engine/race";
import { paceOf } from "../summary/summary";
import { recordedTiming, statistics } from "./history";

function median(values: number[]) {
  const ordered = [...values].sort((a, b) => a - b);
  const i = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[i] : (ordered[i - 1] + ordered[i]) / 2;
}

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
  const { chronological } = statistics(runs);
  if (runs.length < 2) return;
  const cut = runs.length - Math.min(5, Math.floor(runs.length / 2));
  const earlier = chronological.slice(0, cut);
  const recent = chronological.slice(cut);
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

// A session average alone doesn't tell us how much of the run was observed.
// As in the activity summary, prefer the watch average over a time-weighted trace.
function reliableAverage(run: Run) {
  let time = 0,
    sum = 0;
  for (let i = 1; i < run.points.length; i++) {
    const a = run.points[i - 1],
      b = run.points[i];
    const left = heartRate(a.hr),
      right = heartRate(b.hr);
    const dt = b.t - a.t;
    if (left == null || right == null || dt > 10 || dt <= 0) continue;
    time += dt;
    sum += ((left + right) * dt) / 2;
  }
  if (time < run.duration * 0.8 || !time) return;
  return Math.round(heartRate(run.session?.avgHr) ?? sum / time);
}

export function measureAttempt(reference: Run, run: Run) {
  const { splits, halfway } = recordedTiming(reference, run);
  // Use the same course distance for every pace so GPS drift can't create a gain.
  const complete =
    halfway != null &&
    halfway > 0 &&
    halfway < run.duration &&
    !run.warning &&
    splits.every((s) => !s.gap && s.elapsed > 0);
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
        return s && !s.gap && s.elapsed > 0 ? [s.seconds] : [];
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
