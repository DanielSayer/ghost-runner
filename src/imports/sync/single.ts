// Android can freeze the app during a check. Opening it must not wait on that
// check for good, or settle for its failure.
export const stale = 2 * 60_000;

/** Share one check between callers, replacing it when stuck or unsuccessful. */
export function single<T>(
  check: (from: T) => Promise<boolean>,
  now: () => number = Date.now,
) {
  let current: { started: number; result: Promise<boolean> } | undefined;
  return async function run(from: T): Promise<boolean> {
    if (current && now() - current.started < stale)
      return (await current.result) || run(from);
    const result = check(from).finally(() => {
      if (current === mine) current = undefined;
    });
    const mine = { started: now(), result };
    current = mine;
    return result;
  };
}
