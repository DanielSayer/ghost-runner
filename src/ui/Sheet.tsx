import {
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { settle } from "./motion";
import { useTheme } from "./theme";

const enterTime = 300;
const leaveTime = 200;

export type Dismiss = (then?: () => void) => void;

/**
 * Mount to open. The backdrop fades while the panel slides, and dragging the
 * header down dismisses it. Use `dismiss` instead of unmounting, so the panel
 * can leave first. It runs `then` after `close`.
 */
export function Sheet({
  close,
  locked = false,
  canDismiss,
  header,
  children,
}: {
  close: () => void;
  /** Ignore the backdrop, Back and dragging while work is in progress. */
  locked?: boolean;
  /** Let editors check for unsaved changes on Back, drag and backdrop. */
  canDismiss?: () => boolean;
  header: (dismiss: Dismiss) => ReactNode;
  children: (dismiss: Dismiss) => ReactNode;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { height: screen } = useWindowDimensions();
  const reduced = useReducedMotion();
  const panel = useSharedValue(0);
  const offset = useSharedValue(screen);
  const [leaving, leave] = useState<{ then?: () => void }>();
  const dismiss: Dismiss = (then) => leave((current) => current ?? { then });
  const request = () => {
    if (!locked && (!canDismiss || canDismiss())) dismiss();
  };
  const finish = useEffectEvent(() => {
    close();
    leaving?.then?.();
  });
  // A timer closes the modal even if the animation is interrupted.
  useEffect(() => {
    if (!leaving) return;
    if (!reduced)
      offset.set(
        withTiming(panel.get() || screen, {
          duration: leaveTime,
          easing: settle,
        }),
      );
    const timer = setTimeout(finish, reduced ? 0 : leaveTime);
    return () => clearTimeout(timer);
  }, [leaving, offset, panel, reduced, screen]);

  const still = locked || !!leaving;
  const pan = useMemo(() => {
    const settleBack = () =>
      offset.set(withTiming(0, { duration: leaveTime, easing: settle }));
    return PanResponder.create({
      // Claim bare header touches. Buttons inside keep theirs until dragged.
      onStartShouldSetPanResponder: () => !still,
      onMoveShouldSetPanResponder: (_, g) =>
        !still && g.dy > 8 && g.dy > Math.abs(g.dx),
      onPanResponderMove: (_, g) => offset.set(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        const swipe = g.dy > 90 || (g.dy > 16 && g.vy > 0.5);
        if (swipe && (!canDismiss || canDismiss())) leave({});
        else settleBack();
      },
      onPanResponderTerminate: settleBack,
    });
  }, [offset, still, canDismiss]);

  const backdrop = useAnimatedStyle(() => ({
    opacity: panel.get()
      ? 0.72 * Math.max(0, 1 - offset.get() / panel.get())
      : 0,
  }));
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateY: offset.get() }],
  }));

  return (
    <Modal
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType={reduced ? "fade" : "none"}
      onRequestClose={request}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1, justifyContent: "flex-end", alignItems: "center" }}
      >
        <Animated.View
          style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }, backdrop]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss"
            style={{ flex: 1 }}
            onPress={request}
          />
        </Animated.View>
        <Animated.View
          onLayout={(e) => {
            const { height } = e.nativeEvent.layout;
            const first = !panel.get();
            panel.set(height);
            if (!first) return;
            // Start just out of view so short and tall sheets feel alike.
            offset.set(reduced ? 0 : height);
            if (!reduced)
              offset.set(
                withTiming(0, { duration: enterTime, easing: settle }),
              );
          }}
          style={[
            {
              width: "100%",
              maxWidth: 540,
              maxHeight: screen - insets.top - 8,
              flexShrink: 1,
              backgroundColor: c.panel,
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
            },
            slide,
          ]}
        >
          <View
            {...pan.panHandlers}
            style={{ paddingTop: 10, paddingHorizontal: 20 }}
          >
            <View
              style={{
                width: 36,
                height: 4,
                alignSelf: "center",
                borderRadius: 4,
                backgroundColor: c.sub,
                opacity: 0.5,
                marginBottom: 6,
              }}
            />
            {header(dismiss)}
          </View>
          {children(dismiss)}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
