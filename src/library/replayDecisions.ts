import type { Run } from "../engine/recording";
import type { Pair } from "./catalog";
import { bookmark, restore, unavailableReplay } from "./replayBookmark";

const replayRestoreError =
  "Couldn’t restore the replay. Choose two runs to start again.";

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
