import type { Runners } from "../replay/useRunners";
import { ReactNode } from "react";
import { View } from "react-native";
import { Course } from "./Course";
import { Fix, Run } from "../engine/race";
export type MapProps = {
  section?: Fix[];
  selected?: Fix[];
  segments?: { points: Fix[]; gain: number }[];
  run: Run;
  runners?: Runners;
  children?: ReactNode;
};
export function ReplayMap({ children, section, ...positions }: MapProps) {
  return (
    <>
      <View style={{ width: "100%", aspectRatio: 360 / 232 }}>
        <Course {...positions} />
      </View>
      {children}
    </>
  );
}
