import { generatedCourseName } from "./courseName";
import { identity } from "../engine/recording";
import { courses } from "./catalog";
import type { Run } from "../engine/recording";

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
        (r.favourite === undefined || typeof r.favourite === "boolean") &&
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
        fallback: generatedCourseName(g.runs[g.runs.length - 1].distance),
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
// History, receipts and medals cover the entire library, including runs
// that cannot belong to a geographic course.
export function withCourses<G extends { runs: Run[] }>(
  groups: G[],
  runs: Run[],
) {
  const courses = new Map<Run, G>();
  for (const group of groups)
    for (const run of group.runs) courses.set(run, group);
  return runs.map((run) => ({ run, course: courses.get(run) }));
}

export function chronological(a: Run, b: Run) {
  return a.start - b.start || identity(a).localeCompare(identity(b));
}

export function statistics(runs: Run[]) {
  const ordered = [...runs].sort(chronological);
  const latest = ordered[ordered.length - 1];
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
    chronological: ordered,
    latest,
    best,
    average: runs.reduce((sum, r) => sum + r.duration, 0) / runs.length,
    rank,
    tied,
  };
}
