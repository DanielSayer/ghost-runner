import type { Run } from "../engine/recording";

// Calendar arithmetic uses civil days, independent of daylight saving changes.
const ms = 86400000;
export const day = (y: number, m = 0, d = 1) => Date.UTC(y, m, d) / ms;
export function local(date: Date) {
  return day(date.getFullYear(), date.getMonth(), date.getDate());
}
export const dateOf = (d: number) => new Date(d * ms);
export const monday = (d: number) => d - ((dateOf(d).getUTCDay() + 6) % 7);
export const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(
  " ",
);
export function label(d: number) {
  const v = dateOf(d);
  return v.getUTCDate() + " " + months[v.getUTCMonth()];
}
export function history(runs: Run[]) {
  return runs
    .filter((r) => !r.target && !r.composite && !r.effort)
    .map((run) => ({ run, d: local(new Date(run.start * 1000)) }))
    .sort((a, b) => a.d - b.d);
}
export type History = ReturnType<typeof history>;
export function total(rows: History) {
  let distance = 0,
    time = 0,
    gain = 0,
    coverage = 0;
  const days = new Set<number>();
  for (const { run, d } of rows) {
    distance += run.distance;
    time += run.duration;
    days.add(d);
    if (run.session?.ascent != null) {
      gain += run.session.ascent;
      coverage++;
    }
  }
  return { distance, time, gain, coverage, runs: rows.length, days: days.size };
}
export function annual(rows: History, year: number, today: number) {
  const start = day(year),
    end = Math.min(today, day(year + 1) - 1),
    until = dateOf(end);
  const lastEnd = Math.min(
    day(year - 1, until.getUTCMonth(), until.getUTCDate()),
    day(year - 1, until.getUTCMonth() + 1) - 1,
  );
  const range = (a: number, b: number) =>
    rows.filter((r) => r.d >= a && r.d <= b);
  const current = range(start, end),
    previous = range(day(year - 1), lastEnd);
  const monthly = Array.from({ length: until.getUTCMonth() + 1 }, (_, i) =>
    total(current.filter((r) => dateOf(r.d).getUTCMonth() === i)),
  );
  const weekly = Array.from({ length: 15 }, (_, i) => {
    const from = monday(end) + (i - 14) * 7;
    return { from, ...total(range(from, Math.min(from + 6, end))) };
  });
  const days = new Map<number, number>();
  for (const { d, run } of rows) days.set(d, (days.get(d) ?? 0) + run.distance);
  // Align by month and day, carrying leap day into the next March.
  let a = 0,
    b = 0,
    cursor = day(year - 1);
  const cumulative = Array.from({ length: end - start + 1 }, (_, i) => {
    const d = start + i,
      v = dateOf(d),
      limit = Math.min(
        day(year - 1, v.getUTCMonth(), v.getUTCDate()),
        day(year - 1, v.getUTCMonth() + 1) - 1,
      );
    a += days.get(d) ?? 0;
    while (cursor <= limit) b += days.get(cursor++) ?? 0;
    return { a, b };
  });
  return {
    allTime: false,
    yearly: [] as (ReturnType<typeof total> & { year: number })[],
    monthLabels: months.slice(0, monthly.length),
    start,
    end,
    current,
    summary: total(current),
    prior: total(previous),
    monthly,
    weekly,
    days,
    cumulative,
  };
}
export type Annual = ReturnType<typeof annual>;
export function monthNumber(d: number) {
  const date = dateOf(d);
  return date.getUTCFullYear() * 12 + date.getUTCMonth();
}

// Aggregate once per calendar bucket, including empty years between imports.
export function lifetime(rows: History, today: number): Annual {
  const current = rows.filter((r) => r.d <= today);
  const start = current[0]?.d ?? today,
    end = current.at(-1)?.d ?? today;
  const first = monthNumber(start),
    last = monthNumber(end);
  const byMonth = Array.from({ length: last - first + 1 }, () => [] as History);
  for (const row of current) byMonth[monthNumber(row.d) - first].push(row);
  const monthly = byMonth.map(total);
  const monthLabels = monthly.map(
    (_, i) => months[(first + i) % 12] + " " + Math.floor((first + i) / 12),
  );
  const firstYear = Math.floor(first / 12);
  const yearly = Array.from(
    { length: Math.floor(last / 12) - firstYear + 1 },
    (_, i) => {
      const year = firstYear + i;
      return {
        year,
        ...total(
          byMonth
            .slice(Math.max(0, year * 12 - first), (year + 1) * 12 - first)
            .flat(),
        ),
      };
    },
  );
  let sum = 0;
  const cumulative = monthly.map((t) => ({ a: (sum += t.distance), b: 0 }));
  return {
    allTime: true,
    start,
    end,
    current,
    summary: total(current),
    prior: total([]),
    monthly,
    monthLabels,
    yearly,
    weekly: [],
    days: new Map<number, number>(),
    cumulative,
  };
}

export function records(rows: History) {
  return [7, 30, 90, 365].map((span) => {
    let left = 0,
      sum = 0,
      best = 0,
      end = 0;
    for (const { run, d } of rows) {
      sum += run.distance;
      while (rows[left].d <= d - span) sum -= rows[left++].run.distance;
      if (sum > best) {
        best = sum;
        end = d;
      }
    }
    return { span, best, end };
  });
}

// Keep zero-run periods in the mean once there is enough recorded history.
export function averages(
  periods: ReturnType<typeof total>[],
  values: (number | undefined)[],
) {
  let active = 0;
  return values.map((_, i) => {
    if (periods[i].runs) active++;
    if (active < 4) return undefined;
    const window = values.slice(i - 3, i + 1);
    if (window.includes(undefined)) return undefined;
    return window.reduce<number>((sum, v) => sum + (v ?? 0), 0) / 4;
  });
}
export function weekRange(from: number, end: number) {
  const until = Math.min(from + 6, end);
  if (from === until) return label(from);
  const same = dateOf(from).getUTCMonth() === dateOf(until).getUTCMonth();
  return (same ? dateOf(from).getUTCDate() : label(from)) + "–" + label(until);
}
