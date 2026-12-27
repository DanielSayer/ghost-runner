import type { Fix, Run } from "../engine/recording";
import { sample } from "../engine/sampling";
import { metres } from "../engine/geometry";
export const coordinate = (p: Fix) => ({ latitude: p.lat, longitude: p.lon });

// Convert viewport padding in logical pixels to a geographic span.
// Local running courses are small enough for a constant longitude scale.
export function frame(points: Fix[], width: number, height: number) {
  let north = -90,
    south = 90,
    east = -180,
    west = 180;
  for (const { lat, lon } of points) {
    north = Math.max(north, lat);
    south = Math.min(south, lat);
    east = Math.max(east, lon);
    west = Math.min(west, lon);
  }
  const latitude = (north + south) / 2,
    longitude = (east + west) / 2;
  const cos = Math.max(0.01, Math.cos((latitude * Math.PI) / 180));
  const perPixel = Math.max(
    (north - south) / Math.max(1, height - 126),
    ((east - west) * cos) / Math.max(1, width - 100),
    0.0016 / Math.min(width, height),
  );
  return {
    latitude,
    longitude,
    latitudeDelta: height * perPixel,
    longitudeDelta: (width * perPixel) / cos,
  };
}
export function pins(run: Run, scale = 1000, highlight?: Fix[]) {
  if (highlight)
    return [
      { point: highlight[0], label: "Start" },
      { point: highlight[highlight.length - 1], label: "End" },
    ];
  const start = run.points[0],
    finish = run.points[run.points.length - 1];
  const marks =
    metres(start, finish) < 50
      ? [{ point: start, label: "Start / finish" }]
      : [
          { point: start, label: "Start" },
          { point: finish, label: "Finish" },
        ];
  for (let d = scale; d < run.distance - 50; d += scale)
    marks.push({
      point: sample(run, "d", d),
      label: String(Math.round(d / scale)),
    });
  return marks;
}
