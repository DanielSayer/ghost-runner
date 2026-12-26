import type { Preferences } from "../settings/preferences";
import { palettes, type Palette } from "../ui/palettes";
import type { Fix } from "../engine/recording";
import { frame } from "./camera";

export type MapStyle = Preferences["map"];
export const mapLabels = {
  Streets: "Streets · Auto",
  Light: "Light",
  Dark: "Dark",
  Colour: "Colour",
  Route: "Routes only",
} satisfies Record<MapStyle, string>;

export function basemap(style: MapStyle, theme: Palette) {
  const dark =
    style === "Streets" || style === "Route" ? theme.dark : style === "Dark";
  const name = style === "Colour" ? "liberty" : dark ? "dark" : "positron";
  return {
    url:
      style === "Route"
        ? undefined
        : "https://tiles.openfreemap.org/styles/" + name,
    // Keep identity colours legible when street and app brightness differ.
    palette:
      theme.dark === dark ? theme : palettes.find((p) => p.dark === dark)!,
  };
}

export const lngLat = ({ lon, lat }: Fix): [number, number] => [lon, lat];

export function cameraView(points: Fix[], width: number, height: number) {
  const { longitude, latitude, longitudeDelta } = frame(points, width, height);
  // MapLibre's Mercator world is 512 logical pixels wide at zoom zero.
  return {
    center: [longitude, latitude] as [number, number],
    zoom: Math.max(
      0,
      Math.min(19, Math.log2((360 * width) / (512 * longitudeDelta))),
    ),
  };
}
