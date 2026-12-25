import { offset } from "../engine/geometry";
import type { Fix } from "../engine/recording";

/** Project fixes into a box, centred and to scale. */
export function fit(
  points: Fix[],
  width: number,
  height: number,
  padX: number,
  padY = padX,
) {
  const origin = points[0];
  let left = 0,
    right = 0,
    top = 0,
    bottom = 0;
  for (const p of points) {
    const { x, y } = offset(origin, p);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  // A straight course has no width in one direction.
  const scale = Math.min(
    (width - 2 * padX) / Math.max(1, right - left),
    (height - 2 * padY) / Math.max(1, bottom - top),
  );
  return (p: Fix): [number, number] => {
    const { x, y } = offset(origin, p);
    return [
      width / 2 + (x - (left + right) / 2) * scale,
      height / 2 + (y - (top + bottom) / 2) * scale,
    ];
  };
}

/** Polyline points for a course, thinned to at most `limit` steps. */
export function outline(
  points: Fix[],
  xy: ReturnType<typeof fit>,
  limit: number,
) {
  const step = Math.ceil(points.length / limit);
  return points
    .filter((_, i) => i % step === 0 || i === points.length - 1)
    .map((p) =>
      xy(p)
        .map((v) => v.toFixed(1))
        .join(","),
    )
    .join(" ");
}
