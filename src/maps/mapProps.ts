import type { ReactNode } from "react";
import type { Fix, Run } from "../engine/recording";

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
