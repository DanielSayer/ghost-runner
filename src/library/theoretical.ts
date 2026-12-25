import { identity } from "../engine/recording";
import { mismatch } from "./catalog";
import { recordedSplits } from "./splitTiming";
import { type Point, type Run } from "../engine/recording";
import { compare } from "../engine/alignment";
import { sample } from "../engine/sampling";

export const courseReference = (runs: Run[]) =>
  [...runs].sort(
    (a, b) => a.start - b.start || identity(a).localeCompare(identity(b)),
  )[0];

// Round cumulative boundaries so displayed rows add to the displayed total.
export function sectionClocks(sections: { seconds: number }[]) {
  if (sections.some((s) => !Number.isFinite(s.seconds)))
    return sections.map((s) => Math.round(s.seconds));
  let elapsed = 0;
  return sections.map((s) => {
    const start = elapsed;
    elapsed += s.seconds;
    return Math.round(elapsed) - Math.round(start);
  });
}

export function bestSections(rows: ReturnType<typeof recordedSplits>[]) {
  return (rows[0] ?? []).map((section, i) => {
    const eligible = rows
      .map((r) => r[i])
      .filter((s) => s && !s.gap && s.elapsed > 0);
    const seconds = Math.min(...eligible.map((s) => s.elapsed));
    const ties = eligible
      .filter((s) => Math.abs(s.elapsed - seconds) < 1e-6)
      .sort(
        (a, b) =>
          a.run.duration - b.run.duration ||
          b.run.start - a.run.start ||
          identity(a.run).localeCompare(identity(b.run)),
      );
    return {
      from: section.from,
      to: section.to,
      seconds,
      run: ties[0]?.run,
      ties: ties.map((s) => s.run),
    };
  });
}

const cache = new WeakMap<Run[], ReturnType<typeof build>>();
export function theoreticalBest(runs: Run[]) {
  let result = cache.get(runs);
  if (!result) cache.set(runs, (result = build(runs)));
  return result;
}
function build(runs: Run[]): { ghost?: Run; reason?: string } {
  if (runs.length < 2)
    return { reason: "Import another attempt to build a theoretical best." };
  const reference = courseReference(runs);
  if (runs.some((r) => r.composite || r.target || mismatch(reference, r)))
    return { reason: "Choose complete attempts on the same course." };
  const rows = runs.map((r) => recordedSplits(reference, r));
  const best = bestSections(rows);
  const missing = best.find((s) => !s.run);
  if (missing)
    return {
      reason: `No theoretical best yet: insufficient GPS coverage at ${missing.from / 1000}–${Number((missing.to / 1000).toFixed(2))} km in every run.`,
    };
  const sections = best.map((s) => ({ ...s, run: s.run! }));
  const points: Point[] = [];
  const alignments = new Map<Run, ReturnType<typeof compare>>();
  let elapsed = 0;
  for (const section of sections) {
    const run = section.run;
    let alignment = alignments.get(run);
    if (reference !== run && !alignment) {
      alignment = compare(reference, run);
      alignments.set(run, alignment);
    }
    const sourceDistance = alignment?.ghostDistance ?? ((d: number) => d);
    const referenceDistance = alignment?.courseDistance ?? ((d: number) => d);
    const start = sample(run, "d", sourceDistance(section.from)).t;
    const end = sample(run, "d", sourceDistance(section.to)).t;
    // Include every fix (including stationary fixes) and every mapping knot.
    // This preserves pacing under the piecewise linear geographic alignment.
    const events = [
      { t: start, d: section.from },
      { t: end, d: section.to },
    ];
    for (const p of run.points)
      if (p.t > start && p.t < end)
        events.push({ t: p.t, d: referenceDistance(p.d) });
    for (const d of alignment?.analysisKnots() ?? []) {
      if (d > section.from && d < section.to)
        events.push({ t: sample(run, "d", sourceDistance(d)).t, d });
    }
    for (const event of events.sort((a, b) => a.t - b.t || a.d - b.d)) {
      const d = Math.max(section.from, Math.min(section.to, event.d));
      let time = elapsed + (event.t - start);
      const last = points.at(-1);
      // Preserve both edges of a flat projection. Their crossing is effectively
      // instantaneous; a sub-microsecond separates them for time interpolation.
      if (last && time <= last.t + 1e-9) {
        if (d <= last.d + 1e-6) continue;
        time = last.t + 1e-7;
      }
      const progress = Math.max(last?.d ?? 0, d);
      const p = sample(reference, "d", progress);
      points.push({ lat: p.lat, lon: p.lon, d: progress, t: time });
    }
    elapsed += end - start;
  }
  return {
    ghost: {
      name: "Theoretical best",
      start: 0,
      points,
      distance: reference.distance,
      duration: elapsed,
      composite: { reference, sources: runs, sections },
    },
  };
}
