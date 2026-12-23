import {
  bookmark as realBookmark,
  restore as realRestore,
  identity,
  Pair,
  courses,
} from "./catalog";
import { Run } from "../engine/race";
import { targetGhost, validRecipe } from "../target/plan";
import { theoreticalBest } from "./theoretical";

// Versioned recipe, never a saved synthetic activity. Exact timing signature
// invalidates stale progress even when an enriched recording keeps its identity.
const stamps = new WeakMap<Run, string>();
function stamp(run: Run) {
  let value = stamps.get(run);
  if (value) return value;
  let a = 2166136261,
    b = 5381;
  for (const p of run.points) {
    for (const c of `${p.t},${p.d};`) {
      a = Math.imul(a ^ c.charCodeAt(0), 16777619);
      b = Math.imul(b, 33) ^ c.charCodeAt(0);
    }
  }
  value = [identity(run), run.duration, run.distance, a, b].join(":");
  stamps.set(run, value);
  return value;
}
const signature = (runs: Run[]) => JSON.stringify(runs.map(stamp).sort());
export function bookmark(pair: Pair, time: number) {
  if (pair[1].target)
    return {
      you: identity(pair[0]),
      ghost: "target-v1",
      recipe: pair[1].target,
      time,
    };
  const composite = pair[1].composite;
  return composite
    ? {
        you: identity(pair[0]),
        ghost: "theoretical-v2",
        time,
        recipe: signature(composite.sources),
      }
    : realBookmark(pair, time);
}
export function restore(
  runs: Run[],
  value: unknown,
): { pair: Pair; time: number } | undefined {
  if (
    !value ||
    typeof value !== "object" ||
    !("ghost" in value) ||
    (value.ghost !== "theoretical-v2" && value.ghost !== "target-v1")
  )
    return realRestore(runs, value);
  if (
    !("you" in value) ||
    !("time" in value) ||
    typeof value.time !== "number" ||
    !Number.isFinite(value.time) ||
    !("recipe" in value)
  )
    return;
  const matches = runs.filter((r) => identity(r) === value.you);
  if (matches.length !== 1) return;
  if (value.ghost === "target-v1") {
    const run = matches[0];
    if (
      !validRecipe(value.recipe) ||
      Math.abs(value.recipe.distance / run.distance - 1) > 0.2
    )
      return;
    const ghost = targetGhost(run, value.recipe);
    return {
      pair: [run, ghost],
      time: Math.max(
        0,
        Math.min(value.time, Math.max(run.duration, ghost.duration)),
      ),
    };
  }
  const group = courses(runs).find((g) => g.runs.includes(matches[0]));
  if (!group || signature(group.runs) !== value.recipe) return;
  const ghost = theoreticalBest(group.runs).ghost;
  if (!ghost) return;
  return {
    pair: [matches[0], ghost],
    time: Math.max(
      0,
      Math.min(value.time, Math.max(matches[0].duration, ghost.duration)),
    ),
  };
}
