import type { Picked } from "../imports/importFiles";
import type { Outcome } from "../imports/results";
import { batch, editRun, type RunEdit } from "./catalog";
import { reconcile } from "./history";
import type { libraryStorage } from "./storage";
import { identity } from "../engine/recording";
import { editGear, emptyGear, type GearEdit } from "../gear/gear";

type Persistence = Pick<
  ReturnType<typeof libraryStorage>,
  "readLibrary" | "saveLibrary" | "saveCourses" | "saveGear"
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
      error: unknown;
    };

export function createLibraryStore(
  persistence: Persistence,
  pick: ImportReader,
) {
  const library: Library = { runs: [], gear: emptyGear, ...reconcile([], []) };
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
        } catch (error) {
          return { status: "failed", step: "read", outcomes: [], error };
        }
        if (!files.length) return { status: "cancelled" };
        const { runs, records } = snapshot.library;
        let result;
        try {
          result = batch(runs, files);
        } catch (error) {
          return { status: "failed", step: "process", outcomes: [], error };
        }
        if (result.runs === runs)
          return { status: "unchanged", outcomes: result.outcomes };

        let library;
        try {
          const { gear } = snapshot.library;
          const shoe = gear.shoes.find((s) => s.isDefault);
          const added = result.outcomes.flatMap((o) =>
            o.status === "Imported" && o.runId ? [o.runId] : [],
          );
          const next =
            shoe && added.length
              ? editGear(gear, { action: "assign", id: shoe.id, runIds: added })
              : gear;
          library = await persistence.saveLibrary(result.runs, records, next);
        } catch (error) {
          return {
            status: "failed",
            step: "save",
            error,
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
        let { gear } = snapshot.library;
        if (
          edit.action === "delete" &&
          identity(edit.run) in gear.assignments
        ) {
          const assignments = { ...gear.assignments };
          delete assignments[identity(edit.run)];
          gear = { ...gear, assignments };
        }
        const library = await persistence.saveLibrary(next, records, gear);
        publish({ library });
        return true;
      } catch {
        return false;
      } finally {
        release();
      }
    },
    async editGear(edit: GearEdit) {
      if (!acquire()) return false;
      try {
        const { library } = snapshot;
        const gear = editGear(library.gear, edit);
        await persistence.saveGear(gear, library.runs);
        publish({ library: { ...library, gear } });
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
        publish({ library: { ...snapshot.library, ...history } });
        return true;
      } catch {
        return false;
      } finally {
        release();
      }
    },
  };
}
