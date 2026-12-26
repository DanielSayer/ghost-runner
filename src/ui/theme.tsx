import { createContext, useContext, useEffect } from "react";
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
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { tick } from "./haptics";
import { useWidth } from "./useWidth";
import { settle, standard, usePress } from "./motion";
import { palettes, tint, type Palette } from "./palettes";
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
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
  const feedback = usePress(disabled);
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      disabled={disabled}
      onPress={press}
      onPressIn={feedback.onPressIn}
      onPressOut={feedback.onPressOut}
      style={[
        {
          minHeight: 44,
          minWidth: 44,
          alignItems: "center",
          justifyContent: "center",
        },
        style,
        feedback.style,
      ]}
    >
      {children}
    </AnimatedPressable>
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
      // FlatList can wrap an empty component's style in an array.
      style={[
        { backgroundColor: c.panel, borderRadius: c.radius, padding: 16 },
        style,
      ]}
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
  const { width, onLayout } = useWidth();
  const index = options.findIndex((o) => o.value === value);
  const step = (width - 6) / options.length;
  const position = useSharedValue(index);
  useEffect(() => {
    position.set(withTiming(index, { duration: standard, easing: settle }));
  }, [index, position]);
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateX: position.get() * step }],
  }));
  return (
    <View
      onLayout={onLayout}
      accessibilityRole={role === "tab" ? "tablist" : "radiogroup"}
      style={{
        flexDirection: "row",
        backgroundColor: track ?? c.panel,
        borderRadius: 25,
        padding: 3,
      }}
    >
      {width > 0 && index >= 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: "absolute",
              left: 3,
              top: 3,
              bottom: 3,
              width: step,
              borderRadius: 22,
              backgroundColor: c.line,
            },
            slide,
          ]}
        />
      )}
      {options.map((o, i) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole={role}
            aria-checked={role === "radio" ? selected : undefined}
            accessibilityLabel={o.label ?? o.text}
            accessibilityState={
              role === "tab" ? { selected } : { checked: selected }
            }
            onPress={() => {
              if (!selected) tick();
              // Start moving before the new content takes over the JS thread.
              position.set(
                withTiming(i, { duration: standard, easing: settle }),
              );
              requestAnimationFrame(() => change(o.value));
            }}
            style={{
              flex: 1,
              minHeight: 44,
              paddingHorizontal: 4,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 22,
              // The sliding thumb takes over once the track is measured.
              backgroundColor: selected && !width ? c.line : undefined,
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
  // Short waits should not flash a spinner.
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: c.bg,
      }}
    >
      <Animated.View entering={FadeIn.delay(150).duration(standard)}>
        <ActivityIndicator color={c.you} />
      </Animated.View>
    </View>
  );
}
