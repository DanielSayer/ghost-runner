import { router, useFocusEffect } from "expo-router";
import { ChevronLeft, Settings } from "lucide-react-native";
import { useCallback, type ReactNode } from "react";
import { View, useWindowDimensions, type ViewStyle } from "react-native";
import { IconButton, Row, T, useTheme } from "./theme";

export function useScreenLayout(): ViewStyle {
  const { width } = useWindowDimensions();
  return {
    width: "100%",
    maxWidth: 540,
    alignSelf: "center",
    paddingHorizontal: width < 360 ? 12 : 16,
    paddingTop: 12,
    paddingBottom: 32,
  };
}

/** The width inside useScreenLayout's padding. */
export function useContentWidth() {
  const { width } = useWindowDimensions();
  return Math.min(width, 540) - (width < 360 ? 24 : 32);
}

// A deletion can invalidate both a summary and its underlying course.
// Pop each only when focused, preserving the originating tab and filters.
export function ReturnToLibrary() {
  useFocusEffect(
    useCallback(() => {
      if (router.canGoBack()) router.back();
      else router.replace("/");
    }, []),
  );
  return null;
}
export function SettingsButton() {
  return (
    <IconButton
      label="Settings"
      icon={Settings}
      press={() => router.push("/settings")}
    />
  );
}
export function ScreenHeader({
  title,
  subtitle,
  action,
  backLabel = "Back",
  onBack,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  backLabel?: string;
  onBack?: () => void;
}) {
  const c = useTheme();
  return (
    <Row style={{ gap: 12 }}>
      <IconButton
        label={backLabel}
        icon={ChevronLeft}
        press={
          onBack ??
          (() => (router.canGoBack() ? router.back() : router.replace("/")))
        }
      />
      <View style={{ flex: 1, gap: 1 }}>
        <T display size={20}>
          {title}
        </T>
        {subtitle ? (
          <T color={c.sub} size={13}>
            {subtitle}
          </T>
        ) : null}
      </View>
      {action}
    </Row>
  );
}
