import { keys, type BankValues } from "../storage/banks";
import { metres } from "../engine/geometry";
import { hasRoute, identity } from "../engine/recording";
import { decodeRuns } from "../library/decodeRuns";
import { emptyGear, mergeGear, validateGear } from "../gear/gear";
import { decodeCourses, reconcile } from "../library/history";
import { decodeSegments, segmentKey } from "../segments/model";
import { validPlan, type Plan } from "../target/plan";
import { savedPalette } from "../ui/palettes";
import { defaults, preferences, savedPreferences } from "./preferences";

const format = "ghost-runner/1";
function check(ok: unknown): asserts ok {
  if (!ok) throw Error("Invalid or unsupported Ghost Runner backup.");
}
function exact(o: object, fields: string) {
  check(
    o &&
      typeof o === "object" &&
      !Array.isArray(o) &&
      Object.keys(o).every((k) => fields.split(" ").includes(k)),
  );
}
export function parseBackup(raw: string) {
  const data = JSON.parse(raw);
  exact(data, "format runs courses segments plans settings gear");
  check(
    data.format === format &&
      Array.isArray(data.runs) &&
      Array.isArray(data.courses) &&
      Array.isArray(data.segments),
  );
  const runs = decodeRuns(JSON.stringify(data.runs)),
    courses = decodeCourses(JSON.stringify(data.courses)),
    segments = decodeSegments(JSON.stringify(data.segments));
  const ids = new Map(runs.map((r) => [identity(r), r]));
  check(ids.size === runs.length);
  const gear: unknown = data.gear === undefined ? emptyGear : data.gear;
  validateGear(gear, runs);
  for (const r of runs) {
    exact(
      r,
      "name start distance duration gpsStart gpsEnd session watchTime warning points log indoor",
    );
    check(
      Number.isFinite(new Date(r.start * 1000).getTime()) &&
        Number.isFinite(new Date((r.start + r.duration) * 1000).getTime()),
    );
    check(r.watchTime === undefined || typeof r.watchTime === "boolean");
    if (r.indoor) {
      exact(r.indoor, "kind samples");
      for (const sample of r.indoor.samples)
        exact(sample, "t hr spm power altitude");
    } else {
      check(
        r.distance >= 50 &&
          r.points[0].d === 0 &&
          r.points.at(-1)!.d === r.distance &&
          r.points[0].t >= 0 &&
          r.points.at(-1)!.t <= r.duration + 1e-6,
      );
      check(
        (r.gpsStart === undefined || r.gpsStart === r.start + r.points[0].t) &&
          (r.gpsEnd === undefined || r.gpsEnd === r.start + r.points.at(-1)!.t),
      );
      let total = 0;
      for (const [i, p] of r.points.entries()) {
        if (i) {
          total += metres(r.points[i - 1], p);
        }
        check(Math.abs(total - p.d) < 0.01);
        exact(p, "lat lon t d hr spm power altitude");
        check(Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180);
      }
    }
    if (r.session !== undefined) {
      exact(
        r.session,
        "sport start elapsed timer distance avgHr maxHr hrZones calories avgSpm maxSpm steps avgPower maxPower ascent descent stepLength groundContact oscillation verticalRatio temperature minHr aerobicEffect anaerobicEffect maxSpeed",
      );
      for (const n of [r.session.start, r.session.elapsed])
        check(n === undefined || Number.isFinite(n));
      if (r.session.hrZones) exact(r.session.hrZones, "seconds boundaries");
    }
  }
  const owners = new Set<string>();
  for (const c of courses) {
    exact(c, "id name fallback members favourite");
    check(
      c.id.startsWith("course:") &&
        (c.favourite === undefined || typeof c.favourite === "boolean"),
    );
    for (const id of c.members) {
      check(id && !owners.has(id));
      owners.add(id);
    }
  }
  for (const [id, run] of ids) check(owners.has(id) === hasRoute(run));
  for (const s of data.segments) exact(s, "name sourceId from to");
  for (const s of segments) {
    const source = ids.get(s.sourceId);
    check(
      owners.has(s.sourceId) && (!source || s.to <= source.distance + 1e-6),
    );
  }
  const plans: Record<string, Plan> = data.plans;
  check(plans && typeof plans === "object" && !Array.isArray(plans));
  for (const [id, p] of Object.entries(plans)) {
    exact(p, "distance goal strategy custom customGoal course courseCount");
    if (p.custom) exact(p.custom, "weights fixed");
    check(courses.some((c) => c.id === id) && validPlan(p));
  }
  return {
    format,
    gear,
    runs,
    courses,
    segments,
    plans,
    settings: preferences(data.settings),
  };
}
type Backup = ReturnType<typeof parseBackup>;
export function fromStorage({
  [keys.gear]: gear,
  [keys.runs]: runs,
  [keys.courses]: courses,
  [keys.segments]: segments,
  [keys.targets]: plans,
  [keys.preferences]: settings,
  [keys.theme]: theme,
}: BankValues) {
  return parseBackup(
    JSON.stringify({
      format,
      runs: JSON.parse(runs ?? "[]"),
      gear: gear === null ? emptyGear : JSON.parse(gear),
      courses: JSON.parse(courses ?? "[]"),
      segments: JSON.parse(segments ?? "[]"),
      plans: JSON.parse(plans ?? "{}"),
      settings:
        settings === null
          ? { ...defaults, theme: savedPalette(theme).name }
          : savedPreferences(settings),
    }),
  );
}
export function values(b: Backup): BankValues {
  return {
    [keys.gear]: JSON.stringify(b.gear),
    [keys.runs]: JSON.stringify(b.runs),
    [keys.courses]: JSON.stringify(b.courses),
    [keys.segments]: JSON.stringify(b.segments),
    [keys.targets]: JSON.stringify(b.plans),
    [keys.preferences]: JSON.stringify(b.settings),
    [keys.avatar]: null,
    [keys.cabinet]: null,
    [keys.replay]: null,
    [keys.theme]: null,
  };
}
export function combinedRuns(local: Backup, incoming: Backup) {
  const ids = new Set(local.runs.map(identity));
  return [
    ...local.runs,
    ...incoming.runs.filter((r) => !ids.has(identity(r))),
  ];
}

export function combine(local: Backup, incoming: Backup) {
  // Never replace a local recording or an explicit edit. Align course IDs
  // through the same reconciliation used at startup, including deleted members.
  const runs = combinedRuns(local, incoming);
  const segments = [...local.segments];
  const existing = new Set(segments.map(segmentKey));
  for (const s of incoming.segments)
    if (!existing.has(segmentKey(s))) segments.push(s);
  const plans = { ...local.plans };
  const courses = local.courses.map((c) => ({ ...c, members: [...c.members] }));
  const owners = new Map(
    courses.flatMap((c) => c.members.map((m) => [m, c] as const)),
  );
  const byId = new Map(courses.map((c) => [c.id, c]));
  const active = new Map(
    reconcile(runs, courses).groups.flatMap((g) =>
      g.runs.map((r) => [identity(r), byId.get(g.id)] as const),
    ),
  );
  for (const source of incoming.courses) {
    const matched = new Set([
      byId.get(source.id),
      ...source.members.flatMap((m) => [owners.get(m), active.get(m)]),
    ]);
    const matches = [...matched].filter((c) => c !== undefined);
    if (matches.length > 1)
      throw Error("Overlapping course histories. Nothing restored.");
    let dest = matches[0];
    if (!dest) {
      dest = { ...source, members: [] };
      courses.push(dest);
      byId.set(dest.id, dest);
    }
    for (const id of source.members)
      if (!owners.has(id)) {
        dest.members.push(id);
        owners.set(id, dest);
      }
    if (incoming.plans[source.id]) plans[dest.id] ??= incoming.plans[source.id];
  }
  const history = reconcile(runs, courses);
  if (
    history.groups.some((g) =>
      g.runs.some((r) => owners.get(identity(r))?.id !== g.id),
    )
  )
    throw Error("Course memberships conflict. Nothing restored.");
  return parseBackup(
    JSON.stringify({
      format,
      runs,
      courses,
      segments,
      plans,
      settings: local.settings,
      gear: mergeGear(local.gear, incoming.gear),
    }),
  );
}
