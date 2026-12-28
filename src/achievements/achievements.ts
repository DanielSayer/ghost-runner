import { chronological, withCourses } from "../library/history";
import { hasRoute, type Point, type Run } from "../engine/recording";
import { haversine, metres } from "../engine/geometry";
import { segmentHistory } from "./segments";
import type { Result } from "../segments/model";
import { ledger } from "./ledger";
import { calendar } from "./calendar";
import { courseHistory, race } from "./courses";
import { pacing } from "./pacing";
import type { Goal } from "./catalogue";

// Course geometry uses a local projection. Travel can cross the date line.
function distanceKm(home: Point, start: Point) {
  const a = haversine(home, start);
  return 12742 * Math.asin(Math.min(1, Math.sqrt(a)));
}

const numbers: Partial<Record<number, Goal>> = {
  690: "Nice.",
  404: "Not Found",
  420: "The Meaning of Life",
  777: "Lucky Sevens",
  314: "Easy as Pi",
  666: "The Number of the Beast",
  505: "Double Take",
};
export type Group = { id: string; runs: Run[] };
export function* achievements(
  groups: Group[],
  birthday?: string,
  plans: Record<string, { goal: number }> = {},
  results: Result[] = [],
  runs: Run[] = groups.flatMap((g) => g.runs),
) {
  const book = ledger(),
    dates = calendar(birthday),
    courses = courseHistory(groups),
    pace = pacing();
  const segments = yield* segmentHistory(results);
  const entries = withCourses(groups, runs).sort((a, b) =>
    chronological(a.run, b.run),
  );
  let km = 0,
    hours = 0,
    ascent = 0,
    longest = 0,
    wins = 0,
    round = 0,
    sevens = 0,
    repeat = 0,
    previous = 0,
    north = false,
    south = false;
  let home: Point | undefined;
  for (const [i, { run, course }] of entries.entries()) {
    const score = book.forRun(run),
      before = book.earned;
    const week = dates(run, score),
      distance = run.distance / 1000,
      n = Math.round(run.distance / 10);
    if (i && distance >= longest + 1) score("Just One More");
    if (i && distance >= (2 * km) / i) score("The Scenic Route");
    if (i) {
      const last = entries[i - 1].run,
        rest = run.start - last.start - last.duration;
      if (rest >= 0 && rest < 600) score("One More");
    }
    longest = Math.max(longest, distance);
    km += distance;
    hours += run.duration / 3600;
    const gain = Math.max(0, run.session?.ascent ?? 0);
    ascent += gain;
    score("km", km);
    score("runs", i + 1);
    score("long", distance);
    score("hours", hours);
    score("duration", run.duration / 3600);
    score("hill", gain);
    score("climb", ascent);
    const goal = numbers[n];
    if (goal) score(goal);
    if (n >= 495 && n <= 499) score("So Close");
    if (n >= 501 && n <= 505) score("A Little Extra");
    if (n >= 100 && n <= 105) score("The Bare Minimum");
    if (i === 41) score("The Answer Was Always There");
    repeat = n === previous ? repeat + 1 : 1;
    previous = n;
    if (repeat >= 3) score("Copy Paste");
    if (n % 100 === 0 && ++round >= 10) score("Round Number Enthusiast");
    if (n >= 100 && String(n) === String(n).split("").reverse().join(""))
      score("Palindrome");
    if (distance >= 7 && ++sevens >= 7) score("Lucky Number Seven");
    if (course && hasRoute(run)) {
      const id = course.id;
      const start = run.points[0];
      north ||= start.lat > 0;
      south ||= start.lat < 0;
      if (north && south) score("Two Hemispheres");
      if (distance >= 5 && metres(start, run.points.at(-1)!) <= 20)
        score("Full Circle");
      home ??= start;
      const away = distanceKm(home, start);
      if (away >= 100) score("Far From Home");
      if (away >= 5000) score("Frequent Flyer");
      if (plans[id]) {
        const delta = Math.abs(Math.round(run.duration) - plans[id].goal);
        score("Right on the Money", delta <= 5);
        score("Nailed It", delta === 0);
      }
      segments(run, score);
      yield* pace(run, week, score);
      yield;
      const ghost = courses(id, run, week, score);
      if (ghost) {
        yield;
        race(run, ghost, score);
        if (ghost.duration > run.duration) score("wins", ++wins, ghost);
      }
    }
    const count = book.earned - before;
    if (count >= 3) score("Collector’s Item");
    if (count >= 5) score("How Did We Get Here?");
    yield;
  }
  return {
    medals: book.medals,
    earned: book.earned,
    km,
    runs: entries.length,
  };
}
export type Collection =
  ReturnType<typeof achievements> extends Generator<void, infer T> ? T : never;
