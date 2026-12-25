import { palettes } from "../ui/palettes";
import { splitLengths } from "../engine/stretch";
export const mile = 1609.344;
export const choices = {
  theme: palettes.map((p) => p.name),
  mode: ["Theme", "Light", "Dark"],
  map: ["Streets", "Route"],
  distance: ["km", "mi"],
  pace: ["km", "mi"],
  elevation: ["m", "ft"],
  speed: [20, 1, 5, 60],
  split: [1000, ...splitLengths.filter((n) => n !== 1000), mile],
  camera: ["overview", "follow"],
  ghost: ["Fastest", "Previous"],
  online: ["On", "Off"],
  share: ["Summary", "Route"],
  hide: ["On", "Off"],
} as const;
export type Preferences = {
  -readonly [K in keyof typeof choices]: (typeof choices)[K][number];
};
export const defaults = Object.fromEntries(
  Object.entries(choices).map(([k, v]) => [k, v[0]]),
) as Preferences;
export function preferences(value: unknown): Preferences {
  if (
    !value ||
    typeof value !== "object" ||
    Object.keys(value).length !== Object.keys(choices).length ||
    !Object.entries(choices).every(([key, options]) =>
      (options as readonly unknown[]).includes(
        (value as Preferences)[key as keyof Preferences],
      ),
    )
  )
    throw Error("Invalid preferences");
  return value as Preferences;
}
export function splitLabel(metres: number, spoken = false) {
  if (metres === mile) return spoken ? "1 mile splits" : "1 mi";
  if (metres === 1000) return spoken ? "1 kilometre splits" : "1 km";
  return metres + (spoken ? " metre splits" : " m");
}
export function units(p: Preferences) {
  const scale = p.distance === "mi" ? mile : 1000,
    paceScale = p.pace === "mi" ? mile : 1000;
  const number = (d: number, n = 2) => (d / scale).toFixed(n);
  return {
    scale,
    paceScale,
    number,
    range: (s: { from: number; to: number }, digits = 3) =>
      number(s.from, digits) + "–" + number(s.to, digits) + " " + p.distance,
    unit: p.distance,
    per: "/" + p.pace,
    elevation: p.elevation,
    height: (m: number) => (p.elevation === "ft" ? m / 0.3048 : m),
    distance: (d: number, n = 2) => number(d, n) + " " + p.distance,
    pace: (seconds: number) => (seconds * paceScale) / 1000,
  };
}
export function streets(p: Preferences) {
  return p.online === "On" && p.map === "Streets";
}

// A saved preference may predate a newly added control. Only recognised
// options reach the UI. Missing privacy controls use conservative values.
export function savedPreferences(raw: string): Preferences {
  const saved = JSON.parse(raw);
  if (!saved || typeof saved !== "object" || Array.isArray(saved))
    throw Error("Invalid settings");
  const result = { ...defaults, online: "Off" as Preferences["online"] };
  for (const [key, options] of Object.entries(choices)) {
    if ((options as readonly unknown[]).includes(saved[key]))
      Object.assign(result, { [key]: saved[key] });
  }
  return result;
}
export function mapAvailable(
  p: Preferences,
  network: { isConnected: boolean | null; isInternetReachable: boolean | null },
  failed: boolean,
) {
  return (
    streets(p) &&
    !failed &&
    network.isConnected !== false &&
    network.isInternetReachable !== false
  );
}
