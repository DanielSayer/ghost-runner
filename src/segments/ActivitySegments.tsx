import { View } from "react-native";
import { useState } from "react";
import type { Run } from "../engine/recording";
import { useSessionSegments } from "../library/session";
import { Action, Row, T, useTheme } from "../ui/theme";
import { segmentKey } from "./model";
import { SegmentRow } from "./SegmentRow";

export function ActivitySegments({ run }: { run: Run }) {
  const segments = useSessionSegments();
  const c = useTheme();
  const [all, expand] = useState(false);
  const results =
    segments.results?.filter((r) => r.efforts.some((e) => e.source === run)) ??
    [];
  return (
    <View style={{ gap: 10 }}>
      <Row>
        <T display size={19}>
          Segments
        </T>
        <Action
          kind="plain"
          label="Create segment"
          disabled={!segments.saved}
          press={() => segments.create(run)}
        />
      </Row>
      {segments.scanning && (
        <T size={13} color={c.sub}>
          Checking for shared stretches…
        </T>
      )}
      {segments.error && (
        <T color={c.warning}>Open Segments to reload your library.</T>
      )}
      {(all ? results : results.slice(0, 3)).map((r) => (
        <SegmentRow key={segmentKey(r.route)} result={r} run={run} />
      ))}
      {results.length > 3 && (
        <Action
          label={
            all ? "Show fewer" : "Show all " + results.length + " segments"
          }
          press={() => expand(!all)}
        />
      )}
    </View>
  );
}
