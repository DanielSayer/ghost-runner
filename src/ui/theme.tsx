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
import type { LucideIcon } from "lucide-react-native";
import { palettes, tint, type Palette } from "./palettes";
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
  weight = "body",
  display = false,
  fit = false,
  style,
}: {
  children: ReactNode;
  size?: number;
  color?: string;
  weight?: "body" | "semi" | "bold";
  /** Headings and times: bold, tight, with fixed-width digits. */
  display?: boolean;
  /** Shrink to stay on one line. */
  fit?: boolean;
  style?: TextStyle;
}) {
  const c = useTheme();
  return (
    <Text
      numberOfLines={fit ? 1 : undefined}
      adjustsFontSizeToFit={fit}
      style={{
        color: color ?? c.ink,
        fontFamily: c[display ? "bold" : weight],
        fontSize: size,
        ...(display && {
          letterSpacing: size * -0.022,
          fontVariant: ["tabular-nums"],
        }),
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
  selected,
}: {
  label: string;
  press: () => void;
  disabled?: boolean;
  selected?: boolean;
} & Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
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

/** Every text button in the app. `text` overrides a longer spoken label. */
export function Action({
  label,
  text = label,
  kind = "secondary",
  icon: Icon,
  loading = false,
  press,
  disabled,
  selected,
  style,
}: {
  selected?: boolean;
  label: string;
  text?: string;
  kind?: "primary" | "secondary" | "ghost" | "danger" | "plain";
  icon?: LucideIcon;
  loading?: boolean;
  press: () => void;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  const c = useTheme();
  const large = kind === "primary" || kind === "danger";
  const [background, color] = {
    primary: [c.you, c.onAccent],
    danger: [c.destructive, c.onAccent],
    secondary: [c.line, c.ink],
    ghost: [tint(c.ghost), c.ghost],
    plain: ["transparent", c.you],
  }[kind];
  return (
    <Button
      label={label}
      press={press}
      disabled={disabled}
      selected={selected}
      style={{
        backgroundColor: background,
        borderRadius: 26,
        minHeight: large ? 52 : 44,
        paddingHorizontal: kind === "plain" ? 8 : 16,
        flexDirection: "row",
        gap: 7,
        ...style,
      }}
    >
      {loading ? (
        <ActivityIndicator size="small" color={color} />
      ) : (
        Icon && <Icon size={large ? 19 : 17} color={color} />
      )}
      <T
        weight="semi"
        size={large ? 16 : 14}
        color={color}
        style={{ textAlign: "center", flexShrink: 1 }}
      >
        {text}
      </T>
    </Button>
  );
}

export function IconButton({
  label,
  icon: Icon,
  press,
  bare = false,
}: {
  label: string;
  icon: LucideIcon;
  press: () => void;
  bare?: boolean;
}) {
  const c = useTheme();
  return (
    <Button
      label={label}
      press={press}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: bare ? undefined : c.panel,
      }}
    >
      <Icon size={20} color={bare ? c.sub : c.ink} />
    </Button>
  );
}

export function Card({ children, style }: Props) {
  const c = useTheme();
  return (
    <View
      style={{
        backgroundColor: c.panel,
        borderRadius: c.radius,
        padding: 16,
        ...style,
      }}
    >
      {children}
    </View>
  );
}

export function Segmented<V extends string | number>({
  options,
  value,
  change,
  role,
  track,
}: {
  options: readonly { value: V; text: string; label?: string }[];
  value: V;
  change: (value: V) => void;
  role: "tab" | "radio";
  track?: string;
}) {
  const c = useTheme();
  return (
    <View
      accessibilityRole={role === "tab" ? "tablist" : "radiogroup"}
      style={{
        flexDirection: "row",
        backgroundColor: track ?? c.panel,
        borderRadius: 25,
        padding: 3,
      }}
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole={role}
            accessibilityLabel={o.label ?? o.text}
            accessibilityState={
              role === "tab" ? { selected } : { checked: selected }
            }
            onPress={() => change(o.value)}
            style={{
              flex: 1,
              minHeight: 44,
              paddingHorizontal: 4,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 22,
              backgroundColor: selected ? c.line : undefined,
            }}
          >
            <T
              weight="semi"
              size={13}
              color={selected ? c.ink : c.sub}
              style={{ textAlign: "center" }}
            >
              {o.text}
            </T>
          </Pressable>
        );
      })}
    </View>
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
    <View accessible style={{ flex: 1, gap: 2 }}>
      <T color={c.sub} size={12}>
        {label}
      </T>
      <T display fit size={width / fontScale < 360 ? 21 : 25} color={color}>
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
