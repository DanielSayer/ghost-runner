import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLibrary, useSessionSegments } from "../library/session";
import { SegmentEditor } from "../segments/SegmentEditor";

export default function NewSegment() {
  const { runs } = useLibrary();
  const segments = useSessionSegments();
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <SegmentEditor
        runs={runs}
        initial={segments.initial}
        save={segments.save}
        close={() => router.back()}
      />
    </SafeAreaView>
  );
}
