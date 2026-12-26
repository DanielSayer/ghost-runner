import { useState } from "react";
import type { LayoutChangeEvent } from "react-native";

/**
 * Layout is reported after the first paint, so start from the expected width.
 * Content then appears complete and at most shifts slightly.
 */
export function useWidth(expected = 0) {
  const [width, measure] = useState(expected);
  return {
    width,
    onLayout: (e: LayoutChangeEvent) => measure(e.nativeEvent.layout.width),
  };
}
