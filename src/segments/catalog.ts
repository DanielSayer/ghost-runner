import { identity } from "../engine/recording";
import type { Run } from "../engine/recording";
import { duplicate } from "./discover";
import { discoveredName, segmentKey, type Result, type Segment } from "./model";

export type MatchCache = ReadonlyMap<string, Result | null>;

export function unmatched(saved: Segment[], runs: Run[], cache?: MatchCache) {
  return saved.filter(
    (s) =>
      !cache?.has(segmentKey(s)) &&
      runs.some((r) => identity(r) === s.sourceId && s.to <= r.distance + 1e-6),
  );
}

export function recordMatches(
  cache: MatchCache | undefined,
  attempted: Segment[],
  results: Result[],
) {
  const rows = new Map(cache);
  for (const s of attempted) rows.set(segmentKey(s), null);
  for (const result of results) rows.set(segmentKey(result.route), result);
  return rows;
}

export function mergeResults(
  saved: Segment[],
  cache: MatchCache | undefined,
  discovered: Result[],
  unit: string,
  scale: number,
) {
  const mine = saved.flatMap((s) => {
    const row = cache?.get(segmentKey(s));
    if (!row) return [];
    const { source } = row.route;
    return [{ route: { ...s, source }, efforts: row.efforts }];
  });
  return [
    ...mine,
    ...discovered
      .filter(({ route }) => !duplicate(route, mine))
      .map((item) => {
        const { route } = item;
        if (!route.kind || unit === "km") return item;
        return {
          ...item,
          route: {
            ...route,
            name: discoveredName(
              route.kind,
              route.to - route.from,
              unit,
              scale,
            ),
          },
        };
      }),
  ];
}

export function editSaved(saved: Segment[], segment: Segment, remove: boolean) {
  const { sourceId, from, to, name } = segment;
  if (!name.trim()) return;
  const id = segmentKey(segment);
  const next = saved.filter((item) => segmentKey(item) !== id);
  if (!remove) next.unshift({ sourceId, from, to, name: name.trim() });
  return next;
}

export function seedMatch(
  cache: MatchCache | undefined,
  segment: Segment,
  discovered?: Result[],
) {
  const id = segmentKey(segment);
  if (cache?.has(id)) return cache;
  const found = discovered?.find(({ route }) => segmentKey(route) === id);
  return found ? new Map(cache).set(id, found) : cache;
}
