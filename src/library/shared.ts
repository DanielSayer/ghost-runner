import { pick } from "../imports/localFiles";
import Storage from "../storage/storage";
import { createLibraryStore } from "./libraryStore";
import { libraryStorage } from "./storage";

type Store = ReturnType<typeof createLibraryStore>;
let shared: Store | undefined;

// Background imports and open screens must edit the same library. Two stores
// would each write back their own copy and lose the other's runs.
export function sharedLibrary() {
  return (shared ??= createLibraryStore(libraryStorage(Storage), () => pick()));
}

// A restore replaces storage and remounts the session, so drop the old copy.
export function adoptLibrary(store: Store) {
  shared = store;
  return () => {
    if (shared === store) shared = undefined;
  };
}

export async function loadedLibrary() {
  const store = sharedLibrary();
  if (store.snapshot().busy) await store.load();
  if (store.snapshot().busy)
    await new Promise<void>((resolve) => {
      const stop = store.subscribe(() => {
        if (store.snapshot().busy) return;
        stop();
        resolve();
      });
    });
  return store.snapshot().failed ? undefined : store;
}
