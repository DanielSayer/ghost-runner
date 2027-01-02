import { prepareMatches, type MatchStorage } from "../library/matches";
import { strToU8 } from "fflate";
import type { Plan } from "../target/plan";
import {
  combinedRuns,
  combine,
  fromStorage,
  parseBackup,
  values,
} from "./backup";
import { keys, type banks } from "../storage/banks";

type BackupStore = Pick<ReturnType<typeof banks>, "snapshot" | "install"> & {
  matchStorage?: MatchStorage;
};

export function backupWorkflow(store: BackupStore) {
  return {
    async sizeKB() {
      const snapshot = await store.snapshot();
      return (
        Object.values(snapshot.values).reduce(
          (size, value) => size + (value ? strToU8(value).length : 0),
          0,
        ) / 1024
      );
    },
    async export(validPlans?: Record<string, Plan>) {
      const snapshot = await store.snapshot();
      const data = validPlans
        ? { ...snapshot.values, [keys.targets]: JSON.stringify(validPlans) }
        : snapshot.values;
      return JSON.stringify(fromStorage(data));
    },
    async preview(raw: string) {
      const incoming = parseBackup(raw);
      const snapshot = await store.snapshot();
      const local = fromStorage(snapshot.values);
      const matches =
        store.matchStorage &&
        (await prepareMatches(
          combinedRuns(local, incoming),
          store.matchStorage,
        ));
      const merged = combine(local, incoming);
      const newRuns = merged.runs.length - local.runs.length;
      return {
        newRuns,
        newShoes: merged.gear.shoes.length - local.gear.shoes.length,
        newAssignments: Object.entries(incoming.gear.assignments).filter(
          ([id, shoe]) => shoe && !(id in local.gear.assignments),
        ).length,
        alreadySaved: incoming.runs.length - newRuns,
        newCourses: merged.courses.length - local.courses.length,
        newSegments: merged.segments.length - local.segments.length,
        newPlans:
          Object.keys(merged.plans).length - Object.keys(local.plans).length,
        settings: { ...incoming.settings },
        async confirm(restoreSettings: boolean) {
          await store.install(snapshot.version, {
            ...values(
              restoreSettings
                ? { ...merged, settings: incoming.settings }
                : merged,
            ),
            [keys.avatar]: snapshot.values[keys.avatar],
            [keys.cabinet]: snapshot.values[keys.cabinet],
          });
          await matches?.persist();
          return merged.runs.length;
        },
      };
    },
  };
}

export type RestorePreview = Awaited<
  ReturnType<ReturnType<typeof backupWorkflow>["preview"]>
>;
