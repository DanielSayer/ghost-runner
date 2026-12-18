import { track } from "./race";
// An invented park loop, scaled to five kilometres.
const anchors = [
  [22, 120],
  [43, 88],
  [83, 84],
  [110, 55],
  [128, 23],
  [168, 14],
  [194, 35],
  [179, 74],
  [202, 90],
  [255, 56],
  [290, 65],
  [316, 102],
  [308, 132],
  [271, 150],
  [253, 185],
  [215, 198],
  [169, 172],
  [129, 191],
  [101, 170],
  [67, 174],
  [34, 152],
];
const loop = anchors.flatMap((_, i) =>
  Array.from({ length: 20 }, (_, j) => {
    const t = j / 20;
    function cubic(axis: number) {
      const [a, b, c, d] = [-1, 0, 1, 2].map(
        (k) => anchors[(i + k + anchors.length) % anchors.length][axis],
      );
      return (
        b +
        0.5 *
          t *
          (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
      );
    }
    return [cubic(0), cubic(1)];
  }),
);
loop.push(loop[0]);
function shape(scale: number) {
  return track(
    "Riverbend Loop",
    loop.map(([x, y], t) => ({
      lat: -27.54 - y * scale,
      lon: 153.08 + (x * scale) / 0.887,
      t,
    })),
  );
}
const route = shape((0.00001 * 5000) / shape(0.00001).distance);
function effort(splits: number[]) {
  return track(
    route.name,
    route.points.map((p) => {
      const km = (p.d / route.distance) * 5,
        i = Math.min(4, Math.floor(km));
      return {
        ...p,
        t: splits.slice(0, i).reduce((a, b) => a + b, 0) + (km - i) * splits[i],
      };
    }),
  );
}
export const demo = [
  effort([275, 270, 268, 273, 268]),
  effort([272, 274, 274, 275, 271]),
];
