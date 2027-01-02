import { withCourses } from "../library/history";
import { identity } from "../engine/recording";
import type { Run } from "../engine/recording";

export type Outcome = {
  name: string;
  runId?: string;
  status: "Imported" | "Already saved" | "Refreshed" | "Failed";
  error?: string;
};

// A notification can open the app later, so it carries the runs it announced.
export const resultsId = (runs: Run[]) => runs.map(identity).join(",");
export const announcedRuns = (id: string) =>
  id
    .split(",")
    .map((runId): Outcome => ({ name: "", runId, status: "Imported" }));

type Course = { name: string; named?: boolean; runs: Run[] };
export type ImportResult = {
  run: Run;
  course?: Course;
  updated: boolean;
};

export function changedImport(status: Outcome["status"]) {
  return status === "Imported" || status === "Refreshed";
}

export function shouldDismissImport(
  status: "saved" | "unchanged" | "failed" | "busy" | "cancelled",
) {
  return status !== "busy" && status !== "cancelled";
}

export function hasSkippedFiles(outcomes: Outcome[]) {
  return outcomes.some(
    (o) => o.status === "Failed" || o.status === "Already saved",
  );
}

// A ZIP may contain multiple decodes of a single recording. Show the final
// saved version once, even if the second copy added sensor data.
export function importedRuns(
  courses: Course[],
  outcomes: Outcome[],
  runs = courses.flatMap((c) => c.runs),
) {
  const changes = new Map<string, "Imported" | "Refreshed">();
  for (const { runId, status } of outcomes) {
    if (runId && changedImport(status)) {
      if (changes.get(runId) !== "Imported") changes.set(runId, status);
    }
  }
  const pages: ImportResult[] = [];
  if (!changes.size) return pages;
  for (const { run, course } of withCourses(courses, runs)) {
    const status = changes.get(identity(run));
    if (status) pages.push({ run, course, updated: status === "Refreshed" });
  }
  return pages.sort((a, b) => b.run.start - a.run.start);
}
