import { createContext, useContext } from "react";
import {
  ActivityIndicator,
  useWindowDimensions,
  Text,
  TextStyle,
  View,
  ViewStyle,
  Pressable,
} from "react-native";
import type { ReactNode } from "react";
import { palettes, type Palette } from "./palettes";
export const Theme = createContext<Palette>(palettes[0]);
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
  disabled = false,
}: { label: string; press: () => void; disabled?: boolean } & Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={press}
      style={({ pressed }) => ({
        minHeight: 44,
        minWidth: 44,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.45 : pressed ? 0.65 : 1,
        ...style,
      })}
    >
      {children}
    </Pressable>
  );
}

export function Metric({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color?: string;
}) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  return (
    <View accessible style={{ flex: 1, gap: 3 }}>
      <T color={c.sub} size={12}>
        {label}
      </T>
      <T display size={width / fontScale < 360 ? 26 : 32} color={color}>
        {value}
      </T>
    </View>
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
