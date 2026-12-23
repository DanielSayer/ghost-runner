import type { Run } from "../engine/race";

// One column per logical pixel, retaining peaks and breaks in the sensor feed.
export function heartTrace(run: Run) {
  const columns: { x: number; min: number; max: number; gap: boolean }[] = [];
  let previous: number | undefined;
  let low = Infinity,
    high = -Infinity;
  for (const { hr, t } of run.points) {
    if (hr == null) {
      previous = undefined;
      continue;
    }
    const x = Math.round((320 * t) / run.duration);
    const gap = previous == null || t - previous > 10;
    previous = t;
    const last = columns.at(-1);
    if (last?.x === x && !gap) {
      last.min = Math.min(last.min, hr);
      last.max = Math.max(last.max, hr);
    } else columns.push({ x, min: hr, max: hr, gap });
    low = Math.min(low, hr);
    high = Math.max(high, hr);
  }
  if (columns.length < 2) return;
  low = Math.floor((low - 4) / 5) * 5;
  const step = Math.ceil((high + 4 - low) / 20) * 5;
  high = low + 4 * step;
  const ticks = Array.from({ length: 5 }, (_, i) => high - i * step);
  const y = (hr: number) => Math.round((120 * (high - hr)) / (high - low));
  const path = columns
    .map(
      ({ x, min, max, gap }) =>
        (gap ? "M" : "L") +
        x +
        " " +
        y(min) +
        (max > min ? "V" + y(max) : gap ? "h0.1" : ""),
    )
    .join(" ");
  return { low, high, path, ticks };
}
