import type { ReactNode } from "react";
import type { Fix, Run } from "../engine/recording";
import type { Palette } from "../ui/palettes";

export function gainStyle(sign: number, c: Palette) {
  return {
    color: sign === 0 ? c.sub : sign > 0 ? c.you : c.warning,
    dashed: sign < 0,
  };
}

export type Runners = {
  clock: {
    read(): number;
    subscribe(listener: () => void): () => void;
  };
  at: (time: number) => [Fix, Fix];
};

export type MapProps = {
  section?: Fix[];
  selected?: Fix[];
  segments?: { points: Fix[]; gain: number }[];
  run: Run;
  runners?: Runners;
  children?: ReactNode;
};
