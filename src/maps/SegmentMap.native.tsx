import { useAppearance } from "../ui/Appearance";
import { mapAvailable } from "../settings/preferences";
import { useMemo, useState, useCallback } from "react";
import { View } from "react-native";
import { useNetInfo } from "@react-native-community/netinfo";
import { sectionPoints } from "../engine/analysis";
import { Geographic } from "./Geographic.native";
import type { SegmentMapProps } from "./SegmentMap";

const stationary = () => {};
export function SegmentMap({ run, span, focus, children }: SegmentMapProps) {
  const network = useNetInfo();
  const [failed, fail] = useState(false);
  const unavailable = useCallback(() => fail(true), []);
  const selected = useMemo(() => sectionPoints(run, span), [run, span]);
  const section = useMemo(
    () => focus && sectionPoints(run, focus),
    [run, focus],
  );
  const { prefs } = useAppearance();
  if (!mapAvailable(prefs, network, failed)) return <>{children}</>;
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
