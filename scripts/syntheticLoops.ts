import { metres } from "../src/engine/geometry";
import type { Run } from "../src/engine/recording";

// Clean loops overlap almost exactly, which flatters any shortcut. Street loops
// add what real watches record: GPS drift, a stop at the lights and a latitude
// where a degree of longitude is much shorter than one of latitude.
const kinds = {
  clean: { lat: 0, drift: 0, stop: 0 },
  street: { lat: 52, drift: 4, stop: 30 },
};

export function syntheticLoops(
  count: number,
  kind: keyof typeof kinds = "clean",
): Run[] {
  const { lat, drift, stop } = kinds[kind];
  const east = Math.cos((lat * Math.PI) / 180);
  let seed = 42;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32 - 0.5;
  const noise = () => random() / 100000;
  // Errors persist for about a minute, as GPS error does.
  const wander = (error: number) =>
    error * 0.983 + (random() * 0.63 * drift) / 111195;
  return Array.from({ length: count }, (_, i) => {
    let distance = 0,
      north = 0,
      right = 0;
    const points: Run["points"] = [];
    for (let t = 0; t < 1440; t++) {
      north = wander(north);
      right = wander(right);
      const stopped = stop > 0 && t > 700 && t <= 700 + stop;
      const moving = t - Math.min(stop, Math.max(0, t - 700));
      const angle = (2 * Math.PI * moving) / (1439 - stop);
      const fix = stopped
        ? { lat: points[t - 1].lat, lon: points[t - 1].lon }
        : {
            lat: lat + 0.007 * Math.sin(angle) + north + noise(),
            lon: (0.007 * Math.cos(angle) + right + noise()) / east,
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
