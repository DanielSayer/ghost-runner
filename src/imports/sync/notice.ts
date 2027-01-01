import { identity, indoorLabel, type Run } from "../../engine/recording";
import { clock } from "../../engine/clock";
import { units, type Preferences } from "../../settings/preferences";

// Lock screens can show this, so leave out names, routes and places.
export function importNotice(runs: Run[], preferences: Preferences) {
  if (runs.length > 1)
    return { title: runs.length + " runs imported", body: "Tap to see them." };
  const [run] = runs;
  const u = units(preferences);
  return {
    title: (indoorLabel(run) ?? "Run") + " imported",
    body: `${u.distance(run.distance)} in ${clock(run.duration)} · ${u.paceClock(run)} ${u.per}`,
    id: identity(run),
  };
}
