import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

const { AndroidHaptics, NotificationFeedbackType } = Haptics;
const android = Platform.OS === "android";
const play = (effect: () => Promise<void>) => {
  // Feedback is optional. Never let a missing motor interrupt an action.
  if (Platform.OS !== "web") void effect().catch(() => {});
};

/** A new option, or a scrub crossing a split. */
export const tick = () =>
  play(() =>
    android
      ? Haptics.performAndroidHapticsAsync(AndroidHaptics.Segment_Tick)
      : Haptics.selectionAsync(),
  );
/** Something was saved, imported or deleted. */
export const confirm = () =>
  play(() =>
    android
      ? Haptics.performAndroidHapticsAsync(AndroidHaptics.Confirm)
      : Haptics.notificationAsync(NotificationFeedbackType.Success),
  );
