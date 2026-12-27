import type { Picked } from "../imports/importFiles";
import type { Outcome } from "../imports/results";
import { batch, editRun, type RunEdit } from "./catalog";
import { reconcile } from "./history";
import type { libraryStorage } from "./storage";

type Persistence = Pick<
  ReturnType<typeof libraryStorage>,
  "readLibrary" | "saveLibrary" | "saveCourses"
>;
type Library = Awaited<ReturnType<Persistence["readLibrary"]>>;
type CourseChange = { name: string } | { favourite: boolean };
export type ImportReader = () => Promise<Picked[]>;
type ImportResult =
  | { status: "saved" | "unchanged"; outcomes: Outcome[] }
  | { status: "cancelled" | "busy" }
  | {
      status: "failed";
      step: "read" | "process" | "save";
      outcomes: Outcome[];
    };

export function createLibraryStore(
  persistence: Persistence,
  pick: ImportReader,
) {
  const library: Library = { runs: [], ...reconcile([], []) };
  let snapshot = {
    library,
    busy: true,
    failed: false,
  };
  let locked = false;
  const listeners = new Set<() => void>();

  function publish(change: Partial<typeof snapshot>) {
    snapshot = { ...snapshot, ...change };
    listeners.forEach((listener) => listener());
  }

  function acquire(loading = false) {
    if (locked || (!loading && (snapshot.busy || snapshot.failed)))
      return false;
    locked = true;
    publish({ busy: true, failed: false });
    return true;
  }

  function release() {
    locked = false;
    publish({ busy: false });
  }

  return {
    snapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async load() {
      if (!acquire(true)) return;
      try {
        const library = await persistence.readLibrary();
        publish({ library });
      } catch {
        publish({ failed: true });
      } finally {
        release();
      }
    },
    async importRuns(reader = pick): Promise<ImportResult> {
      if (!acquire()) return { status: "busy" };
      try {
        let files;
        try {
          files = await reader();
        } catch {
          return { status: "failed", step: "read", outcomes: [] };
        }
        if (!files.length) return { status: "cancelled" };
        const { runs, records } = snapshot.library;
        let result;
        try {
          result = batch(runs, files);
        } catch {
          return { status: "failed", step: "process", outcomes: [] };
        }
        if (result.runs === runs)
          return { status: "unchanged", outcomes: result.outcomes };

        let library;
        try {
          library = await persistence.saveLibrary(result.runs, records);
        } catch {
          return {
            status: "failed",
            step: "save",
            outcomes: result.outcomes.map((o) =>
              o.status === "Imported" || o.status === "Refreshed"
                ? { ...o, status: "Failed", error: "Not saved." }
                : o,
            ),
          };
        }
        publish({ library });
        return { status: "saved", outcomes: result.outcomes };
      } finally {
        release();
      }
    },
    async editRun(edit: RunEdit) {
      if (!acquire()) return false;
      try {
        const { runs, records } = snapshot.library;
        const next = editRun(runs, edit);
        if (next === runs) return false;
        const library = await persistence.saveLibrary(next, records);
        publish({ library });
        return true;
      } catch {
        return false;
      } finally {
        release();
      }
    },
    async editCourse(id: string, change: CourseChange) {
      if (!acquire()) return false;
      try {
        const { runs, records } = snapshot.library;
        const next = records.map((record) =>
          record.id === id
            ? {
                ...record,
                ...("name" in change
                  ? { name: change.name.trim().slice(0, 40) }
                  : change),
              }
            : record,
        );
        const history = reconcile(runs, next);
        await persistence.saveCourses(history.records);
        publish({ library: { runs, ...history } });
        return true;
      } catch {
        return false;
      } finally {
        release();
      }
    },
  };
}
