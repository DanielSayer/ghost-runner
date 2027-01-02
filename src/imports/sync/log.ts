import { stale } from "./single";

// A short record of automatic checks. Checks run unseen, so without this a
// missed run can't be explained. It stays on the phone unless the runner shares it.
export type Trigger = "background" | "opened" | "switch" | "manual";
export type Check = {
  at: number;
  from: Trigger;
  // Missing when the check never finished, such as when Android stopped it.
  took?: number;
  ok?: boolean;
  // Runs that failed and will be tried again.
  waiting?: number;
  notes: string[];
};
type Store = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

const key = "ghost-auto-import-log-v1";
const kept = 40;

function decode(raw: string | null): Check[] {
  try {
    const value: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter(
      (c): c is Check =>
        Number.isFinite(c?.at) &&
        typeof c.from === "string" &&
        Array.isArray(c.notes),
    );
  } catch {
    return [];
  }
}

export function checkLog(store: Store) {
  let pending: Promise<unknown> = Promise.resolve();
  const read = async () => decode(await store.getItem(key));
  const save = (check: Check) => {
    // Logging must never stop an import.
    pending = pending
      .then(async () => {
        const others = (await read()).filter((c) => c.at !== check.at);
        const next = [...others, check].sort((a, b) => a.at - b.at);
        await store.setItem(key, JSON.stringify(next.slice(-kept)));
      })
      .catch(() => {});
    return pending;
  };
  return { read, save };
}

/** The reason for a failure, without links because they can grant access. */
export function reason(error: unknown) {
  const { message, detail } = (error ?? {}) as Record<string, unknown>;
  return [message, detail]
    .filter((v): v is string => typeof v === "string" && !!v)
    .join(" · ")
    .replace(/\w+:\/\/\S+/g, "[link]")
    .slice(0, 300);
}

export function outcome({ at, took, ok, waiting }: Check) {
  if (took === undefined)
    return Date.now() - at < stale ? "checking" : "didn’t finish";
  if (!ok) return "failed";
  return waiting ? "will retry" : "ok";
}

export function logText(checks: Check[], about: string[]) {
  const time = (at: number) =>
    new Date(at).toLocaleString("en-AU", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  return [
    ...about,
    "",
    ...checks.toReversed().map((check) => {
      const { at, from, took, notes } = check;
      const length =
        took === undefined ? "" : ` in ${(took / 1000).toFixed(1)} s`;
      return [
        `${time(at)} · ${from} · ${outcome(check)}${length}`,
        ...notes,
      ].join("\n  ");
    }),
  ].join("\n");
}
