import { useState, useEffect, type ReactNode } from "react";
import { AccessibilityInfo } from "react-native";
import { sample } from "../engine/sampling";
import type { Run } from "../engine/recording";
import { project, type XY } from "./atlas";

// Only this marker ticks. Keep the atlas and the activity list out of the loop.
export function Direction({
  run,
  children,
}: {
  run: Run;
  children: (point: XY) => ReactNode;
}) {
  const [fraction, show] = useState(0);
  useEffect(() => {
    let live = true,
      frame = 0;
    function animate(reduced: boolean) {
      cancelAnimationFrame(frame);
      if (!live) return;
      show(0);
      if (reduced) return;
      const then = performance.now();
      let last = 0;
      function tick() {
        const now = performance.now(),
          elapsed = now - then;
        if (elapsed >= 8000 || now - last >= 32) {
          show(elapsed >= 8000 ? 0 : (elapsed % 4000) / 4000);
          last = now;
        }
        if (elapsed < 8000) frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
    }
    const change = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      animate,
    );
    void AccessibilityInfo.isReduceMotionEnabled().then(animate, () => {});
    return () => {
      live = false;
      cancelAnimationFrame(frame);
      change.remove();
    };
  }, [run]);
  const point = sample(run, "d", fraction * run.distance);
  return children(project(point.lon, point.lat));
}
