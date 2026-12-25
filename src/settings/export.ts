import { clock } from "../engine/clock";
import { type Run, type Point } from "../engine/recording";
import { type Preferences, units } from "./preferences";
function outside(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((a.lon - b.lon) * rad) / 2) ** 2;
  return h > Math.sin(200 / 12742000) ** 2;
}
export function exportRun(run: Run, p: Preferences) {
  const u = units(p);
  if (p.share === "Summary")
    return {
      extension: "txt",
      mimeType: "text/plain",
      body: [
        u.distance(run.distance),
        clock(run.duration),
        clock((run.duration * u.paceScale) / run.distance) + u.per,
      ].join(" · "),
    };
  const a = run.points[0],
    b = run.points.at(-1)!;
  const segments: string[][] = [];
  let current: string[] = [];
  for (const point of run.points) {
    if (p.hide === "On" && (!outside(point, a) || !outside(point, b))) {
      current = [];
      continue;
    }
    if (!current.length) segments.push(current);
    current.push('<trkpt lat="' + point.lat + '" lon="' + point.lon + '"/>');
  }
  const tracks = segments
    .filter((s) => s.length >= 2)
    .map((s) => "<trkseg>" + s.join("") + "</trkseg>")
    .join("");
  if (!tracks)
    throw Error(
      "No visible route outside the hidden areas. Share a summary instead.",
    );
  return {
    extension: "gpx",
    mimeType: "application/gpx+xml",
    body:
      '<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Ghost Runner" xmlns="http://www.topografix.com/GPX/1/1"><trk>' +
      tracks +
      "</trk></gpx>",
  };
}
