import { identity } from "../engine/recording";
import { Pair, courses, mismatch } from "./catalog";
import type { Run } from "../engine/recording";
import { compare } from "../engine/alignment";
import { clipEffort, validCrossing } from "../engine/effort";
import { targetGhost, validRecipe } from "../target/plan";
import { theoreticalBest } from "./theoretical";

function realBookmark([you, ghost]: Pair, time: number) {
  return { you: identity(you), ghost: identity(ghost), time };
}
function realRestore(
  runs: Run[],
  value: unknown,
): { pair: Pair; time: number } | undefined {
  if (
    !value ||
    typeof value !== "object" ||
    !("time" in value) ||
    typeof value.time !== "number" ||
    !Number.isFinite(value.time) ||
    !("you" in value) ||
    !("ghost" in value) ||
    value.you === value.ghost
  )
    return;
  const you = runs.filter((r) => identity(r) === value.you),
    ghost = runs.filter((r) => identity(r) === value.ghost);
  if (you.length !== 1 || ghost.length !== 1 || mismatch(you[0], ghost[0]))
    return;
  return {
    pair: [you[0], ghost[0]],
    time: Math.min(
      Math.max(0, value.time),
      Math.max(you[0].duration, ghost[0].duration),
    ),
  };
}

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
  if (pair[0].effort && pair[1].effort)
    return {
      ghost: "segment-v1",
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
    value &&
    typeof value === "object" &&
    "ghost" in value &&
    value.ghost === "segment-v1"
  ) {
    if (
      !("recipe" in value) ||
      !Array.isArray(value.recipe) ||
      value.recipe.length !== 2 ||
      !("time" in value) ||
      typeof value.time !== "number" ||
      !Number.isFinite(value.time)
    )
      return;
    const [a, b] = value.recipe.map((item) => {
      if (!item || typeof item.name !== "string") return;
      const matches = runs.filter((r) => identity(r) === item.id);
      if (matches.length !== 1 || stamp(matches[0]) !== item.signature) return;
      const { from, to, start, end, uncertain } = item;
      const title = typeof item.title === "string" ? item.title : undefined;
      const crossing = {
        source: matches[0],
        from,
        to,
        start,
        end,
        uncertain,
        title,
      };
      if (validCrossing(crossing)) return clipEffort(crossing, item.name);
    });
    if (
      !a ||
      !b ||
      (a.effort?.source === b.effort?.source && a.start === b.start) ||
      !compare(a, b).matches
    )
      return;
    return {
      pair: [a, b],
      time: Math.max(0, Math.min(value.time, Math.max(a.duration, b.duration))),
    };
  }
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

export function unavailableReplay(value: unknown, changed = false) {
  if (!value || typeof value !== "object" || !("ghost" in value)) return "";
  switch (value.ghost) {
    case "segment-v1":
      return changed
        ? "A recording changed. Choose two segment efforts again."
        : "Segment replay unavailable. Choose two efforts again.";
    case "target-v1":
      return "Target replay unavailable. Choose another saved attempt.";
    case "theoretical-v2":
      return "Saved runs changed. Choose a theoretical best replay again.";
    default:
      return "";
  }
}
