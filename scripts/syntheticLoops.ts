import { metres } from "../src/engine/geometry";
import type { Run } from "../src/engine/recording";

export function syntheticLoops(count: number): Run[] {
  let seed = 42;
  const noise = () =>
    ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32 - 0.5) /
    100000;
  return Array.from({ length: count }, (_, i) => {
    let distance = 0;
    const points: Run["points"] = [];
    for (let t = 0; t < 1440; t++) {
      const angle = (2 * Math.PI * t) / 1439;
      const fix = {
        lat: 0.007 * Math.sin(angle) + noise(),
        lon: 0.007 * Math.cos(angle) + noise(),
      };
      if (t) distance += metres(points[t - 1], fix);
      points.push({
        ...fix,
        t,
        d: distance,
        hr: 155,
        spm: 180,
        power: 230,
        altitude: 12,
      });
    }
    return {
      name: "Loop " + i,
      start: 1700000000 + 86400 * i,
      distance,
      duration: 1439,
      points,
    };
  });
}
