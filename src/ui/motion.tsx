import { ChevronDown } from "lucide-react-native";
import { useEffect, useState, type ReactNode } from "react";
import type { ViewStyle } from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  LayoutAnimationConfig,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  ZoomIn,
} from "react-native-reanimated";

/** Starts promptly and settles softly. Matches page_settle.xml. */
export const settle = Easing.bezier(0.2, 0.7, 0.2, 1);
export const quick = 120;
export const standard = 200;

/** Shrinks slightly under the finger. Reduced motion keeps only the dimming. */
export function usePress(disabled = false) {
  const reduced = useReducedMotion();
  const pressed = useSharedValue(0);
  const style = useAnimatedStyle(() => ({
    opacity: disabled ? 0.45 : 1 - pressed.get() * 0.25,
    transform: [{ scale: reduced ? 1 : 1 - pressed.get() * 0.03 }],
  }));
  return {
    style,
    onPressIn: () => pressed.set(withTiming(1, { duration: 80 })),
    onPressOut: () =>
      pressed.set(withTiming(0, { duration: standard, easing: settle })),
  };
}

const reveal = FadeInDown.duration(standard)
  .easing(settle)
  .withInitialValues({ opacity: 0, transform: [{ translateY: -6 }] });

/** Eases in content the runner just asked for. Closing stays immediate. */
export function Reveal({
  children,
  style,
}: {
  children: ReactNode;
  style?: ViewStyle;
}) {
  return (
    <Animated.View entering={reveal} style={style}>
      {children}
    </Animated.View>
  );
}

function Settle({
  animate,
  children,
  style,
}: {
  animate: boolean;
  children: ReactNode;
  style?: ViewStyle;
}) {
  // Starts partly visible. Entering animations hide the first frame, and
  // fading from nothing reads as a flicker.
  const opacity = useSharedValue(animate ? 0.35 : 1);
  useEffect(() => {
    opacity.set(withTiming(1, { duration: standard }));
  }, [opacity]);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return <Animated.View style={[style, fade]}>{children}</Animated.View>;
}

/** Eases between views when `id` changes, but not when first shown. */
export function Swap({
  id,
  children,
  style,
}: {
  id: string;
  children: ReactNode;
  style?: ViewStyle;
}) {
  const [shown, show] = useState({ id, changed: false });
  if (shown.id !== id) show({ id, changed: true });
  return (
    <Settle key={id} animate={shown.changed || shown.id !== id} style={style}>
      {children}
    </Settle>
  );
}

const pop = ZoomIn.duration(quick)
  .easing(settle)
  .withInitialValues({ transform: [{ scale: 0.7 }] });
/** Pops a control's icon as it changes state. */
export function IconSwap({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  return (
    <LayoutAnimationConfig skipEntering>
      <Animated.View key={id} entering={pop}>
        {children}
      </Animated.View>
    </LayoutAnimationConfig>
  );
}

export function Disclosure({
  open,
  size,
  color,
}: {
  open: boolean;
  size: number;
  color: string;
}) {
  const turn = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    turn.set(withTiming(open ? 1 : 0, { duration: standard, easing: settle }));
  }, [open, turn]);
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.get() * 180}deg` }],
  }));
  return (
    <Animated.View style={style}>
      <ChevronDown size={size} color={color} />
    </Animated.View>
  );
}
