import { ReactNode } from "react";
import { View } from "react-native";
import { Course } from "./Course";
import { Fix, Run } from "./race";
export type MapProps = { run: Run; you: Fix; ghost: Fix; children: ReactNode };
export function ReplayMap({ children, ...positions }: MapProps) {
  return (
    <>
      <View style={{ width: "100%", aspectRatio: 360 / 232 }}>
        <Course {...positions} />
      </View>
      {children}
    </>
  );
}
