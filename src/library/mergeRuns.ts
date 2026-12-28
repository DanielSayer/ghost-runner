import { sameRecording, sensorKeys, watchFields } from "../engine/recording";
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
