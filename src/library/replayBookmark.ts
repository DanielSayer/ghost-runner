import { hasRoute, identity, pointHash } from "../engine/recording";
import { Pair, courses, mismatch } from "./catalog";
import type { Run } from "../engine/recording";
import { compare } from "../engine/alignment";
import { clipEffort, validCrossing } from "../engine/effort";
import { targetGhost, validRecipe } from "../target/plan";
import { theoreticalBest } from "./theoretical";

// Timing can change on refresh even when the recording keeps its identity.
const stamps = new WeakMap<Run, string>();
function stamp(run: Run) {
  let value = stamps.get(run);
  if (value) return value;
  const [a, b] = pointHash(run.points, (p) => p.t + "," + p.d + ";");
  value = [identity(run), run.duration, run.distance, a, b].join(":");
  stamps.set(run, value);
  return value;
}
const signature = (runs: Run[]) => JSON.stringify(runs.map(stamp).sort());
export function bookmark(pair: Pair, time: number) {
  if (pair[0].effort && pair[1].effort)
    return {
      ghost: "segment" as const,
      time,
      recipe: pair.map((run) => {
        const { source, ...bounds } = run.effort!;
        return {
          ...bounds,
          id: identity(source),
          signature: stamp(source),
          name: run.name,
        };
      }),
    };
  if (pair[1].target)
    return {
      you: identity(pair[0]),
      ghost: "target" as const,
      recipe: pair[1].target,
      time,
    };
  const composite = pair[1].composite;
  return composite
    ? {
        you: identity(pair[0]),
        ghost: "theoretical" as const,
        time,
        recipe: signature(composite.sources),
      }
    : {
        you: identity(pair[0]),
        ghost: "recorded" as const,
        recipe: identity(pair[1]),
        time,
      };
}
type Bookmark = ReturnType<typeof bookmark>;

function unique(runs: Run[], id: string) {
  const matches = runs.filter((r) => hasRoute(r) && identity(r) === id);
  return matches.length === 1 ? matches[0] : undefined;
}

function resolvePair(runs: Run[], value: Bookmark): Pair | undefined {
  if (value.ghost === "segment") {
    const [a, b] = value.recipe.map(({ id, signature, name, ...bounds }) => {
      const source = unique(runs, id);
      if (!source || stamp(source) !== signature) return;
      const crossing = { ...bounds, source };
      if (validCrossing(crossing)) return clipEffort(crossing, name);
    });
    if (
      !a ||
      !b ||
      (a.effort?.source === b.effort?.source && a.start === b.start) ||
      !compare(a, b).matches
    )
      return;
    return [a, b];
  }
  const run = unique(runs, value.you);
  if (!run) return;
  if (value.ghost === "recorded") {
    const ghost = unique(runs, value.recipe);
    if (ghost && ghost !== run && !mismatch(run, ghost)) return [run, ghost];
    return;
  }
  if (value.ghost === "target") {
    if (
      validRecipe(value.recipe) &&
      Math.abs(value.recipe.distance / run.distance - 1) <= 0.2
    )
      return [run, targetGhost(run, value.recipe)];
    return;
  }
  const group = courses(runs).find((g) => g.runs.includes(run));
  if (!group || signature(group.runs) !== value.recipe) return;
  const ghost = theoreticalBest(group.runs).ghost;
  if (ghost) return [run, ghost];
}

export function restore(runs: Run[], value: Bookmark) {
  if (!Number.isFinite(value.time)) return;
  const pair = resolvePair(runs, value);
  if (pair)
    return {
      pair,
      time: Math.min(
        Math.max(0, value.time),
        Math.max(pair[0].duration, pair[1].duration),
      ),
    };
}
export function unavailableReplay(value: Bookmark) {
  switch (value.ghost) {
    case "segment":
      return "A recording changed. Choose two segment efforts again.";
    case "target":
      return "Target replay unavailable. Choose another saved attempt.";
    case "theoretical":
      return "Saved runs changed. Choose a theoretical best replay again.";
    default:
      return "";
  }
}
