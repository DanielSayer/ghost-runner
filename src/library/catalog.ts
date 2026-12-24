import { mergeRuns } from "./mergeRuns";
import {
  Run,
  compare,
  coverageMismatch,
  watchFields,
  validZoneTimes,
  validBoundaries,
} from "../engine/race";

// Cache only the verdict. Keeping the alignment for every pair costs far more.
const matches = new WeakMap<Run, WeakMap<Run, string | null>>();
export function mismatch(a: Run, b: Run) {
  let row = matches.get(a);
  if (!row) matches.set(a, (row = new WeakMap()));
  if (!row.has(b)) {
    const reason = coverageMismatch(a, b) ?? compare(a, b).reason ?? null;
    row.set(b, reason);
    let reverse = matches.get(b);
    if (!reverse) matches.set(b, (reverse = new WeakMap()));
    reverse.set(a, reason);
  }
  return row.get(b);
}

export function courses(runs: Run[]) {
  const groups: { runs: Run[]; best: number }[] = [];
  for (const run of [...runs].sort((a, b) => b.start - a.start)) {
    const group = groups.find((g) =>
      g.runs.every((other) => !mismatch(run, other)),
    );
    if (group) {
      group.runs.push(run);
      group.best = Math.min(group.best, run.duration);
    } else groups.push({ runs: [run], best: run.duration });
  }
  return groups;
}

export function suggestions(you: Run, runs: Run[]) {
  let fastest: Run | undefined, previous: Run | undefined;
  for (const run of runs) {
    if (run === you || mismatch(you, run)) continue;
    if (
      !fastest ||
      run.duration < fastest.duration ||
      (run.duration === fastest.duration && run.start > fastest.start)
    )
      fastest = run;
    if (run.start < you.start && (!previous || run.start > previous.start))
      previous = run;
  }
  return { fastest, previous };
}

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
export type Pair = [Run, Run];
export function bookmark([you, ghost]: Pair, time: number) {
  return { you: identity(you), ghost: identity(ghost), time };
}
export function restore(
  runs: Run[],
  value: unknown,
): { pair: Pair; time: number } | undefined {
  if (
    !value ||
    typeof value !== "object" ||
    !("time" in value) ||
    typeof value.time !== "number" ||
    !Number.isFinite(value.time) ||
    !("you" in value) ||
    !("ghost" in value) ||
    value.you === value.ghost
  )
    return;
  const you = runs.filter((r) => identity(r) === value.you),
    ghost = runs.filter((r) => identity(r) === value.ghost);
  if (you.length !== 1 || ghost.length !== 1 || mismatch(you[0], ghost[0]))
    return;
  return {
    pair: [you[0], ghost[0]],
    time: Math.min(
      Math.max(0, value.time),
      Math.max(you[0].duration, ghost[0].duration),
    ),
  };
}

export type Picked = { name: string } & ({ run: Run } | { error: string });
export type Outcome = {
  name: string;
  runId?: string;
  status: "Imported" | "Already saved" | "Refreshed" | "Failed";
  error?: string;
};
export function importComparison<T extends { runs: Run[] }>(
  groups: T[],
  outcomes: Outcome[],
) {
  const ids = new Set(
    outcomes.filter((o) => o.status !== "Failed").map((o) => o.runId),
  );
  return groups.find(
    (g) => g.runs.length > 1 && g.runs.some((r) => ids.has(identity(r))),
  );
}
export type RunEdit =
  { action: "rename"; run: Run; name: string } | { action: "delete"; run: Run };

export function editRun(saved: Run[], edit: RunEdit) {
  if (!saved.includes(edit.run)) return saved;
  if (edit.action === "delete") return saved.filter((r) => r !== edit.run);
  const name = edit.name.trim();
  if (!name || name.length > 60 || name === edit.run.name) return saved;
  return saved.map((r) => (r === edit.run ? { ...r, name } : r));
}

export function batch(saved: Run[], files: Picked[]) {
  let runs = saved;
  const outcomes = files.map((file): Outcome => {
    const { name } = file;
    if ("error" in file) return { name, status: "Failed", error: file.error };
    const next = mergeRuns(runs, [file.run]);
    if (next.length > runs.length) {
      runs = next;
      return { name, status: "Imported", runId: identity(file.run) };
    }
    if (next.some((r, i) => r !== runs[i])) {
      runs = next;
      return { name, status: "Refreshed", runId: identity(file.run) };
    }
    return { name, status: "Already saved", runId: identity(file.run) };
  });
  return { runs, outcomes };
}

const validHr = (n: unknown) =>
  typeof n === "number" && Number.isFinite(n) && n > 0;
export function decodeRuns(raw: string | null): Run[] {
  if (raw === null) return [];
  const runs = JSON.parse(raw);
  if (
    !Array.isArray(runs) ||
    !runs.every(
      (r: Run) =>
        r &&
        !r.composite &&
        !r.effort &&
        !r.target &&
        typeof r.name === "string" &&
        Number.isFinite(r.start) &&
        Number.isFinite(r.duration) &&
        r.duration > 0 &&
        Number.isFinite(r.distance) &&
        r.distance > 0 &&
        Array.isArray(r.points) &&
        r.points.length >= 2 &&
        r.points.every(
          (p, i) =>
            p &&
            [p.lat, p.lon, p.t, p.d].every(Number.isFinite) &&
            (p.hr == null || validHr(p.hr)) &&
            [p.spm, p.power, p.altitude].every(
              (v) => v == null || Number.isFinite(v),
            ) &&
            (!i || (p.t > r.points[i - 1].t && p.d >= r.points[i - 1].d)),
        ) &&
        (!r.warning || typeof r.warning === "string") &&
        [r.session?.distance, r.session?.timer].every(
          (n) => n == null || Number.isFinite(n),
        ) &&
        (r.session?.sport == null || typeof r.session.sport === "string") &&
        watchFields.every(
          (k) => r.session?.[k] == null || Number.isFinite(r.session[k]),
        ) &&
        (r.session?.hrZones == null ||
          (validZoneTimes(r.session.hrZones.seconds) &&
            (r.session.hrZones.boundaries == null ||
              validBoundaries(
                r.session.hrZones.boundaries,
                r.session.hrZones.seconds.length,
              )))) &&
        [r.session?.avgHr, r.session?.maxHr].every(
          (n) => n == null || validHr(n),
        ),
    )
  )
    throw Error("Unreadable saved runs");
  return runs;
}

export function orderedWriter<T>(write: (value: T) => Promise<void>) {
  let pending = Promise.resolve();
  return (value: T) => {
    const result = pending.then(() => write(value));
    pending = result.catch(() => {});
    return result;
  };
}
