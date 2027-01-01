import {
  fixAt,
  sameActivity,
  sameRecording,
  sensorKeys,
  watchFields,
} from "../engine/recording";
import type { Run, Session, SensorSample } from "../engine/recording";

// Combine two decodes of one recording. Timing comes from the better source;
// sensor data fills in from either so re-imports only ever add data.
function enrich(old: Run, run: Run): Run | undefined {
  const upgrade =
    (old.gpsStart == null && run.gpsStart != null) ||
    (!old.session && !!run.session);
  const base = upgrade ? run : old,
    other = upgrade ? old : run;
  let gained = upgrade;
  function fillSensors<T extends SensorSample>(p: T, incoming: SensorSample) {
    let result = p;
    for (const key of sensorKeys) {
      const v = incoming[key];
      if (p[key] != null || v == null) continue;
      if (result === p) result = { ...p };
      result[key] = v;
      gained = true;
    }
    return result;
  }
  const points = base.points.map((p, i) => fillSensors(p, other.points[i]));
  let indoor = base.indoor;
  if (indoor && other.indoor) {
    // An export can add sensors at times absent from the earlier file.
    const samples = new Map(indoor.samples.map((p) => [p.t, p]));
    for (const p of other.indoor.samples) {
      const existing = samples.get(p.t);
      if (!existing) gained = true;
      samples.set(p.t, existing ? fillSensors(existing, p) : p);
    }
    if (gained)
      indoor = {
        ...indoor,
        samples: [...samples.values()].sort((a, b) => a.t - b.t),
      };
  }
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
    ...(indoor ? { indoor } : {}),
    ...(session ? { session } : {}),
  };
}
// Saved fixes identify a run in bookmarks, segments and shoe links. Keep them
// and take only the sensors and watch totals from a different export.
function ontoSavedTrace(old: Run, run: Run): Run {
  const reading = fixAt(run);
  const points = old.points.map((p) => {
    const q = reading(old.start + p.t);
    const point = { lat: p.lat, lon: p.lon, d: p.d, t: p.t };
    for (const key of sensorKeys)
      if (q?.[key] != null) Object.assign(point, { [key]: q[key] });
    return point;
  });
  const moved = points.map((p) => ({ ...p, t: old.start + p.t - run.start }));
  // Use the watch clock only when it spans the saved fixes without shifting them.
  const fits = moved.every(
    (p, i) =>
      p.t >= 0 &&
      p.t <= run.duration &&
      run.start + p.t === old.start + points[i].t,
  );
  return {
    ...(fits ? run : old),
    points: fits ? moved : points,
    session: run.session,
    distance: old.distance,
    warning: old.warning,
    gpsStart: old.gpsStart ?? old.start,
    gpsEnd: old.gpsEnd ?? old.start + old.points.at(-1)!.t,
  };
}
export function savedIndex(saved: Run[], run: Run) {
  const exact = saved.findIndex((old) => sameRecording(old, run));
  return exact < 0 ? saved.findIndex((old) => sameActivity(old, run)) : exact;
}
export function mergeRuns(saved: Run[], added: Run[]) {
  const runs = [...saved];
  for (const run of added) {
    const index = savedIndex(runs, run);
    if (index < 0) runs.unshift(run);
    else {
      const old = runs[index];
      const merged = enrich(
        old,
        sameRecording(old, run) ? run : ontoSavedTrace(old, run),
      );
      if (merged) runs[index] = merged;
    }
  }
  return runs;
}
