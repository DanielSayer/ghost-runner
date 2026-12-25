import type { Fix } from "../engine/recording";
import { frame } from "./camera";

export function mapStyleUrl(dark: boolean) {
  return "https://tiles.openfreemap.org/styles/" + (dark ? "dark" : "positron");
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
