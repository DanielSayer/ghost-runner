import { useState } from "react";
import { ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Plus } from "lucide-react-native";
import { router } from "expo-router";
import { useLibrary, useSessionSegments } from "../../library/session";
import { Action, Card, Row, T, useTheme } from "../../ui/theme";
import { SettingsButton, useScreenLayout } from "../../ui/ScreenHeader";
import { segmentKey, Segment } from "../../segments/model";
import { SegmentRow } from "../../segments/SegmentRow";

function Missing({ item }: { item: Segment }) {
  const segments = useSessionSegments();
  const [confirm, set] = useState(false);
  const [failed, fail] = useState(false);
  const c = useTheme();
  return (
    <Card style={{ gap: 8 }}>
      <T weight="semi">{item.name}</T>
      <T color={c.sub}>Re-import the original run to restore this segment.</T>
      {failed && <T color={c.warning}>Couldn’t save changes.</T>}
      {confirm ? (
        <Row>
          <Action label="Cancel" press={() => set(false)} />
          <Action
            kind="danger"
            label="Confirm removal"
            press={async () => fail(!(await segments.write(item, true)))}
          />
        </Row>
      ) : (
        <Action label="Remove segment" press={() => set(true)} />
      )}
    </Card>
  );
}
export default function Segments() {
  const { runs, failed, busy, retry } = useLibrary();
  const segments = useSessionSegments();
  const { saved, results, error } = segments;
  const [limit, more] = useState(10);
  const c = useTheme();
  const layout = useScreenLayout();
  const mine = new Set(saved?.map(segmentKey));
  const discovered = results?.filter((r) => !mine.has(segmentKey(r.route)));
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ ...layout, gap: 12 }}>
        <Row style={{ gap: 8, marginBottom: 8 }}>
          <T display size={26} style={{ flex: 1 }}>
            Segments
          </T>
          {!!runs.length && (
            <Action
              icon={Plus}
              label="New segment"
              text="New"
              disabled={!saved || busy}
              press={() => segments.create()}
            />
          )}
          <SettingsButton />
        </Row>
        {failed || error ? (
          <Card style={{ gap: 12 }}>
            <T>Couldn’t load {failed ? "runs" : "segments"}.</T>
            <Action label="Retry" press={failed ? retry : segments.retry} />
          </Card>
        ) : busy || !results ? (
          <T color={c.sub}>Checking saved runs…</T>
        ) : !runs.length && !saved?.length ? (
          <Card style={{ gap: 14 }}>
            <T>Import a run to find repeated loops or mark your own stretch.</T>
            <Action
              kind="primary"
              label="Import runs"
              press={() => router.push("/import")}
            />
          </Card>
        ) : (
          <>
            <T display size={19}>
              My segments
            </T>
            {!saved?.length && (
              <T color={c.sub}>
                Save a discovery or mark a stretch on any run.
              </T>
            )}
            {saved?.map((s) => {
              const match = results.find(
                (r) => segmentKey(r.route) === segmentKey(s),
              );
              return match ? (
                <SegmentRow key={segmentKey(s)} result={match} />
              ) : (
                <Missing key={segmentKey(s)} item={s} />
              );
            })}
            <T display size={19} style={{ marginTop: 12 }}>
              Discovered
            </T>
            {segments.scanning ? (
              <T color={c.sub}>Looking for loops and shared paths…</T>
            ) : (
              !discovered?.length && (
                <T color={c.sub}>
                  Repeated loops and shared paths will appear here as you import
                  runs.
                </T>
              )
            )}
            {discovered?.slice(0, limit).map((r) => (
              <SegmentRow key={segmentKey(r.route)} result={r} />
            ))}
            {discovered && discovered.length > limit && (
              <Action
                label="Show more discoveries"
                press={() => more(limit + 10)}
              />
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
