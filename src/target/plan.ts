import { median } from "../engine/statistics";
import { splitRanges } from "../engine/analysis";
import { clock } from "../engine/clock";
import { type Run } from "../engine/recording";
import { sample } from "../engine/sampling";
import { plannedSections } from "../library/splitTiming";

export type Strategy = "even" | "course" | "negative" | "custom";
type Pattern = { weights: number[]; fixed: (number | null)[] };
export type Plan = {
  distance: number;
  goal: number;
  strategy: Strategy;
  custom?: Pattern;
  customGoal?: number;
  course?: number[];
  courseCount?: number;
};
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const fastPace = 120; // seconds per kilometre
export function fasterThanLimit(seconds: number, metres: number) {
  return seconds * 1000 < metres * fastPace;
}
export function supportedDistance(distance: number) {
  return (
    Number.isSafeInteger(distance) && distance >= 50 && distance <= 1000000
  );
}
export function distances(runs: Run[]) {
  const gps = Math.round(median(runs.map((r) => r.distance)));
  const standard = [5000, 10000, 21098, 42195].find(
    (d) => Math.abs(gps - d) <= d * 0.03,
  );
  const km = Math.round(gps / 1000) * 1000;
  return {
    gps,
    suggested:
      standard ??
      (supportedDistance(gps) && Math.abs(km - gps) < 50 ? km : gps),
  };
}
export function defaultPlan(
  runs: Run[],
  distance = distances(runs).suggested,
  goal = Math.round(Math.min(...runs.map((r) => r.duration))),
): Plan | undefined {
  if (!supportedDistance(distance)) return;
  const initial: Plan = { distance, goal, strategy: "even" };
  // An implausibly short recording can leave a section below one second.
  return allocate(initial)
    ? initial
    : { ...initial, goal: Math.ceil(distance * 0.3) };
}
export function lengths(distance: number) {
  return splitRanges(distance).map(({ from, to }) => to - from);
}

export function evidence(
  distance: number,
  attempts: ReturnType<typeof plannedSections>[],
) {
  const sections = lengths(distance).map((metres, i) => {
    const usable = attempts
      .map((row) => row[i])
      .filter((s) => s && !s.gap && s.elapsed > 0);
    const times = usable.map((s) => s.elapsed);
    const fastest = usable.reduce<(typeof usable)[number] | undefined>(
      (a, b) => (!a || a.elapsed > b.elapsed ? b : a),
      undefined,
    );
    return {
      metres,
      times,
      best: fastest ? Math.round(fastest.elapsed) : undefined,
      bestStart: fastest ? Math.round(fastest.start) : undefined,
    };
  });
  // Use shares of elapsed time, so a slow training day doesn't dominate.
  const complete = attempts.filter(
    (row) =>
      row.length === sections.length &&
      row.every((s) => !s.gap && s.elapsed > 0),
  );
  const weights = complete.length
    ? sections.map((_, i) =>
        median(complete.map((row) => row[i].elapsed / row[i].run.duration)),
      )
    : undefined;
  return { sections, weights, count: complete.length };
}

export function pattern(plan: Plan): Pattern {
  if (plan.strategy === "custom" && plan.custom) return plan.custom;
  const parts = lengths(plan.distance);
  const weights =
    plan.strategy === "course" && plan.course
      ? plan.course
      : parts.map((m, i) => {
          const midpoint = (1000 * i + m / 2) / plan.distance;
          return plan.strategy === "negative" ? m * (1.05 - 0.1 * midpoint) : m;
        });
  return { weights, fixed: parts.map(() => null) };
}

// Round cumulative shares, leaving pinned times untouched. The final free
// section receives the exact remainder, including on fractional kilometres.
export function allocate(plan: Plan) {
  const { weights, fixed } = pattern(plan);
  const budget = plan.goal - sum(fixed.map((s) => s ?? 0));
  const total = sum(weights.map((w, i) => (fixed[i] === null ? w : 0)));
  if (!total && budget !== 0) return;
  let used = 0,
    elapsed = 0;
  const seconds = fixed.map((pinned, i) => {
    if (pinned !== null) return pinned;
    used += weights[i];
    const next = Math.round((budget * used) / total);
    const s = next - elapsed;
    elapsed = next;
    return s;
  });
  if (
    seconds.some((s) => !Number.isSafeInteger(s) || s <= 0) ||
    sum(seconds) !== plan.goal
  )
    return;
  return seconds;
}
export function checkpoints(seconds: number[]) {
  let total = 0;
  return seconds.map((s) => (total += s));
}
export function pin(plan: Plan, index: number, value: number | null): Plan {
  const { weights, fixed } = pattern(plan);
  return {
    ...plan,
    strategy: "custom",
    custom: { weights, fixed: fixed.map((s, i) => (i === index ? value : s)) },
  };
}
export function validRecipe(
  value: unknown,
): value is NonNullable<Run["target"]> {
  if (
    !value ||
    typeof value !== "object" ||
    !("distance" in value) ||
    !("seconds" in value)
  )
    return false;
  const { distance, seconds } = value;
  return (
    typeof distance === "number" &&
    supportedDistance(distance) &&
    Array.isArray(seconds) &&
    seconds.length === lengths(distance).length &&
    seconds.every((s) => Number.isSafeInteger(s) && s > 0) &&
    Number.isSafeInteger(sum(seconds))
  );
}
export function validPlan(value: unknown): value is Plan {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const p = value as Partial<Plan>;
  if (
    p.distance === undefined ||
    !supportedDistance(p.distance) ||
    p.goal === undefined ||
    !Number.isSafeInteger(p.goal) ||
    p.goal <= 0 ||
    (p.customGoal !== undefined &&
      (!Number.isSafeInteger(p.customGoal) || p.customGoal < 1)) ||
    (p.courseCount !== undefined &&
      (!Number.isSafeInteger(p.courseCount) || p.courseCount < 1)) ||
    p.strategy === undefined ||
    !["even", "course", "negative", "custom"].includes(p.strategy)
  )
    return false;
  const n = lengths(p.distance).length;
  const weights = (xs: unknown) =>
    Array.isArray(xs) &&
    xs.length === n &&
    xs.every((w) => Number.isFinite(w) && w > 0);
  if ((p.course !== undefined || p.strategy === "course") && !weights(p.course))
    return false;
  if (
    p.custom !== undefined &&
    (!p.custom ||
      !weights(p.custom.weights) ||
      !Array.isArray(p.custom.fixed) ||
      p.custom.fixed.length !== n ||
      !p.custom.fixed.every(
        (t) => t === null || (Number.isSafeInteger(t) && t > 0),
      ))
  )
    return false;
  return !!allocate({
    ...p,
    distance: p.distance,
    goal: p.goal,
    strategy: p.strategy,
  });
}

export function targetGhost(run: Run, target: NonNullable<Run["target"]>): Run {
  const { distance, seconds } = target;
  let elapsed = 0;
  const sections = splitRanges(distance);
  const points = [0, ...seconds].map((s, i) => {
    const d = i === 0 ? 0 : sections[i - 1].to;
    const { lat, lon } = sample(run, "d", (d / distance) * run.distance);
    elapsed += s;
    return { lat, lon, d, t: elapsed };
  });
  return {
    target,
    points,
    distance,
    duration: elapsed,
    name: clock(elapsed) + " target",
    start: 0,
  };
}

// Keep the recorded clock and all fixes. Only the replay distance axis changes.
export function onPlanDistance(run: Run, distance: number): Run {
  return {
    ...run,
    distance,
    points: run.points.map((p) => ({
      ...p,
      d: (p.d / run.distance) * distance,
    })),
  };
}
