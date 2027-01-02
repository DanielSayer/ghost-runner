import { indoorLabel, type Run } from "../../engine/recording";
import { clock } from "../../engine/clock";
import { units, type Preferences } from "../../settings/preferences";
import { resultsId } from "../results";

// Lock screens can show this, so leave out names, routes and places.
export function importNotice(runs: Run[], preferences: Preferences) {
  const id = resultsId(runs);
  if (runs.length > 1)
    return {
      title: runs.length + " runs imported",
      body: "Tap to see them.",
      id,
    };
  const [run] = runs;
  const u = units(preferences);
  return {
    title: (indoorLabel(run) ?? "Run") + " imported",
    body: `${u.distance(run.distance)} in ${clock(run.duration)} · ${u.paceClock(run)} ${u.per}`,
    id,
  };
}
