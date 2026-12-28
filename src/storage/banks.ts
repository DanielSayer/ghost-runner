function serialQueue() {
  let pending = Promise.resolve();
  return function enqueue<T>(task: () => Promise<T>) {
    const result = pending.then(task);
    pending = result.then(
      () => {},
      () => {},
    );
    return result;
  };
}

// Only switch the active library after every staged value has been read back.
// The inactive bank can be reused on a later restore.
type Store = {
  getItem(k: string): Promise<string | null>;
  setItem(k: string, v: string): Promise<void>;
  removeItem(k: string): Promise<void>;
};
const pointer = "ghost-bank-v1";
export const keys = {
  gear: "ghost-gear-v1",
  avatar: "ghost-avatar-v1",
  cabinet: "ghost-cabinet-v1",
  runs: "ghost-runs-v1",
  courses: "ghost-courses-v1",
  segments: "ghost-segments-v1",
  targets: "ghost-targets-v1",
  preferences: "ghost-preferences-v1",
  /** Retired launch bookmark. Restore clears it, regular saves preserve it. */
  replay: "ghost-replay-v1",
  theme: "ghost-theme-v1",
} as const;
type Key = (typeof keys)[keyof typeof keys];
export type BankValues = Record<Key, string | null>;
const bankKeys = Object.values(keys);
export function banks(store: Store) {
  let locked = false,
    writing = 0,
    revision = 0;
  async function active() {
    const id = await store.getItem(pointer);
    if (id !== null && id !== "b:") throw Error("Unknown library");
    return id ?? "";
  }

  const enqueue = serialQueue();
  async function write(task: () => Promise<void>) {
    if (locked) throw Error("Restore in progress");
    writing++;
    revision++;
    try {
      await enqueue(task);
    } finally {
      writing--;
    }
  }
  let cleanupPending = false;
  async function stage(
    value: (key: Key, old: string) => Promise<string | null>,
  ) {
    let next: string | undefined;
    try {
      const old = await active();
      next = old ? "" : "b:";
      for (const k of bankKeys) {
        const v = await value(k, old);
        if (v === null) await store.removeItem(next + k);
        else await store.setItem(next + k, v);
        if ((await store.getItem(next + k)) !== v)
          throw Error("Storage verification failed");
      }
      if (next) await store.setItem(pointer, next);
      else await store.removeItem(pointer);

      await clear(old);
    } catch (error) {
      if (next !== undefined) {
        const current = await active().catch(() => undefined);
        if (current !== undefined && current !== next) await clear(next);
      }

      throw error;
    }
  }
  async function clear(prefix: string) {
    // A failed cleanup must never turn a committed pointer switch into a failed save.
    const results = await Promise.allSettled(
      bankKeys.map(async (k) => store.removeItem(prefix + k)),
    );
    cleanupPending = results.some((r) => r.status === "rejected");
  }
  return {
    resume() {
      locked = false;
    },
    getItem: (k: Key) =>
      enqueue(async () => store.getItem((await active()) + k)),
    setItem: (k: Key, v: string) =>
      write(async () => {
        const prefix = await active();
        await store.setItem(prefix + k, v);
        if (cleanupPending) await clear(prefix ? "" : "b:");
      }),

    // Copy only the smaller, unrelated settings. Never read the old GPS payload.
    saveLibrary(runs: string, courses: string, gear?: string) {
      return write(() =>
        stage(async (key, old) => {
          if (key === keys.runs) return runs;
          if (key === keys.courses) return courses;
          if (key === keys.gear && gear !== undefined) return gear;
          return store.getItem(old + key);
        }),
      );
    },
    async snapshot() {
      if (writing || locked) throw Error("Library changed. Try again.");
      const version = revision;
      const prefix = await active();
      const values = Object.fromEntries(
        await Promise.all(
          bankKeys.map(async (key) => [key, await store.getItem(prefix + key)]),
        ),
      ) as BankValues;
      if (writing || locked || revision !== version)
        throw Error("Library changed. Try again.");
      return { version, values };
    },
    async install(version: number, values: BankValues) {
      if (
        writing ||
        locked ||
        revision !== version ||
        bankKeys.some((key) => values[key] === undefined)
      )
        throw Error("Library changed. Preview again.");
      locked = true;

      try {
        await enqueue(() => stage(async (key) => values[key]));
        revision++;
        // The appearance provider unlocks after unmounting stale screens.
      } catch (error) {
        locked = false;
        throw error;
      }
    },
  };
}
