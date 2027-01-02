// Which provider activities this phone has already dealt with. It stays out of
// backups because it belongs to the account connected on this device.
export type Ledger = {
  auto: boolean;
  // Automatic imports start here, in seconds since 1970.
  since: number;
  // The saved run's identity, or when to try a failed download again, in seconds
  // since 1970. Earlier versions stored a count, which reads as long past.
  seen: Record<string, string | number>;
  // A lost connection has already been reported.
  alerted: boolean;
};
type Store = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

const remembered = 500;

function decode(raw: string | null): Ledger {
  const empty: Ledger = { auto: false, since: 0, seen: {}, alerted: false };
  try {
    const value = JSON.parse(raw ?? "null");
    if (!value || typeof value !== "object") return empty;
    return {
      auto: value.auto === true && Number.isFinite(value.since),
      since: Number.isFinite(value.since) ? value.since : 0,
      seen: Object.fromEntries(
        Object.entries(value.seen ?? {}).filter(
          (entry): entry is [string, string | number] =>
            typeof entry[1] === "string" || typeof entry[1] === "number",
        ),
      ),
      alerted: value.alerted === true,
    };
  } catch {
    // Losing this only costs a repeat download, which import then deduplicates.
    return empty;
  }
}

export function syncLedger(store: Store, provider: string) {
  const key = `ghost-${provider.toLowerCase()}-sync-v1`;
  let pending: Promise<unknown> = Promise.resolve();
  const read = async () => decode(await store.getItem(key));
  return {
    read,
    // Queue changes so a switch tapped mid-check is never overwritten.
    update(change: (ledger: Ledger) => Partial<Ledger>) {
      const result = pending.then(async () => {
        const ledger = await read();
        const next = { ...ledger, ...change(ledger) };
        next.seen = Object.fromEntries(
          Object.entries(next.seen).slice(-remembered),
        );
        await store.setItem(key, JSON.stringify(next));
      });
      pending = result.catch(() => {});
      return result;
    },
  };
}
