import { weeklyStreak } from "../src/achievements/calendar";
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
function collect(
  runs: Run[],
  birthday?: string,
  plans?: Parameters<typeof achievements>[2],
  results?: Parameters<typeof achievements>[3],
) {
  const work = achievements([{ id: "test", runs }], birthday, plans, results);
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
test("weekly records and minute improvements use the best 1, 3 and 5 km within each run", () => {
  const runs = Array.from({ length: 5 }, (_, i) => {
    const time = 1550 - i * 60;
    const warmup = 400 + i * 90;
    const r = run(1 + 7 * i, 7000, warmup + time + 400);
    for (const p of r.points) {
      p.t =
        warmup * Math.min(1, p.d / 1000) +
        time * Math.max(0, Math.min(1, (p.d - 1000) / 5000)) +
        0.4 * Math.max(0, p.d - 6000);
    }
    return r;
  });
  const get = collect(runs);
  assert.equal(get("Record Breaker").run, runs[1]);
  assert.equal(get("A Minute Better").run, runs[1]);
  assert.equal(get("A Good Month").run, runs[4]);
  assert.equal(get("The Twenty-Five Club").run, runs[1]);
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

test("a win over the previous attempt can miss the PB", () => {
  const best = run(1),
    previous = run(2, 5000, 1520),
    latest = run(3, 5000, 1510);
  const get = collect([latest, previous, best]);
  assert.equal(get("Ghostbuster").run, latest);
  assert.equal(get("Ghostbuster").ghost, previous);
  assert.equal(get("Ghost Hunter").progress, 1);
});

test("course goals use current saved plans, ascent excludes missing data", () => {
  const a = run(1),
    b = run(2, 5000, 1495);
  a.session = { ascent: 330 };
  const get = collect([a, b], undefined, { test: { goal: 1495 } });
  assert.equal(get("Right on the Money").run, a);
  assert.equal(get("Nailed It").run, b);
  assert.equal(get("Eiffel Tower").run, a);
  assert.equal(get("Burj Khalifa").progress, 330);
  assert.equal(collect([b])("Nailed It").run, undefined);
});
test("saved segments count once, uncertain efforts cannot establish medals", () => {
  const runs = Array.from({ length: 6 }, (_, i) => run(i + 1, 1000, 300 - i));
  const source = runs[0];
  source.points[0].altitude = 1;
  source.points.at(-1)!.altitude = 21;
  const route = { name: "Hill", source, sourceId: "hill", from: 0, to: 1000 };
  const efforts = runs.map((r) => ({
    source: r,
    from: 0,
    to: 1000,
    start: 0,
    end: r.duration,
    uncertain: false,
  }));
  const get = collect(runs, undefined, {}, [{ route, efforts }]);
  assert.equal(get("Segment Hunter").progress, 1);
  assert.equal(get("King of the Hill").run, runs[5]);
  efforts[1].uncertain = true;
  assert.equal(
    collect(runs, undefined, {}, [{ route, efforts }])("King of the Hill")
      .progress,
    4,
  );
});
test("PB, comeback and theoretical best compare only to earlier efforts", () => {
  const a = run(1),
    b = run(2, 5000, 1510),
    c = run(3, 5000, 1499);
  const get = collect([c, b, a]);
  assert.equal(get("Unfinished Business").ghost, a);
  assert.equal(get("The Holy Grail").run, c);
  assert.equal(get("Every Second Counts").run, c);
  assert.equal(get("Third Time Lucky").run, c);
});
test("a PB slower than the sum of prior best splits misses the Holy Grail", () => {
  const a = run(1, 2000, 600),
    b = run(2, 2000, 600),
    pb = run(3, 2000, 590);
  // Complementary 280/320 and 320/280 splits give a 560-second best.
  for (const p of a.points) p.t -= Math.min(p.d, 2000 - p.d) * 0.02;
  for (const p of b.points) p.t += Math.min(p.d, 2000 - p.d) * 0.02;
  assert.equal(collect([a, b, pb])("The Holy Grail").run, undefined);
});
test("weeks cross New Year, calendar days and repeated local dates are distinct", () => {
  const fifth = run(2, 5000, 1500, 0, 2026);
  const get = collect([
    run(29),
    { ...run(29, 5000, 1520), start: run(29).start + 3600 },
    run(30),
    run(31),
    run(1, 5000, 1500, 0, 2026),
    fifth,
  ]);
  assert.equal(get("Full House").run, fifth);
  assert.equal(get("In the Groove").progress, 1);
  assert.equal(get("Seven Days").progress, 5);
  const leap = collect([run(29, 5000, 1500, 1, 2024)]);
  assert.ok(leap("Leap of Faith").run);
  assert.equal(leap("A Year in the Making").progress, 0);
});

test("adding a third attempt rebuilds historical bests without changing earlier wins", () => {
  const first = run(1),
    second = run(2, 5000, 1480),
    third = run(3, 5000, 1460);
  const before = collect([first, second]);
  assert.equal(before("Ghostbuster").run, second);
  assert.equal(before("The Holy Grail").run, undefined);
  const after = collect([first, second, third]);
  assert.equal(after("Ghostbuster").run, second);
  assert.equal(after("The Holy Grail").run, third);
  assert.equal(after("Untouchable").run, second);
});

test("Profile and weekly medals count the same weeks across New Year", () => {
  const runs = Array.from({ length: 52 }, (_, i) => run(1 + i * 7, 100));
  const medal = collect(runs);
  for (const title of [
    "In the Groove",
    "Creature of Habit",
    "Through Thick and Thin",
  ]) {
    const { run: unlock, target } = medal(title);
    assert.ok(unlock);
    assert.equal(unlock, runs[target - 1]);
    const saved = runs.slice(0, target).reverse();
    const now = new Date(unlock.start * 1000);
    assert.equal(weeklyStreak(saved, now).current, target);
  }
});
