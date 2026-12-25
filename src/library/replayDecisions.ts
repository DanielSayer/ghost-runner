import type { Run } from "../engine/recording";
import type { Pair } from "./catalog";
import { bookmark, restore, unavailableReplay } from "./replayBookmark";

export const replayRestoreError =
  "Couldn’t restore the replay. Choose two runs to start again.";

export function launchReplay(runs: Run[], value: unknown, superseded: boolean) {
  if (superseded || value === undefined) return { action: "ignore" } as const;
  const replay = restore(runs, value);
  return replay
    ? ({ action: "resume", ...replay } as const)
    : ({ action: "discard", message: unavailableReplay(value) } as const);
}

export function resolveReplay(
  previous: Run[],
  runs: Run[],
  pair: Pair | undefined,
  time: number,
) {
  if (previous === runs || !pair) return { action: "keep" } as const;
  try {
    const value = bookmark(pair, time);
    const replay = restore(runs, value);
    return replay
      ? ({ action: "resolve", ...replay } as const)
      : ({ action: "drop", message: unavailableReplay(value, true) } as const);
  } catch {
    return { action: "drop", message: replayRestoreError } as const;
  }
}
