// Android reads a database row through a 2 MB window, so a longer value can be
// written but never read back. Split long values across rows.
type Store = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  getAllKeys(): Promise<readonly string[]>;
  multiGet(
    keys: string[],
  ): Promise<readonly (readonly [string, string | null])[]>;
  multiSet(pairs: [string, string][]): Promise<void>;
  multiRemove(keys: string[]): Promise<void>;
};
// UTF-8 needs up to three bytes per unit, so a part stays under 1.5 MB.
export const partSize = 500_000;
// Saved values are JSON, so none of them can look like this.
const split = /^parts:(\d+)$/;
const partKey = (key: string, i: number) => `${key}#${i}`;

function parts(value: string) {
  const result: string[] = [];
  for (let from = 0; from < value.length;) {
    let to = from + partSize;
    // Half an emoji can't be stored.
    if (/[\uD800-\uDBFF]/.test(value.charAt(to - 1))) to--;
    result.push(value.slice(from, to));
    from = to;
  }
  return result;
}

export function chunked(store: Store) {
  async function oldParts(key: string, kept: number) {
    return (await store.getAllKeys()).filter(
      (k) => k.startsWith(key + "#") && Number(k.slice(key.length + 1)) >= kept,
    );
  }
  return {
    async getItem(key: string) {
      const value = await store.getItem(key);
      const count = Number(value?.match(split)?.[1]);
      if (!count) return value;
      const keys = Array.from({ length: count }, (_, i) => partKey(key, i));
      const found = new Map(await store.multiGet(keys));
      return keys
        .map((k) => {
          const part = found.get(k);
          if (part == null) throw Error("Saved data is incomplete");
          return part;
        })
        .join("");
    },
    async setItem(key: string, value: string) {
      const values = value.length > partSize ? parts(value) : [];
      // One transaction, so a failed save leaves the old value whole.
      if (values.length)
        await store.multiSet([
          [key, `parts:${values.length}`],
          ...values.map((v, i): [string, string] => [partKey(key, i), v]),
        ]);
      else await store.setItem(key, value);
      // The new value is saved. Leftover parts only take up space.
      await oldParts(key, values.length)
        .then((old) => (old.length ? store.multiRemove(old) : undefined))
        .catch(() => {});
    },
    async removeItem(key: string) {
      await store.multiRemove([key, ...(await oldParts(key, 0))]);
    },
  };
}
