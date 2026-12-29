import type { Run } from "../engine/recording";
import type { Goal } from "./catalogue";
import type { Score } from "./ledger";

const events: Partial<Record<string, Goal>> = {
  "1-1": "New Year, New Me",
  "2-14": "Running on Love",
  "2-29": "Leap of Faith",
  "4-1": "No Joke",
  "5-4": "May the Fourth",
  "10-31": "Spooky Season",
  "12-24": "The Nightmare Before Christmas",
  "12-25": "Sleigh Bells",
  "12-26": "Unboxing",
  "12-31": "One Last Run",
};
export function streak() {
  let last = -Infinity,
    n = 0;
  return (day: number) => {
    if (last !== day) n = day === last + 1 ? n + 1 : 1;
    last = day;
    return n;
  };
}
// Use the local calendar date, so even a 23 or 25 hour day advances by one.
function localDay(date: Date) {
  return (
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
  );
}
function mondayWeek(day: number) {
  return Math.floor((day + 3) / 7);
}

export function weeklyStreak(runs: readonly Pick<Run, "start">[], now: Date) {
  const thisWeek = mondayWeek(localDay(now));
  const weeks = new Set<number>();
  for (const run of runs) {
    const week = mondayWeek(localDay(new Date(run.start * 1000)));
    if (week <= thisWeek) weeks.add(week);
  }
  const count = streak();
  let current = 0,
    longest = 0;
  for (const week of [...weeks].sort((a, b) => a - b)) {
    const length = count(week);
    longest = Math.max(longest, length);
    if (week >= thisWeek - 1) current = length;
  }
  return { current, longest, covered: weeks.has(thisWeek) };
}

export function calendar(birthday?: string) {
  const days = streak(),
    weeks = streak(),
    months = streak(),
    saturdays = streak(),
    weekends = streak();
  const sets = new Map<string, Set<number | string>>();
  function collect(key: string, value: number | string) {
    if (!sets.has(key)) sets.set(key, new Set());
    return sets.get(key)!.add(value).size;
  }
  let previous: Date | undefined,
    first: Date | undefined,
    morning = -1,
    night = 0;
  const counts = new Map<string, number>();
  function count(k: string) {
    const n = (counts.get(k) ?? 0) + 1;
    counts.set(k, n);
    return n;
  }
  return (run: Run, score: Score) => {
    const date = new Date(run.start * 1000),
      end = new Date((run.start + run.duration) * 1000);
    const y = date.getFullYear(),
      m = date.getMonth() + 1,
      d = date.getDate(),
      weekday = date.getDay(),
      h = date.getHours(),
      min = date.getMinutes();
    const day = localDay(date),
      week = mondayWeek(day),
      month = y * 12 + m,
      key = m + "-" + d;
    first ??= date;
    const event = events[key];
    if (event) score(event);
    if (key === birthday) score("Happy Birthday to Me");
    if (d === 13 && weekday === 5) score("Unlucky for Some");
    if (key === "12-25") score("Christmas Spirit", collect("xmas", y));
    if (m === 12 && d >= 25) score("Festive Season", count("dec" + y));
    if (m === 1) score("New Year’s Resolution", count("jan" + y));
    score("Seven Days", collect("weekday", weekday));
    score("The Full Calendar", collect("month", m));
    score("Four Seasons", collect("season", Math.floor((m % 12) / 3)));
    score("Date Collector", collect("date", d));
    score("Completionist", collect("all", key));
    if (key !== "2-29") score("A Year in the Making", collect("regular", key));
    score("A Hat-Trick", days(day));
    score("weeks", weeks(week));
    score("Monthly Subscription", months(month));
    if (weekday === 6) score("Saturday Ritual", saturdays(week));
    if (!weekday || weekday === 6) score("Weekend Warrior", weekends(week));
    score("Full House", collect("week" + week, day));
    score("Business as Usual", count("day" + weekday));
    if (weekday === 0 || weekday >= 5)
      score("The Long Weekend", collect("fri" + week, day) === 3);
    const last = d === new Date(y, m, 0).getDate();
    if (d === 1 || last) score("Bookends", collect("ends" + month, d) === 2);
    if (d === 1) score("First of Many");
    if (last) score("Leaving It Late");
    if (h < 6) score("Early Bird");
    if (h < 5) score("Rise and Grind");
    if (h === 12) score("Lunch Break");
    if (h >= 20) score("After Hours");
    if (h >= 22) score("Night Owl");
    if (h === 0) score("The Witching Hour");
    if (end.toDateString() !== date.toDateString()) score("Cinderella");
    score("Around the Clock", collect("hour", h));
    score("Clockwork", collect("slot" + (h * 12 + Math.floor(min / 5)), day));
    if (h < 12) morning = day;
    if (h >= 18 && morning === day) score("The Double Shift");
    for (let i = 0; i <= Math.ceil(run.duration / 86400); i++) {
      const midnight = new Date(y, m - 1, d + i).getTime(),
        six = new Date(y, m - 1, d + i, 6).getTime();
      if (midnight >= end.getTime()) break;
      night +=
        Math.max(
          0,
          Math.min(end.getTime(), six) - Math.max(date.getTime(), midnight),
        ) / 3600000;
    }
    score("While You Were Sleeping", night);
    if (h === 11 && min === 11) score("Make a Wish");
    if (min >= 55) score("Fashionably Late");
    if (!min) score("On the Dot");
    if (end.getHours() < 6) score("Early Retirement");
    if (previous?.toDateString() === date.toDateString()) score("The Encore");
    if (previous && date.getTime() - previous.getTime() >= 30 * 86400000)
      score("The Comeback");
    if (
      date >=
      new Date(first.getFullYear() + 5, first.getMonth(), first.getDate())
    )
      score("Still Going");
    previous = date;
    return week;
  };
}
