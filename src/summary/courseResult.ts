import { compatibleSport } from "../library/discovery";
import { analyse } from "../engine/analysis";
import { compare } from "../engine/alignment";
import { type Run } from "../engine/recording";
import { statistics } from "../library/history";

export function courseResult(run: Run, attempts: Run[]) {
  const stats = statistics(attempts);
  const prior = stats.chronological.filter(
    (r) => r.start < run.start && compatibleSport(r, run),
  );
  const previous = prior.at(-1);
  const seconds = (r: Run) => Math.round(r.duration);
  const pb = prior.reduce<Run | undefined>(
    (best, r) => (!best || seconds(r) <= seconds(best) ? r : best),
    undefined,
  );
  const delta = (other: Run) => seconds(run) - seconds(other);
  const rank = stats.rank(run);
  const tied = stats.tied(run);
  const comparisons: { baseline: "both" | "previous" | "pb"; ghost: Run }[] =
    previous && pb
      ? previous === pb
        ? [{ baseline: "both", ghost: previous }]
        : [
            { baseline: "previous", ghost: previous },
            { baseline: "pb", ghost: pb },
          ]
      : [];
  return {
    rank,
    tied,
    comparisons: comparisons.map((c) => ({ ...c, difference: delta(c.ghost) })),
    badge: !pb
      ? "First recorded attempt"
      : delta(pb) < 0
        ? "New PB"
        : delta(pb) === 0
          ? "Matched PB"
          : "",
    insights: previous ? stretches(run, previous) : [],
  };
}

export function stretches(run: Run, previous: Run) {
  if (run.warning || previous.warning) return [];
  const race = compare(run, previous);
  if (!race.matches) return [];
  const { best, worst } = analyse(run, race.gap);
  return [best, worst].flatMap((split) => {
    if (
      !split ||
      Math.abs(split.gain) < 2 ||
      split.to - split.from < 100 ||
      split.ghost <= 0
    )
      return [];
    const { from, to, gain } = split;
    const where =
      to - from === 1000
        ? "km " + (split.index + 1)
        : "the final " + Math.round(to - from) + " m";
    return [{ where, gain: Math.round(gain) }];
  });
}
