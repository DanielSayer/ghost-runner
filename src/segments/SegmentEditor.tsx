import { useUnits } from "../ui/Appearance";
import { useMemo, useRef, useState } from "react";
import {
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import Slider from "@react-native-community/slider";
import { ChevronDown, ZoomIn, ZoomOut } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, {
  Circle,
  G,
  Path,
  Polyline,
  Rect,
  Text as Label,
} from "react-native-svg";
import type { Point, Run } from "../engine/recording";
import { identity } from "../engine/recording";
import { date, runLabel } from "../library/runLabel";
import { Terrain } from "../maps/Course";
import { fit } from "../maps/fit";
import { SegmentMap } from "../maps/SegmentMap";
import { RouteThumb } from "../maps/RouteThumb";
import { ScreenHeader, useScreenLayout } from "../ui/ScreenHeader";
import {
  Action,
  Button,
  Card,
  IconButton,
  Row,
  T,
  useTheme,
} from "../ui/theme";
import {
  initialSpan,
  minimumSpan,
  moveBoundary,
  readDraft,
  slice,
  spanName,
  spanSummary,
  toDraft,
  trace,
  usable,
  type Span,
} from "./editorSpan";

type Save = (run: Run, span: Span, name: string) => Promise<boolean>;

export function SegmentEditor({
  runs,
  initial,
  save,
  close,
}: {
  runs: Run[];
  initial?: Run;
  save: Save;
  close: () => void;
}) {
  const c = useTheme();
  const choices = useMemo(
    () => runs.filter(usable).sort((a, b) => b.start - a.start),
    [runs],
  );
  const [picked, pick] = useState<Run>();
  const [choosing, choose] = useState(false);
  const [name, setName] = useState<string>();
  const run =
    picked ??
    (initial && usable(initial)
      ? initial
      : choices.length === 1
        ? choices[0]
        : undefined);
  if (!run) return <RunPicker runs={choices} pick={pick} close={close} />;
  return (
    <>
      <Details
        key={identity(run)}
        run={run}
        name={name}
        setName={setName}
        change={
          !initial && choices.length > 1
            ? () => {
                Keyboard.dismiss();
                choose(true);
              }
            : undefined
        }
        save={save}
        close={close}
      />
      {choosing && (
        <Modal animationType="slide" onRequestClose={() => choose(false)}>
          <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
            <RunPicker
              runs={choices}
              pick={(next) => {
                pick(next);
                choose(false);
              }}
              close={() => choose(false)}
            />
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}

function RunPicker({
  runs,
  pick,
  close,
}: {
  runs: Run[];
  pick: (run: Run) => void;
  close: () => void;
}) {
  const layout = useScreenLayout();
  const c = useTheme();
  return (
    <FlatList
      data={runs}
      keyExtractor={identity}
      initialNumToRender={10}
      contentContainerStyle={{ ...layout, gap: 8 }}
      ListHeaderComponent={
        <View style={{ paddingBottom: 8 }}>
          <ScreenHeader title="Choose a run" onBack={close} />
        </View>
      }
      ListEmptyComponent={
        <T color={c.sub}>
          Import a run of at least {minimumSpan} m to create a segment.
        </T>
      }
      renderItem={({ item }) => (
        <SourceRow run={item} press={() => pick(item)} />
      )}
    />
  );
}

function SourceRow({
  run,
  press,
  change = false,
}: {
  run: Run;
  press?: () => void;
  change?: boolean;
}) {
  const u = useUnits();
  const c = useTheme();
  const title = runLabel(run);
  const detail =
    (title === date(run) ? "" : date(run) + " · ") + u.distance(run.distance);
  const style = {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-start",
    gap: 12,
    padding: 8,
    paddingRight: 14,
    backgroundColor: c.panel,
    borderRadius: 18,
  } as const;
  const content = (
    <>
      <RouteThumb run={run} />
      <View style={{ flex: 1, gap: 2 }}>
        <T weight="semi" size={15} fit>
          {title}
        </T>
        <T color={c.sub} size={13}>
          {detail}
        </T>
      </View>
      {change && <ChevronDown color={c.sub} size={18} />}
    </>
  );
  return press ? (
    <Button
      label={`${change ? "Change run, " : ""}${title}, ${detail}`}
      press={press}
      style={style}
    >
      {content}
    </Button>
  ) : (
    <View accessible style={style}>
      {content}
    </View>
  );
}

function Details({
  run,
  name,
  setName,
  change,
  save,
  close,
}: {
  run: Run;
  name?: string;
  setName: (name: string) => void;
  change?: () => void;
  save: Save;
  close: () => void;
}) {
  const layout = useScreenLayout();
  const u = useUnits();
  const c = useTheme();
  const { distance } = run;
  const [span, setSpan] = useState(() => initialSpan(distance));
  const [draft, setDraft] = useState(() => toDraft(span));
  // The span when a slider was grabbed, so dragging back undoes any push.
  const [drag, setDrag] = useState<{ key: keyof Span; base: Span }>();
  const [zoomed, zoom] = useState(false);
  const [saving, setSaving] = useState(false);
  const submitted = useRef(false);
  const [failed, fail] = useState(false);
  const { error } = readDraft(distance, draft);
  const summary = useMemo(
    () => spanSummary(run, span, u.paceScale),
    [run, span, u.paceScale],
  );
  const suggested = u.unit === "km" ? spanName(span) : u.range(span);

  function show(next: Span) {
    setSpan(next);
    setDraft(toDraft(next));
  }
  function slide(key: keyof Span, metres: number) {
    const base = drag?.key === key ? drag.base : span;
    if (drag?.key !== key) setDrag({ key, base });
    show(moveBoundary(distance, base, key, metres));
  }
  function type(key: keyof Span, text: string) {
    const next = { ...draft, [key]: text };
    setDraft(next);
    setDrag(undefined);
    const read = readDraft(distance, next);
    if (read.span) setSpan(read.span);
  }
  async function submit() {
    if (submitted.current || error) return;
    submitted.current = true;
    Keyboard.dismiss();
    setSaving(true);
    fail(false);
    const saved = await save(run, span, name?.trim() || suggested).catch(
      () => false,
    );
    // Stay locked after success while the parent navigates away.
    if (saved) return;
    submitted.current = false;
    setSaving(false);
    fail(true);
  }
  const boundary = (key: keyof Span) => (
    <Boundary
      title={key === "from" ? "Start" : "End"}
      color={key === "from" ? c.you : c.ink}
      text={draft[key]}
      value={span[key]}
      minimum={key === "from" ? 0 : minimumSpan}
      maximum={key === "from" ? Math.floor(distance - minimumSpan) : distance}
      locked={saving}
      type={(text) => type(key, text)}
      slide={(metres) => slide(key, metres)}
      release={() => setDrag(undefined)}
      step={(metres) => {
        setDrag(undefined);
        show(moveBoundary(distance, span, key, span[key] + metres));
      }}
    />
  );
  return (
    <KeyboardAvoidingView
      // iOS scrolls the focused field itself; Android no longer resizes.
      behavior={Platform.OS === "android" ? "padding" : undefined}
      style={{ flex: 1 }}
    >
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ ...layout, gap: 14 }}
      >
        <ScreenHeader
          title="New segment"
          onBack={() => {
            if (!submitted.current) close();
          }}
        />
        <SourceRow
          run={run}
          press={saving ? undefined : change}
          change={!!change}
        />
        <Card style={{ padding: 12, gap: 8 }}>
          <Preview
            run={run}
            span={span}
            focus={zoomed ? (drag?.base ?? span) : undefined}
          />
          <Row style={{ gap: 8, paddingLeft: 4 }}>
            <View accessible style={{ flex: 1 }}>
              <T display size={20}>
                {summary.length}
              </T>
              <T color={c.sub} size={13}>
                {summary.pace}
              </T>
            </View>
            <IconButton
              bare
              label={zoomed ? "Show whole route" : "Zoom to segment"}
              icon={zoomed ? ZoomOut : ZoomIn}
              press={() => zoom(!zoomed)}
            />
          </Row>
          {boundary("from")}
          {boundary("to")}
          {!!error && (
            <View accessibilityLiveRegion="polite">
              <T color={c.warning} size={13}>
                {error}
              </T>
            </View>
          )}
        </Card>
        <View style={{ gap: 6 }}>
          <T color={c.sub} size={13}>
            Name
          </T>
          <TextInput
            keyboardAppearance={c.dark ? "dark" : "light"}
            selectionColor={c.you}
            accessibilityLabel="Segment name"
            value={name ?? suggested}
            placeholder={suggested}
            placeholderTextColor={c.sub}
            editable={!saving}
            onChangeText={setName}
            maxLength={60}
            selectTextOnFocus
            returnKeyType="done"
            style={{
              backgroundColor: c.panel,
              color: c.ink,
              borderRadius: 14,
              fontFamily: c.body,
              fontSize: 16,
              padding: 14,
              minHeight: 50,
            }}
          />
        </View>
        {failed && (
          <View accessibilityLiveRegion="polite">
            <T color={c.warning}>
              Couldn’t save the segment. Check device storage and try again.
            </T>
          </View>
        )}
        <Action
          kind="primary"
          label="Save segment"
          text={saving ? "Saving…" : "Save segment"}
          loading={saving}
          disabled={saving || !!error}
          press={() => void submit()}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Boundary({
  title,
  color,
  text,
  value,
  minimum,
  maximum,
  locked,
  type,
  slide,
  release,
  step,
}: {
  title: string;
  color: string;
  text: string;
  value: number;
  minimum: number;
  maximum: number;
  locked: boolean;
  type: (text: string) => void;
  slide: (metres: number) => void;
  release: () => void;
  step: (metres: number) => void;
}) {
  const c = useTheme();
  const name = title.toLowerCase();
  return (
    <View>
      <Row style={{ gap: 8, flexWrap: "wrap" }}>
        <Row style={{ gap: 7, paddingLeft: 4 }}>
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: color,
            }}
          />
          <T weight="semi">{title} (m)</T>
        </Row>
        <Row style={{ gap: 6 }}>
          <Action
            label={`Move ${name} back 10 metres`}
            text="−10"
            disabled={locked || value <= minimum}
            press={() => step(-10)}
            style={{ paddingHorizontal: 12 }}
          />
          <TextInput
            keyboardAppearance={c.dark ? "dark" : "light"}
            selectionColor={c.you}
            accessibilityLabel={`${title} metres`}
            keyboardType="number-pad"
            returnKeyType="done"
            selectTextOnFocus
            maxLength={6}
            editable={!locked}
            value={text}
            onChangeText={type}
            style={{
              color: c.ink,
              backgroundColor: c.bg,
              borderRadius: 14,
              fontFamily: c.bold,
              fontSize: 16,
              fontVariant: ["tabular-nums"],
              textAlign: "center",
              width: 84,
              minHeight: 44,
              paddingHorizontal: 6,
              paddingVertical: 8,
            }}
          />
          <Action
            label={`Move ${name} forward 10 metres`}
            text="+10"
            disabled={locked || value >= maximum}
            press={() => step(10)}
            style={{ paddingHorizontal: 12 }}
          />
        </Row>
      </Row>
      <Slider
        accessibilityLabel={`Segment ${name}`}
        disabled={locked || maximum - minimum < 1}
        minimumValue={minimum}
        maximumValue={Math.max(minimum + 1, maximum)}
        step={1}
        value={value}
        onValueChange={slide}
        onSlidingComplete={release}
        minimumTrackTintColor={color}
        maximumTrackTintColor={c.sub}
        thumbTintColor={color}
        style={{ height: 44 }}
      />
    </View>
  );
}

export function Preview(props: { run: Run; span: Span; focus?: Span }) {
  return (
    <SegmentMap {...props}>
      <Diagram {...props} />
    </SegmentMap>
  );
}

function Diagram({ run, span, focus }: { run: Run; span: Span; focus?: Span }) {
  const c = useTheme();
  const from = focus?.from,
    to = focus?.to;
  const { points, xy, route } = useMemo(() => {
    const window =
      from === undefined || to === undefined ? undefined : { from, to };
    const points = trace(run.points, 1200, window);
    const xy = fit(
      window ? slice(run, points, window) : run.points,
      360,
      232,
      37,
      39,
    );
    return { points, xy, route: line(points, xy) };
  }, [run, from, to]);
  const segment = slice(run, points, span);
  const highlight = line(segment, xy);
  const marker = (p: Point, name: string, color: string, above: boolean) => {
    const [x, y] = xy(p),
      dy = above ? -34 : 14;
    return (
      <G x={x} y={y}>
        <Path
          d={above ? "M-5 -15 L0 -6 L5 -15Z" : "M-5 15 L0 6 L5 15Z"}
          fill={color}
        />
        <Circle r={6} fill={color} stroke={c.bg} strokeWidth={2} />
        <Rect x={-21} y={dy} width={42} height={20} rx={10} fill={color} />
        <Label
          x={0}
          y={dy + 14}
          fontFamily={c.semi}
          fontSize={11}
          textAnchor="middle"
          fill={color === c.ink ? c.bg : c.onAccent}
        >
          {name}
        </Label>
      </G>
    );
  };
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Route with ${Math.round(span.from)} to ${Math.round(span.to)} metres highlighted`}
      style={{ aspectRatio: 360 / 232, borderRadius: 14, overflow: "hidden" }}
    >
      <Svg width="100%" height="100%" viewBox="0 0 360 232">
        <Terrain />
        <Polyline
          points={route}
          fill="none"
          stroke={c.sub}
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
        <Polyline
          points={highlight}
          fill="none"
          stroke={c.bg}
          strokeWidth={9}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <Polyline
          points={highlight}
          fill="none"
          stroke={c.you}
          strokeWidth={5}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {marker(segment[segment.length - 1], "End", c.ink, false)}
        {marker(segment[0], "Start", c.you, true)}
      </Svg>
    </View>
  );
}

const line = (points: Point[], xy: ReturnType<typeof fit>) =>
  points
    .map((p) =>
      xy(p)
        .map((v) => v.toFixed(1))
        .join(","),
    )
    .join(" ");
