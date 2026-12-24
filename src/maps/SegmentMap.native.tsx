import { useAppearance } from "../ui/Appearance";
import { streets } from "../settings/preferences";
import { useMemo, useState, useCallback } from "react";
import { View } from "react-native";
import { useNetInfo } from "@react-native-community/netinfo";
import { slice } from "../segments/editorSpan";
import { Geographic } from "./Geographic.native";
import type { SegmentMapProps } from "./SegmentMap";

const stationary = () => {};
export function SegmentMap({ run, span, focus, children }: SegmentMapProps) {
  const network = useNetInfo();
  const [failed, fail] = useState(false);
  const unavailable = useCallback(() => fail(true), []);
  const selected = useMemo(() => slice(run, run.points, span), [run, span]);
  const section = useMemo(
    () => focus && slice(run, run.points, focus),
    [run, focus],
  );
  if (
    !streets(useAppearance().prefs) ||
    failed ||
    network.isConnected === false ||
    network.isInternetReachable === false
  )
    return <>{children}</>;
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={`Route with ${Math.round(span.from)} to ${Math.round(span.to)} metres highlighted`}
      style={{ aspectRatio: 360 / 232, borderRadius: 14, overflow: "hidden" }}
    >
      <Geographic
        run={run}
        segmentPreview
        selected={selected}
        section={section}
        mode={section ? "section" : "overview"}
        manual={stationary}
        failed={unavailable}
      />
    </View>
  );
}
