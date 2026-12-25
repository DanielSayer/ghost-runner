import type { Box, XY, Scene } from "./atlas";
export type Size = { width: number; height: number };
export type Viewport = { center: XY; scale: number };
export function fitBox([l, b, r, t]: Box, { width, height }: Size): Viewport {
  return {
    center: [(l + r) / 2, (t + b) / 2],
    scale: Math.max(
      0.000005,
      ((r - l) * 1.2) / width,
      ((t - b) * 1.2) / height,
    ),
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
  direction?: import("../engine/recording").Run;
  colors: string[];
  markers: XY[];
  streets: boolean;
  failed: () => void;
  move: (v: Viewport) => void;
  tap: (p: XY) => void;
};
