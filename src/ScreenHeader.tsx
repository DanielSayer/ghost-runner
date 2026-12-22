import { router } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import type { ReactNode } from "react";
import { View, useWindowDimensions, type ViewStyle } from "react-native";
import { Button, Row, T, useTheme } from "./theme";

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
  const { width, fontScale } = useWindowDimensions();
  return (
    <View>
      <Row style={{ gap: 8 }}>
        <Button
          label={backLabel}
          press={
            onBack ??
            (() => (router.canGoBack() ? router.back() : router.replace("/")))
          }
          style={{ marginLeft: -12 }}
        >
          <ChevronLeft size={26} color={c.you} />
        </Button>
        <T display size={width / fontScale < 360 ? 28 : 32} style={{ flex: 1 }}>
          {title}
        </T>
        {action}
      </Row>
      {subtitle ? (
        <T color={c.sub} style={{ marginLeft: 40 }}>
          {subtitle}
        </T>
      ) : null}
    </View>
  );
}
