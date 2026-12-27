export const runTypes = [
  "Easy",
  "Recovery",
  "Long run",
  "Tempo",
  "Intervals",
  "Race",
  "Time trial",
  "Other",
] as const;
export type RunType = (typeof runTypes)[number];
export type RunLog = {
  type?: RunType;
  exertion?: number;
  notes?: string;
};
export const notesLimit = 2000;

export function validLog(log: RunLog) {
  return (
    !!log &&
    typeof log === "object" &&
    !Array.isArray(log) &&
    Object.keys(log).every((k) => ["type", "exertion", "notes"].includes(k)) &&
    (log.type === undefined || runTypes.includes(log.type)) &&
    (log.exertion === undefined ||
      (Number.isInteger(log.exertion) &&
        log.exertion >= 1 &&
        log.exertion <= 10)) &&
    (log.notes === undefined ||
      (typeof log.notes === "string" && log.notes.length <= notesLimit))
  );
}

export function sameLog(a: RunLog = {}, b: RunLog = {}) {
  return (
    a.type === b.type &&
    a.exertion === b.exertion &&
    (a.notes ?? "").trim() === (b.notes ?? "").trim()
  );
}
