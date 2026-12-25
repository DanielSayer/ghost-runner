import type { Run } from "../engine/recording";

export const date = (run: Run) =>
  new Date(run.start * 1000).toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

// Keep custom recording names but normalise filenames that are just dates.
export function runLabel(run: Run) {
  const title = date(run);
  return run.name.replace(/^0/, "") === title ? title : run.name;
}

export const count = (n: number, noun: string) =>
  `${n} ${noun}${n === 1 ? "" : "s"}`;
