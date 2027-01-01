import { identity, type Run } from "../../engine/recording";
import type { createLibraryStore } from "../../library/libraryStore";
import {
  ProviderError,
  selectedSources,
  type Activity,
  type ActivityProvider,
} from "../activityProvider";
import { readSources } from "../importFiles";
import type { Source } from "../sources";
import type { Ledger, syncLedger } from "./ledger";

// Providers limit downloads (COROS: 50 a day). Leave most for manual imports.
const downloads = 5;
const attempts = 3;
// Far enough back for a watch that uploads late or a phone that was off.
const windowDays = 14;

export function dayKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("");
}

// Recognise a saved run without downloading it. The watch writes the same start
// to the list and the FIT. Anything less certain is left for import to compare.
export function savedActivity(
  activity: Activity,
  runs: Run[],
  seen: Ledger["seen"],
) {
  const id = seen[activity.id];
  const linked =
    typeof id === "string" && runs.find((run) => identity(run) === id);
  if (linked) return linked;
  const { start, end } = activity;
  if (start === undefined || end === undefined) return;
  return runs.find(
    (run) =>
      Math.abs(run.start - start) <= 2 &&
      Math.abs(run.start + run.duration - end) <= 5,
  );
}

export async function syncRuns({
  provider,
  store,
  ledger,
  now = new Date(),
}: {
  provider: Pick<ActivityProvider, "name" | "list" | "recording">;
  store: Pick<ReturnType<typeof createLibraryStore>, "snapshot" | "importRuns">;
  ledger: ReturnType<typeof syncLedger>;
  now?: Date;
}): Promise<{ imported: Run[]; error?: unknown }> {
  const { since, seen } = await ledger.read();
  const from = new Date(now);
  from.setDate(from.getDate() - windowDays);
  const first = new Date(Math.max(from.getTime(), since * 1000));
  let activities: Activity[];
  try {
    activities = await provider.list(dayKey(first), dayKey(now), () => {});
  } catch (error) {
    return { imported: [], error };
  }

  const { runs } = store.snapshot().library;
  const marks: Ledger["seen"] = {};
  const fresh: Activity[] = [];
  for (const activity of activities) {
    const mark = seen[activity.id];
    // A linked run stays handled after the runner deletes it.
    if (typeof mark === "string" || (mark ?? 0) >= attempts) continue;
    const day = activity.date.replaceAll("-", "");
    if (
      activity.start === undefined
        ? day < dayKey(first)
        : activity.start < since
    )
      continue;
    const saved = savedActivity(activity, runs, seen);
    if (saved) marks[activity.id] = identity(saved);
    else fresh.push(activity);
  }
  fresh.sort(
    (a, b) => (a.start ?? 0) - (b.start ?? 0) || a.date.localeCompare(b.date),
  );

  const failed = (id: string) => {
    marks[id] = Number(seen[id] ?? 0) + 1;
  };
  // Download before taking the library lock so the app stays usable.
  const ready: Activity[] = [];
  const sources: Source[] = [];
  let error: unknown;
  for (const activity of fresh.slice(0, downloads)) {
    try {
      const bytes = await provider.recording(activity);
      const [source] = selectedSources(provider, [activity]);
      sources.push({ ...source, read: async () => bytes });
      ready.push(activity);
    } catch (e) {
      if (e instanceof ProviderError && e.kind === "recording")
        failed(activity.id);
      else {
        error = e;
        break;
      }
    }
  }

  const imported: Run[] = [];
  if (sources.length) {
    const files = await readSources(sources);
    const result = await store.importRuns(async () => files);
    if (result.status === "saved" || result.status === "unchanged") {
      const saved = new Map(
        store.snapshot().library.runs.map((run) => [identity(run), run]),
      );
      result.outcomes.forEach(({ status, runId }, i) => {
        if (!runId) return failed(ready[i].id);
        marks[ready[i].id] = runId;
        const run = saved.get(runId);
        if (status === "Imported" && run) imported.push(run);
      });
    }
  }
  if (Object.keys(marks).length)
    await ledger.update((l) => ({ seen: { ...l.seen, ...marks } }));
  return { imported, error };
}
