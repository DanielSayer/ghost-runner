import { decodeRuns, identity } from "../library/catalog";
import { decodeCourses, reconcile } from "../library/history";
import { decodeSegments, segmentKey } from "../segments/model";
import { validPlan, type Plan } from "../target/plan";
import { savedPalette } from "../ui/palettes";
import { defaults, preferences } from "./preferences";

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
  exact(data, "format runs courses segments plans settings");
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
  for (const r of runs) {
    exact(
      r,
      "name start distance duration gpsStart gpsEnd session watchTime warning points",
    );
    check(
      r.distance >= 50 &&
        r.distance <= 1000000 &&
        r.points[0].d === 0 &&
        r.points.at(-1)!.d === r.distance &&
        r.points[0].t >= 0 &&
        r.points.at(-1)!.t <= r.duration + 1e-6 &&
        Number.isFinite(new Date(r.start * 1000).getTime()),
    );
    check(
      (r.watchTime === undefined || typeof r.watchTime === "boolean") &&
        (r.warning === undefined || typeof r.warning === "string"),
    );
    check(
      (r.gpsStart === undefined || r.gpsStart === r.start + r.points[0].t) &&
        (r.gpsEnd === undefined || r.gpsEnd === r.start + r.points.at(-1)!.t),
    );
    for (const p of r.points) {
      exact(p, "lat lon t d hr spm power altitude");
      check(Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180);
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
        c.members.length &&
        (c.favourite === undefined || typeof c.favourite === "boolean"),
    );
    for (const id of c.members) {
      check(id && !owners.has(id));
      owners.add(id);
    }
  }
  for (const id of ids.keys()) check(owners.has(id));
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
    runs,
    courses,
    segments,
    plans,
    settings: preferences(data.settings),
  };
}
export type Backup = ReturnType<typeof parseBackup>;
export function fromStorage([
  runs,
  courses,
  segments,
  plans,
  settings,
  ,
  theme,
]: (string | null)[]) {
  return parseBackup(
    JSON.stringify({
      format,
      runs: JSON.parse(runs ?? "[]"),
      courses: JSON.parse(courses ?? "[]"),
      segments: JSON.parse(segments ?? "[]"),
      plans: JSON.parse(plans ?? "{}"),
      settings:
        settings === null
          ? { ...defaults, theme: savedPalette(theme).name }
          : JSON.parse(settings),
    }),
  );
}
export function values(b: Backup) {
  return [
    ...[b.runs, b.courses, b.segments, b.plans, b.settings].map((x) =>
      JSON.stringify(x),
    ),
    null,
    null,
  ];
}
export function combine(
  local: Backup,
  incoming: Backup,
  restoreSettings: boolean,
) {
  function union<T>(a: T[], b: T[], key: (x: T) => string) {
    const rows = new Map(a.map((x) => [key(x), x]));
    for (const item of b) {
      const found = rows.get(key(item));
      if (found && JSON.stringify(found) !== JSON.stringify(item))
        throw Error(
          "Conflicting versions found. Restore to an empty library to keep both versions separate.",
        );
      rows.set(key(item), item);
    }
    return [...rows.values()];
  }
  const runs = union(local.runs, incoming.runs, identity);
  const courses = union(local.courses, incoming.courses, (c) => c.id);
  const segments = union(local.segments, incoming.segments, segmentKey);
  const plans = Object.fromEntries(
    union(
      Object.entries(local.plans),
      Object.entries(incoming.plans),
      (e) => e[0],
    ),
  );
  const merged = parseBackup(
    JSON.stringify({
      format,
      runs,
      courses,
      segments,
      plans,
      settings: restoreSettings ? incoming.settings : local.settings,
    }),
  );
  const history = reconcile(merged.runs, merged.courses);
  if (
    history.groups.some((g) =>
      g.runs.some(
        (r) =>
          !courses.find((c) => c.id === g.id)?.members.includes(identity(r)),
      ),
    )
  )
    throw Error("Course memberships conflict. Restore to an empty library.");
  return merged;
}
