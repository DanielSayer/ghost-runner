import { track } from "../src/engine/race";

// Same five-kilometre straight, different pacing.
export function synthetic(gap: (fraction: number) => number) {
  return track(
    "Private place",
    Array.from({ length: 501 }, (_, i) => ({
      lat: (i * 10) / 111195,
      lon: 0,
      t: 1700000000 + i * 2.7 + gap(i / 500),
      hr: 155,
    })),
  );
}
export const example = [
  synthetic(() => 0),
  synthetic((f) => -36 * Math.sin(Math.PI * f) + 18 * f),
] as const;
