import { identity } from "../engine/recording";
import { courses } from "./catalog";
import { splitRanges } from "../engine/analysis";
import { Run, compare, sample, offset } from "../engine/race";

export type CourseRecord = {
  id: string;
  name: string;
  members: string[];
  fallback: string;
  favourite?: boolean;
};
export function decodeCourses(raw: string | null): CourseRecord[] {
  if (raw === null) return [];
  const value = JSON.parse(raw);
  if (
    !Array.isArray(value) ||
    !value.every(
      (r) =>
        r &&
        typeof r.id === "string" &&
        typeof r.name === "string" &&
        typeof r.fallback === "string" &&
        Array.isArray(r.members) &&
        r.members.every((m: unknown) => typeof m === "string"),
    ) ||
    new Set(value.map((r) => r.id)).size !== value.length
  )
    throw Error("Unreadable saved courses");
  return value;
}

// Membership fingerprints survive metadata refresh. Keep historical membership,
// including deleted attempts, so deleting an anchor never changes a course name.
export function reconcile(runs: Run[], records: CourseRecord[]) {
  const groups = courses(runs);
  const next = records.map((r) => ({ ...r, members: [...r.members] }));
  const assigned = new Map<number, number>();
  const used = new Set<number>();
  const candidates = groups
    .flatMap((g, group) =>
      next.map((r, record) => ({
        group,
        record,
        overlap: g.runs.filter((run) => r.members.includes(identity(run)))
          .length,
      })),
    )
    .filter((c) => c.overlap > 0)
    .sort(
      (a, b) =>
        b.overlap - a.overlap || a.record - b.record || a.group - b.group,
    );
  for (const c of candidates)
    if (!assigned.has(c.group) && !used.has(c.record)) {
      assigned.set(c.group, c.record);
      used.add(c.record);
    }
  const resolved = groups.map((g, index) => {
    let record = assigned.get(index);
    const members = g.runs.map(identity);
    if (record === undefined) {
      const anchor = [...members].sort()[0];
      let id = `course:${anchor}`;
      while (next.some((r) => r.id === id)) id += ":new";
      record = next.length;
      next.push({
        id,
        name: "",
        members: [],
        fallback: `${(g.runs[g.runs.length - 1].distance / 1000).toFixed(2)} km course`,
      });
    }
    const entry = next[record];
    entry.members = [...new Set([...entry.members, ...members])];
    return {
      ...g,
      id: entry.id,
      name: entry.name || entry.fallback,
      named: !!entry.name,
      favourite: entry.favourite === true,
    };
  });
  // A regrouped attempt belongs to exactly one active record. Retain only
  // deleted fingerprints elsewhere, so a split cannot reclaim another name.
  const owners = new Map(
    resolved.flatMap((g) => g.runs.map((r) => [identity(r), g.id] as const)),
  );
  for (const entry of next)
    entry.members = entry.members.filter(
      (m) => !owners.has(m) || owners.get(m) === entry.id,
    );
  return { records: next, groups: resolved };
}
export function statistics(runs: Run[]) {
  const chronological = [...runs].sort(
    (a, b) => a.start - b.start || identity(a).localeCompare(identity(b)),
  );
  const latest = chronological[chronological.length - 1];
  const best = Math.min(...runs.map((r) => Math.round(r.duration)));
  const counts = new Map<number, number>();
  for (const r of runs) {
    const t = Math.round(r.duration);
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  const ranks = new Map<number, number>();
  let position = 1;
  for (const t of [...counts.keys()].sort((a, b) => a - b)) {
    ranks.set(t, position);
    position += counts.get(t)!;
  }
  const rank = (run: Run) => ranks.get(Math.round(run.duration))!;
  const tied = (run: Run) => counts.get(Math.round(run.duration))! > 1;
  return {
    chronological,
    latest,
    best,
    average: runs.reduce((sum, r) => sum + r.duration, 0) / runs.length,
    rank,
    tied,
  };
}

const splitCache = new WeakMap<
  Run,
  WeakMap<Run, ReturnType<typeof alignedTiming>>
>();
export function plannedSections(reference: Run, run: Run, distance: number) {
  return alignedTiming(reference, run, distance).splits;
}
function alignedTiming(reference: Run, run: Run, plannedDistance?: number) {
  const alignment =
    plannedDistance || reference === run ? undefined : compare(reference, run);
  if (alignment && !alignment.matches)
    return { splits: [], halfway: undefined };
  const distance = plannedDistance ?? reference.distance;
  const middle = distance / 2;
  const position = (d: number) =>
    plannedDistance
      ? (d / plannedDistance) * run.distance
      : (alignment?.ghostDistance(d) ?? d);
  const halfway = sample(run, "d", position(middle)).t;
  const splits = splitRanges(distance).map((s) => {
    const from = position(s.from);
    const to = position(s.to);
    const start = sample(run, "d", from).t,
      end = sample(run, "d", to).t;
    // A missing observation cannot establish a best recorded section.
    const separation = (
      a: (typeof run.points)[number],
      b: (typeof run.points)[number],
    ) => {
      const { x, y } = offset(a, b);
      return Math.hypot(x, y);
    };
    // Planned splits compare progress within an already matched course.
    // Keep strict endpoint checks for geographic bests only.
    const gap =
      (!plannedDistance &&
        s.from === 0 &&
        separation(reference.points[0], run.points[0]) > 10) ||
      (!plannedDistance &&
        s.to === distance &&
        separation(reference.points.at(-1)!, run.points.at(-1)!) > 10) ||
      to - from < (s.to - s.from) * 0.9 ||
      run.points.some(
        (p, i) =>
          i > 0 &&
          p.t - run.points[i - 1].t > 10 &&
          p.t > start &&
          run.points[i - 1].t < end,
      ) ||
      (start === 0 && run.points[0].t > 10) ||
      (end === run.duration &&
        run.duration - run.points[run.points.length - 1].t > 10);
    return {
      from: s.from,
      to: s.to,
      start,
      end,
      elapsed: end - start,
      seconds: Math.round(end) - Math.round(start),
      run,
      gap,
    };
  });
  return { splits, halfway };
}
export function recordedSplits(reference: Run, run: Run) {
  return recordedTiming(reference, run).splits;
}
export function recordedTiming(reference: Run, run: Run) {
  let row = splitCache.get(reference);
  if (!row) splitCache.set(reference, (row = new WeakMap()));
  let result = row.get(run);
  if (!result) row.set(run, (result = alignedTiming(reference, run)));
  return result;
}
