import { router, useFocusEffect } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { type ReactNode } from "react";
import { View, useWindowDimensions, type ViewStyle } from "react-native";
import { IconButton, Row, T, useTheme } from "./theme";

const maxWidth = 540;
const horizontalPadding = (width: number) => (width < 360 ? 12 : 16);

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

export function useScreenLayout(): ViewStyle {
  const { width } = useWindowDimensions();
  return {
    width: "100%",
    maxWidth,
    alignSelf: "center",
    paddingHorizontal: horizontalPadding(width),
    paddingTop: 12,
    paddingBottom: 32,
  };
}

/** The width inside useScreenLayout's padding. */
export function useContentWidth() {
  const { width } = useWindowDimensions();
  return Math.min(width, maxWidth) - 2 * horizontalPadding(width);
}

// A deletion can invalidate both a summary and its underlying course.
// Pop each only when focused, preserving the originating tab and filters.
export function ReturnToLibrary() {
  useFocusEffect(goBack);
  return null;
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
        press={onBack ?? goBack}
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
