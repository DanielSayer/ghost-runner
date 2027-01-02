import type { Picked } from "../imports/importFiles";
import type { Outcome } from "../imports/results";
import { hasRoute, identity } from "../engine/recording";
import { mergeRuns, savedIndex } from "./mergeRuns";
import type { Run } from "../engine/recording";
import { routeMismatch } from "../engine/alignment";
import { sameLog, validLog, type RunLog } from "../engine/runLog";

// Cache only the verdict. Keeping the alignment for every pair costs far more.
const matches = new WeakMap<Run, WeakMap<Run, string | null>>();
export function mismatch(a: Run, b: Run) {
  let row = matches.get(a);
  if (!row) matches.set(a, (row = new WeakMap()));
  if (!row.has(b)) {
    const reason = routeMismatch(a, b) ?? null;
    row.set(b, reason);
    let reverse = matches.get(b);
    if (!reverse) matches.set(b, (reverse = new WeakMap()));
    reverse.set(a, reason);
  }
  return row.get(b);
}

export function courses(runs: Run[]) {
  const groups: { runs: Run[]; best: number }[] = [];
  for (const run of runs.filter(hasRoute).sort((a, b) => b.start - a.start)) {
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
  const options: Run[] = [];
  let rejected = 0,
    reason: string | undefined;
  let fastest: Run | undefined, previous: Run | undefined;
  for (const run of runs) {
    if (run === you || !hasRoute(run)) continue;
    const problem = mismatch(you, run);
    if (problem) {
      rejected++;
      reason = problem;
      continue;
    }
    options.push(run);
    if (
      !fastest ||
      run.duration < fastest.duration ||
      (run.duration === fastest.duration && run.start > fastest.start)
    )
      fastest = run;
    if (run.start < you.start && (!previous || run.start > previous.start))
      previous = run;
  }
  return {
    fastest,
    previous,
    options,
    reason: rejected === 1 ? reason : undefined,
  };
}

export function preferredGhost(
  preference: "Previous" | "Fastest",
  previous?: Run,
  fastest?: Run,
) {
  const usePrevious = preference === "Previous" && !!previous;
  return { ghost: usePrevious ? previous : fastest, usePrevious };
}

export type Pair = [Run, Run];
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
  | { action: "log"; run: Run; log: RunLog }
  | { action: "rename"; run: Run; name: string }
  | { action: "delete"; run: Run };

export function editRun(saved: Run[], edit: RunEdit) {
  if (!saved.includes(edit.run)) return saved;
  if (edit.action === "delete") return saved.filter((r) => r !== edit.run);
  if (edit.action === "log") {
    const { log, run } = edit;
    if (!validLog(log) || sameLog(log, run.log)) return saved;
    const updated = { ...run };
    if (sameLog(log)) delete updated.log;
    else updated.log = { ...log, notes: log.notes?.trim() || undefined };
    return saved.map((r) => r === run ? updated : r);
  }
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
    // Another export of a saved run can have different fixes, so link the receipt
    // to the run that was kept.
    const runId = identity(runs[savedIndex(runs, file.run)]);
    if (next.some((r, i) => r !== runs[i])) {
      runs = next;
      return { name, status: "Refreshed", runId };
    }
    return { name, status: "Already saved", runId };
  });
  return { runs, outcomes };
}
