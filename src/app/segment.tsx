import { router } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLibrary, useSessionSegments } from "../library/session";
import {
  Action,
  Card,
  Loading,
  Row,
  Segmented,
  T,
  useTheme,
} from "../ui/theme";
import { ScreenHeader, useScreenLayout } from "../ui/ScreenHeader";
import {
  formatSegmentDistance,
  segmentKey,
  Route,
  windows,
  isLoop,
  Result,
} from "../segments/model";
import { Preview } from "../segments/SegmentEditor";
import { EffortRace } from "../segments/EffortRace";
import { SegmentInsights } from "../segments/SegmentInsights";
import { count } from "../library/runLabel";
import { useUnits } from "../ui/Appearance";

function Manage({
  route,
  saved,
  close,
}: {
  route: Route;
  saved: boolean;
  close: () => void;
}) {
  const segments = useSessionSegments();
  const c = useTheme();
  const [name, rename] = useState(route.name);
  const [failed, fail] = useState(false);
  const [confirm, ask] = useState(false);
  async function change(remove = false) {
    if (
      !(await segments.write(
        { ...route, name: remove ? route.name : name },
        remove,
      ))
    ) {
      fail(true);
      return;
    }
    if (remove) router.back();
    else close();
  }
  return (
    <Card style={{ gap: 12 }}>
      {confirm ? (
        <T>
          Remove this saved segment? Runs stay in your library. A repeated route
          may still appear under Discovered.
        </T>
      ) : (
        <>
          <T weight="semi">Segment name</T>
          <TextInput
            value={name}
            accessibilityLabel="Segment name"
            onChangeText={rename}
            maxLength={60}
            selectTextOnFocus
            style={{
              fontFamily: c.body,
              fontSize: 16,
              padding: 12,
              minHeight: 48,
              borderRadius: 12,
              backgroundColor: c.bg,
              color: c.ink,
            }}
          />
          {saved && (
            <Action
              label="Remove segment"
              kind="plain"
              disabled={segments.writing}
              press={() => ask(true)}
            />
          )}
        </>
      )}
      {failed && <T color={c.warning}>Couldn’t save changes. Try again.</T>}
      <Row>
        <Action label="Cancel" disabled={segments.writing} press={close} />
        <Action
          label={confirm ? "Confirm removal" : "Save name"}
          kind={confirm ? "danger" : "primary"}
          disabled={segments.writing || (!confirm && !name.trim())}
          press={() => void change(confirm)}
        />
      </Row>
    </Card>
  );
}
export default function SegmentDetail() {
  const u = useUnits();
  const { busy } = useLibrary();
  const segments = useSessionSegments();
  const { results, current, focus } = segments;
  const layout = useScreenLayout();

  const [editing, manage] = useState(false);
  const [map, show] = useState(false);
  const result =
    results?.find((r) => segmentKey(r.route) === current) ?? segments.preview;
  const saved = !!segments.saved?.some((s) => segmentKey(s) === current);
  if (!result && (segments.scanning || busy) && !segments.error)
    return <Loading />;
  if (!result)
    return (
      <SafeAreaView style={layout}>
        <ScreenHeader title="Segment unavailable" />
      </SafeAreaView>
    );
  const { route, efforts } = result;
  const subtitle = [
    u.unit === "mi"
      ? u.distance(route.to - route.from)
      : formatSegmentDistance(route.to - route.from),
    count(efforts.length, "effort"),
    count(new Set(efforts.map((e) => e.source)).size, "run"),
  ].join(" · ");
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ ...layout, gap: 14 }}
        keyboardShouldPersistTaps="handled"
      >
        <ScreenHeader
          title={route.name}
          subtitle={subtitle}
          action={
            !editing && (
              <Action
                label={saved ? "Manage segment" : "Save segment"}
                text={saved ? "Manage" : "Save"}
                press={() => manage(true)}
              />
            )
          }
        />
        {editing && (
          <Manage route={route} saved={saved} close={() => manage(false)} />
        )}
        <View style={{ gap: 4 }}>
          <Preview
            run={route.source}
            span={route}
            focus={map ? undefined : route}
          />
          <Action
            kind="plain"
            label={map ? "Zoom to segment" : "Show whole route"}
            press={() => show(!map)}
          />
        </View>
        <Comparison key={current} result={result} focus={focus} />
      </ScrollView>
    </SafeAreaView>
  );
}

function Comparison({
  result,
  focus,
}: {
  result: Result;
  focus?: import("../engine/recording").Run;
}) {
  const [tab, change] = useState("efforts");
  const [count, setCount] = useState(1);
  const items = useMemo(
    () => windows(result.efforts, count),
    [result.efforts, count],
  );
  const more = useMemo(
    () => isLoop(result.route) && windows(result.efforts, count + 1).length > 0,
    [result, count],
  );
  const c = useTheme();
  return (
    <View style={{ gap: 10 }}>
      {(more || count > 1) && (
        <Row style={{ gap: 10 }}>
          <T weight="semi" style={{ flex: 1 }}>
            Laps per effort
          </T>
          <Action
            label="Fewer laps"
            text="−"
            disabled={count === 1}
            press={() => setCount(count - 1)}
          />
          <T display size={19}>
            {count}
          </T>
          <Action
            label="More laps"
            text="+"
            disabled={!more}
            press={() => setCount(count + 1)}
          />
        </Row>
      )}
      {count > 1 && (
        <T color={c.sub} size={13}>
          Consecutive laps include time spent stopped.
        </T>
      )}

      <Segmented
        role="tab"
        value={tab}
        change={change}
        options={[
          { value: "efforts", text: "Efforts" },
          { value: "insights", text: "Insights" },
        ]}
      />
      <View style={{ display: tab === "efforts" ? "flex" : "none" }}>
        <EffortRace
          key={count}
          title={result.route.name}
          items={items}
          focus={focus}
        />
      </View>
      {tab === "insights" && (
        <SegmentInsights key={count} efforts={items} laps={count} />
      )}
    </View>
  );
}
