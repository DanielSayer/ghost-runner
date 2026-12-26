import { test } from "node:test";
import assert from "node:assert/strict";
import { achievements } from "../src/achievements/achievements";
import type { Run } from "../src/engine/recording";

function run(
  day: number,
  distance = 5000,
  duration = 1500,
  month = 11,
  year = 2025,
): Run {
  const count = Math.ceil(distance / 10);
  return {
    name: "Synthetic",
    distance,
    duration,
    start: new Date(year, month, day, 8).getTime() / 1000,
    points: Array.from({ length: count + 1 }, (_, i) => ({
      lat: 0,
      lon: ((i / count) * distance) / 111195,
      t: (i / count) * duration,
      d: (i / count) * distance,
    })),
  };
}
function collect(runs: Run[], birthday?: string) {
  const work = achievements([{ id: "test", runs }], birthday);
  let next = work.next();
  while (!next.done) next = work.next();
  const { medals, earned } = next.value;
  assert.equal(new Set(medals.map((m) => m.title)).size, medals.length);
  assert.equal(earned, medals.filter((m) => m.run).length);
  return (title: string) => medals.find((m) => m.title === title)!;
}
test("empty catalogue and chronological backfill with independent tiers", () => {
  assert.equal(collect([])("It Begins").run, undefined);
  const a = run(25),
    b = run(26),
    get = collect([b, a], "12-26");
  assert.equal(get("It Begins").run, a);
  assert.equal(get("Sleigh Bells").run, a);
  assert.equal(get("Happy Birthday to Me").run, b);
  assert.equal(get("Finding Your Feet").run, b);
  assert.equal(get("The Centurion").progress, 10);
  assert.equal(get("Breaking Thirty").run, a);
  assert.equal(get("The Twenty-Five Club").run, undefined);
  assert.equal(get("Human Stopwatch").run, a);
  assert.equal(get("A Glitch in the Matrix").run, b);
});
test("weekdays need no streak, repeat holidays count years only", () => {
  const runs = Array.from({ length: 7 }, (_, i) => run(1 + i * 8));
  const get = collect(runs);
  assert.ok(get("Seven Days").run);
  assert.equal(get("A Hat-Trick").progress, 1);
  const holidays = collect([
    run(25),
    run(25, 4000),
    run(25, 5000, 1500, 11, 2024),
  ]);
  assert.equal(holidays("Christmas Spirit").progress, 2);
  assert.equal(holidays("Sleigh Bells").editions.length, 2);
});
test("secret kilometres use displayed precision and ghosts use previous attempt", () => {
  const a = run(1, 4044),
    b = run(2, 4044, 1499.5),
    c = run(3, 4044, 1501);
  const get = collect([b, c, a]);
  assert.equal(get("Not Found").run, a);
  assert.equal(get("Photofinish").ghost, a);
  assert.equal(get("Ghostbuster").run, b);
  assert.equal(get("Copy Paste").run, c);
  assert.equal(get("Ghost Hunter").progress, 1);
  assert.equal(collect([run(1, 4046)])("Not Found").run, undefined);
});
