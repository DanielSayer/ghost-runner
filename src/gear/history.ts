import { identity, type Run } from "../engine/recording";
import type { Gear } from "./gear";

export type Filter = "Unassigned" | "Other pairs" | "This pair";
type Month = { label: string; ids: string[] };
export type HistoryRow = Month | { run: Run; id: string; pair?: string };

export function shoeHistory(
  runs: Run[],
  gear: Gear,
  shoeId: string,
  filter: Filter,
  year?: number,
) {
  const names = new Map(gear.shoes.map((s) => [s.id, s.name]));
  const years = new Set<number>();
  const rows: HistoryRow[] = [];
  const matches: Run[] = [];
  let month: Month | undefined;
  let period = "";
  for (const run of [...runs].sort((a, b) => b.start - a.start)) {
    const id = identity(run);
    const assigned = gear.assignments[id];
    const group: Filter = !assigned
      ? "Unassigned"
      : assigned === shoeId
        ? "This pair"
        : "Other pairs";
    if (group !== filter) continue;
    const date = new Date(run.start * 1000);
    const y = date.getFullYear();
    years.add(y);
    if (year !== undefined && y !== year) continue;
    const key = y + "-" + date.getMonth();
    if (!month || period !== key) {
      period = key;
      month = {
        label: date.toLocaleDateString("en-AU", {
          month: "long",
          year: "numeric",
        }),
        ids: [],
      };
      rows.push(month);
    }
    month.ids.push(id);
    matches.push(run);
    rows.push({ id, run, pair: assigned ? names.get(assigned) : undefined });
  }
  return { years: [...years], rows, matches };
}

export function toggleRuns(selected: Set<string>, ids: string[]) {
  const next = new Set(selected);
  const remove = ids.every((id) => selected.has(id));
  for (const id of ids) {
    if (remove) next.delete(id);
    else next.add(id);
  }
  return next;
}
