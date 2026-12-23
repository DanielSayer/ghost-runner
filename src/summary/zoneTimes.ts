import { validBoundaries, type Run } from "../engine/race";

export function zoneLimits(text: string) {
  const starts = text
    .trim()
    .split(/[,\s]+/)
    .map(Number);
  const limits = starts.map((n) => n - 1);
  return starts.length >= 2 &&
    starts.length <= 10 &&
    starts[0] >= 20 &&
    starts.at(-1)! <= 250 &&
    validBoundaries(limits, starts.length + 1)
    ? limits
    : undefined;
}

// Use the last measured bpm for each short interval. Never fill sensor gaps.
export function zoneTimes(run: Run, boundaries: number[]) {
  const seconds = Array<number>(boundaries.length + 1).fill(0);
  for (let i = 1; i < run.points.length; i++) {
    const a = run.points[i - 1],
      b = run.points[i];
    const dt = b.t - a.t;
    if (a.hr == null || b.hr == null || dt > 10 || dt <= 0) continue;
    const index = boundaries.findIndex((limit) => a.hr! <= limit);
    seconds[index < 0 ? boundaries.length : index] += dt;
  }
  return { boundaries, seconds };
}
