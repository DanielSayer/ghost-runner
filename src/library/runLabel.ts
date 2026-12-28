import type { Run } from "../engine/recording";

export function logLabel({ log }: Run) {
  return [log?.type, log?.exertion && `Effort ${log.exertion}/10`]
    .filter(Boolean)
    .join(" · ");
}

export const date = (run: Run) => formatDate(new Date(run.start * 1000));

export const formatDate = (date: Date) =>
  date.toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

// Keep custom recording names but normalise filenames that are just dates.
export function runLabels(run: Run) {
  const day = date(run);
  const named = run.name !== day && run.name.replace(/^0/, "") !== day;
  return {
    title: named ? run.name : day,
    date: day,
    customName: named ? run.name : undefined,
    subtitle: named ? day : undefined,
  };
}

export const runLabel = (run: Run) => runLabels(run).title;

export const count = (n: number, noun: string) =>
  `${n} ${noun}${n === 1 ? "" : "s"}`;
