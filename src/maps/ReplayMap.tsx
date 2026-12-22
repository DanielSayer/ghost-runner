import { View } from "react-native";
import { Course } from "./Course";
import type { MapProps } from "./mapProps";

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
