import type { ReactNode } from "react";
import type { Run } from "../engine/recording";
import type { Span } from "../engine/segmentMatch";

export type SegmentMapProps = {
  run: Run;
  span: Span;
  focus?: Span;
  children: ReactNode;
};

export function SegmentMap({ children }: SegmentMapProps) {
  return <>{children}</>;
}
