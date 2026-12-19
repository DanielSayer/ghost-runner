import { createContext, useContext } from "react";
import {
  ActivityIndicator,
  Text,
  TextStyle,
  View,
  ViewStyle,
  Pressable,
} from "react-native";
import type { ReactNode } from "react";
export const night = {
  bg: "#0D0F11",
  panel: "#191C20",
  line: "#292D31",
  ink: "#F6F7F4",
  sub: "#ABAEB6",
  you: "#D0FC50",
  ghost: "#BEA2FF",
  onAccent: "#11140C",
  terrain: "#172421",
  contour: "#415950",
  destructive: "#FF8077",
  warning: "#FFAD94",
  radius: 22,
  body: "Inter",
  display: "Sport",
};
export const Theme = createContext(night);
export const useTheme = () => useContext(Theme);
type Props = { children: ReactNode; style?: ViewStyle };
export function Row({ children, style }: Props) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        ...style,
      }}
    >
      {children}
    </View>
  );
}
export function T({
  children,
  size = 14,
  color,
  display = false,
  style,
}: {
  children: ReactNode;
  size?: number;
  color?: string;
  display?: boolean;
  style?: TextStyle;
}) {
  const c = useTheme();
  return (
    <Text
      style={{
        color: color ?? c.ink,
        fontFamily: display ? c.display : c.body,
        fontSize: size,
        ...style,
      }}
    >
      {children}
    </Text>
  );
}
export function Button({
  children,
  style,
  label,
  press,
}: { label: string; press: () => void } & Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={press}
      style={({ pressed }) => ({
        minHeight: 44,
        minWidth: 44,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.65 : 1,
        ...style,
      })}
    >
      {children}
    </Pressable>
  );
}

export function Loading() {
  const c = useTheme();
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: c.bg,
      }}
    >
      <ActivityIndicator color={c.you} />
    </View>
  );
}
