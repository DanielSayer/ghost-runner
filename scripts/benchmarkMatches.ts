import { syntheticLoops } from "./syntheticLoops";
import { reconcile } from "../src/library/history";
import { prepareMatches } from "../src/library/matches";

async function benchmark(count: number, kind: "clean" | "street") {
  let raw: string | null = null;
  const storage = {
    async getItem() {
      return raw;
    },
    async setItem(_key: string, value: string) {
      raw = value;
    },
  };
  for (const stage of ["first", "remembered", "one more"]) {
    const runs = syntheticLoops(count + Number(stage === "one more"), kind);
    const start = performance.now();
    const matches = await prepareMatches(runs, storage);
    const { groups } = reconcile(runs, []);
    await matches.persist();
    const ms = Math.round(performance.now() - start);
    console.log(
      kind,
      count,
      stage,
      ms,
      "ms,",
      matches.computed,
      "comparisons,",
      groups.length,
      "groups",
    );
  }
}

async function main() {
  for (const kind of ["clean", "street"] as const)
    for (const count of [21, 40, 135]) await benchmark(count, kind);
}
void main();
