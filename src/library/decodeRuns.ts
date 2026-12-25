import {
  type Run,
  type Point,
  watchFields,
  validZoneTimes,
  validBoundaries,
} from "../engine/race";

const validHr = (n: unknown) =>
  typeof n === "number" && Number.isFinite(n) && n > 0;

function validPoint(p: Point, previous?: Point) {
  return (
    p &&
    [p.lat, p.lon, p.t, p.d].every(Number.isFinite) &&
    (p.hr == null || validHr(p.hr)) &&
    [p.spm, p.power, p.altitude].every(
      (v) => v == null || Number.isFinite(v),
    ) &&
    (!previous || (p.t > previous.t && p.d >= previous.d))
  );
}

function validSession(session: Run["session"]) {
  const zones = session?.hrZones;
  return (
    [session?.distance, session?.timer].every(
      (n) => n == null || Number.isFinite(n),
    ) &&
    (session?.sport == null || typeof session.sport === "string") &&
    watchFields.every(
      (key) => session?.[key] == null || Number.isFinite(session[key]),
    ) &&
    (zones == null ||
      (validZoneTimes(zones.seconds) &&
        (zones.boundaries == null ||
          validBoundaries(zones.boundaries, zones.seconds.length)))) &&
    [session?.avgHr, session?.maxHr].every((n) => n == null || validHr(n))
  );
}

function validRun(run: Run, portable: boolean) {
  return (
    run &&
    !run.composite &&
    !run.effort &&
    !run.target &&
    typeof run.name === "string" &&
    Number.isFinite(run.start) &&
    Number.isFinite(run.duration) &&
    run.duration > 0 &&
    Number.isFinite(run.distance) &&
    run.distance > 0 &&
    Array.isArray(run.points) &&
    run.points.length >= 2 &&
    run.points.every((point, i) => validPoint(point, run.points[i - 1])) &&
    (typeof run.warning === "string" ||
      (portable ? run.warning === undefined : !run.warning)) &&
    validSession(run.session)
  );
}

export function decodeRuns(
  raw: string | null,
  mode: "legacy" | "portable" = "legacy",
): Run[] {
  if (raw === null) return [];
  const runs = JSON.parse(raw);
  if (
    !Array.isArray(runs) ||
    !runs.every((run) => validRun(run, mode === "portable"))
  )
    throw Error("Unreadable saved runs");
  return runs;
}
