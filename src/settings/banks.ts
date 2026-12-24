// Only switch the active library after every staged value has been read back.
// The inactive bank can be reused on a later restore.
type Store = {
  getItem(k: string): Promise<string | null>;
  setItem(k: string, v: string): Promise<void>;
  removeItem(k: string): Promise<void>;
};
const pointer = "ghost-bank-v1";
export const keys = [
  "runs",
  "courses",
  "segments",
  "targets",
  "preferences",
  "replay",
  "theme",
].map((k) => "ghost-" + k + "-v1");
export function banks(store: Store) {
  let locked = false,
    writing = 0,
    revision = 0;
  async function active() {
    const id = await store.getItem(pointer);
    if (id !== null && id !== "b:") throw Error("Unknown library");
    return id ?? "";
  }
  async function mutate(k: string, v: string | null) {
    if (locked) throw Error("Restore in progress");
    writing++;
    revision++;
    try {
      const key = (await active()) + k;
      if (v === null) await store.removeItem(key);
      else await store.setItem(key, v);
    } finally {
      writing--;
    }
  }
  async function clear(prefix: string) {
    await Promise.all(
      keys.map((k) => store.removeItem(prefix + k).catch(() => {})),
    );
  }
  return {
    resume() {
      locked = false;
    },
    getItem: async (k: string) => store.getItem((await active()) + k),
    setItem: mutate,
    removeItem: (k: string) => mutate(k, null),
    async snapshot() {
      const version = revision;
      const prefix = await active();
      const values = await Promise.all(
        keys.map((k) => store.getItem(prefix + k)),
      );
      if (writing || locked || revision !== version)
        throw Error("Library changed. Try again.");
      return { version, values };
    },
    async install(version: number, values: (string | null)[]) {
      if (
        writing ||
        locked ||
        revision !== version ||
        values.length !== keys.length
      )
        throw Error("Library changed. Preview again.");
      locked = true;
      let next: string | undefined;
      try {
        const old = await active();
        next = old ? "" : "b:";
        for (const [i, k] of keys.entries()) {
          const v = values[i];
          if (v === null) await store.removeItem(next + k);
          else await store.setItem(next + k, v);
          if ((await store.getItem(next + k)) !== v)
            throw Error("Storage verification failed");
        }
        if (next) await store.setItem(pointer, next);
        else await store.removeItem(pointer);
        revision++;
        await clear(old);
        // The appearance provider unlocks after unmounting stale screens.
      } catch (error) {
        if (next !== undefined) {
          const current = await active().catch(() => undefined);
          if (current !== undefined && current !== next) await clear(next);
        }
        locked = false;
        throw error;
      }
    },
  };
}
