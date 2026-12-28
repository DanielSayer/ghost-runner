import { type Run, type sensorKeys } from "../engine/recording";

// One column per logical pixel, retaining peaks and breaks in the sensor feed.
export type Sensor = (typeof sensorKeys)[number];
export function sensorTrace(run: Run, sensor: Sensor) {
  const columns: { x: number; min: number; max: number; gap: boolean }[] = [];
  let previous: number | undefined;
  let low = Infinity,
    high = -Infinity;
  for (const { [sensor]: value, t } of run.indoor?.samples ?? run.points) {
    if (value == null) {
      previous = undefined;
      continue;
    }
    const x = Math.round((320 * t) / run.duration);
    const gap = previous == null || t - previous > 10;
    previous = t;
    const last = columns.at(-1);
    if (last?.x === x && !gap) {
      last.min = Math.min(last.min, value);
      last.max = Math.max(last.max, value);
    } else columns.push({ x, min: value, max: value, gap });
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  if (columns.length < 2) return;
  const unit = sensor === "altitude" && high - low < 20 ? 1 : 5;
  const pad = unit === 1 ? 1 : 4;
  low = Math.floor((low - pad) / unit) * unit;
  if (sensor !== "altitude") low = Math.max(0, low);
  const step = Math.ceil((high + pad - low) / (4 * unit)) * unit;
  high = low + 4 * step;
  const ticks = Array.from({ length: 5 }, (_, i) => high - i * step);
  const y = (value: number) =>
    Math.round((120 * (high - value)) / (high - low));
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
