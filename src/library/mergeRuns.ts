import {
  sensorKeys,
  watchFields,
  type Run,
  type Session,
} from "../engine/race";

// Older saves have only fix-relative timestamps. Identify the original recording
// by every timed coordinate, never just the filename or rounded totals.
function sameRecording(old: Run, run: Run) {
  return (
    (old.gpsStart ?? old.start) === run.gpsStart &&
    old.points.length === run.points.length &&
    old.points.every((p, i) => {
      const q = run.points[i];
      return (
        p.lat === q.lat &&
        p.lon === q.lon &&
        old.start + p.t === run.start + q.t
      );
    })
  );
}
// Combine two decodes of one recording. Timing comes from the better source;
// sensor data fills in from either so re-imports only ever add data.
function enrich(old: Run, run: Run): Run | undefined {
  const upgrade = old.gpsStart == null || (!old.session && !!run.session);
  const base = upgrade ? run : old,
    other = upgrade ? old : run;
  let gained = upgrade;
  const points = base.points.map((p, i) => {
    let result = p;
    for (const key of sensorKeys) {
      const v = other.points[i][key];
      if (p[key] != null || v == null) continue;
      if (result === p) result = { ...p };
      result[key] = v;
      gained = true;
    }
    return result;
  });
  let session = base.session;
  if (other.session) {
    const fill: Session = {};
    if (!session?.sport && other.session.sport)
      fill.sport = other.session.sport;
    const zones = other.session.hrZones;
    if (
      zones &&
      (!session?.hrZones || (!session.hrZones.boundaries && zones.boundaries))
    )
      fill.hrZones = zones;
    for (const k of ["avgHr", "maxHr", ...watchFields] as const)
      if (session?.[k] == null && other.session[k] != null)
        fill[k] = other.session[k];
    if (Object.keys(fill).length) {
      gained = true;
      session = { ...(session ?? {}), ...fill };
    }
  }
  if (!gained) return;
  return {
    ...old,
    ...base,
    name: old.name,
    points,
    ...(session ? { session } : {}),
  };
}
export function mergeRuns(saved: Run[], added: Run[]) {
  const runs = [...saved];
  for (const run of added) {
    const index = runs.findIndex((old) => sameRecording(old, run));
    if (index < 0) runs.unshift(run);
    else {
      const merged = enrich(runs[index], run);
      if (merged) runs[index] = merged;
    }
  }
  return runs;
}
