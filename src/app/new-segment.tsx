import { router } from "expo-router";
import { Screen } from "../ui/Screen";
import { useLibrary, useSessionSegments } from "../library/session";
import { SegmentEditor } from "../segments/SegmentEditor";

export default function NewSegment() {
  const { routes: runs } = useLibrary();
  const segments = useSessionSegments();
  return (
    <Screen>
      <SegmentEditor
        runs={runs}
        initial={segments.initial}
        save={segments.save}
        close={() => router.back()}
      />
    </Screen>
  );
}
