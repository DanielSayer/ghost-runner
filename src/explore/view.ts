import type { Atlas, Box, XY, Scene } from "./atlas";
export type Size = { width: number; height: number };
export type Viewport = { center: XY; scale: number };
// Keep zoom accessible if the native screen reader query fails.
export const initialZoomButtons = (reader: Promise<boolean>) =>
  reader.catch(() => true);

// Repainting after a list resize keeps the same camera and recordings.
// A pan or filter change must pause playback until new coverage is ready.
export function canContinueHistory(
  scene: { atlas: Atlas; view: Viewport } | undefined,
  atlas: Atlas,
  view: Viewport,
) {
  return scene?.atlas === atlas && scene.view === view;
}
export function fitBox([l, b, r, t]: Box, { width, height }: Size): Viewport {
  // Frame the track between the top controls and the heat key. Positive
  // Mercator y points north, so lowering the centre lifts the route.
  const top = Math.min(56, height * 0.2),
    bottom = Math.min(78, height * 0.30);
  const scale = Math.max(
    0.000005,
    ((r - l) * 1.2) / width,
    ((t - b) * 1.08) / (height - top - bottom),
  );
  return {
    center: [(l + r) / 2, (t + b) / 2 - ((bottom - top) * scale) / 2],
    scale,
  };
}
export function extent(
  { center: [x, y], scale }: Viewport,
  { width, height }: Size,
): Box {
  const w = (width * scale) / 2,
    h = (height * scale) / 2;
  return [x - w, y - h, x + w, y + h];
}
export type Props = {
  view: Viewport;
  size: Size;
  scene?: Scene;
  through?: number;
  passes: boolean;
  direction?: import("../engine/recording").Run;
  colors: string[];
  markers: XY[];
  streetUrl?: string;
  failed: () => void;
  move: (v: Viewport) => void;
  tap: (p: XY) => void;
};
