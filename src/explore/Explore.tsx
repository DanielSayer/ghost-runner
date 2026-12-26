import { Layers } from "./Layers";
import { DatePicker } from "./DatePicker";
import { Timeline, Comparison, useTimeline } from "./Timeline";
import { periodAtlas, timelineAtlas, type Dates } from "./periods";
import { router, useIsFocused } from "expo-router";
import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import {
  View,
  FlatList,
  Platform,
  ScrollView,
  AccessibilityInfo,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { isRunningInExpoGo } from "expo";
import { useNetInfo } from "@react-native-community/netinfo";
import {
  CalendarDays,
  Plus,
  Minus,
  History,
  ChevronDown,
  ChevronUp,
  ChartColumn,
  X,
  Play,
  Pause,
  Layers as LayerIcon,
  Route,
  ChevronRight,
} from "lucide-react-native";
import {
  Action,
  Button,
  IconButton,
  Loading,
  Row,
  Segmented,
  T,
  useTheme,
} from "../ui/theme";
import { ScreenHeader } from "../ui/ScreenHeader";
import { useAppearance, useUnits } from "../ui/Appearance";
import { basemap, type MapStyle } from "../maps/basemap";
import { mapAvailable } from "../settings/preferences";
import {
  useLibrary,
  useSessionNavigation,
  useSessionSegments,
} from "../library/session";
import { date, runLabel, count } from "../library/runLabel";
import { identity } from "../engine/recording";
import {
  indexRuns,
  hits,
  paint,
  intersects,
  type Atlas,
  type XY,
  type Hit,
} from "./atlas";
import { useWork } from "../work/useWork";
import Surface from "./Surface";
import {
  canContinueHistory,
  extent,
  fitBox,
  type Size,
  type Viewport,
} from "./view";
import { definition } from "../segments/model";
import { resolveSaved } from "../segments/discover";
import { minimumSpan } from "../segments/editorSpan";
import { selectStretch, type Selection } from "./selection";
import type { Run } from "../engine/recording";

export default function Explore() {
  const { runs, busy } = useLibrary();
  const first = useMemo(
    () =>
      indexRuns(
        runs.length ? [runs.reduce((a, b) => (a.start > b.start ? a : b))] : [],
      ),
    [runs],
  );
  const { value: preview, failure: previewFailure } = useWork(first);
  const work = useMemo(
    () => (preview ? indexRuns(runs) : undefined),
    [runs, preview],
  );
  const { value: atlas, failure: atlasFailure } = useWork(work);
  const [size, resize] = useState<Size>();
  const current = atlas ?? preview;
  const failed = previewFailure || atlasFailure;
  return (
    <SafeAreaView style={{ flex: 1, paddingHorizontal: 14 }}>
      <View style={{ flex: 1 }} onLayout={(e) => resize(e.nativeEvent.layout)}>
        {!failed && !busy && size && current?.tracks.size ? (
          <Explorer atlas={current} indexing={!atlas} area={size} />
        ) : (
          <>
            <ScreenHeader title="Map" />
            {failed ? (
              <T>Couldn’t load routes.</T>
            ) : busy || !atlas || !size ? (
              <Loading />
            ) : (
              <View style={{ gap: 16, marginVertical: 32 }}>
                <T>Import a GPS recording to see your routes here.</T>
                <Action
                  label="Import runs"
                  press={() => router.push("/import")}
                />
              </View>
            )}
          </>
        )}
      </View>
    </SafeAreaView>
  );
}
const heat = ["#549BFF", "#27D6BC", "#FFCA54", "#FF526D"];
const lightHeat = ["#356FCD", "#007F78", "#B86B00", "#C62751"];
type Item = { open: () => void } & (
  { title: string; detail: string } | { run: Run }
);
function Explorer({
  atlas: library,
  area,
  indexing,
}: {
  atlas: Atlas;
  area: Size;
  indexing: boolean;
}) {
  const { fontScale } = useWindowDimensions();
  const narrow = area.width / fontScale < 335;
  const [reader, setReader] = useState(false);
  useEffect(() => {
    const subscription = AccessibilityInfo.addEventListener(
      "screenReaderChanged",
      setReader,
    );
    void AccessibilityInfo.isScreenReaderEnabled().then(setReader, () => {});
    return () => subscription.remove();
  }, []);
  const [dates, setDates] = useState<Dates>();
  const [choosing, choose] = useState(false);
  const [full, expand] = useState(false);
  const [header, measure] = useState(44);
  const availableHeight = area.height - header - 8;
  const listSize = { width: area.width, height: availableHeight * 0.55 };
  const size = full ? { ...area, height: availableHeight - 52 } : listSize;
  const c = useTheme(),
    u = useUnits(),
    focused = useIsFocused();
  const { groups } = useLibrary();
  const { openCourse } = useSessionNavigation();
  const segments = useSessionSegments();
  const { prefs } = useAppearance(),
    network = useNetInfo();
  const [override, setOverride] = useState<MapStyle>();
  const style = override ?? prefs.map;
  const [failed, fail] = useState(false);
  const unavailable = useCallback(() => fail(true), []);
  const native = Platform.OS !== "web" && !isRunningInExpoGo();
  const zoomButtons = !native || reader;
  const streets =
    native && mapAvailable({ ...prefs, map: style }, network, failed);
  const base = basemap(streets ? style : "Route", c);
  const offline =
    network.isConnected === false || network.isInternetReachable === false;
  const [layers, showLayers] = useState(false);
  const [frequency, setFrequency] = useState("runs");
  const [mode, setMode] = useState("Routes"),
    [tab, setTab] = useState("Runs");
  const [returnView, remember] = useState<{ view: Viewport; mode: string }>();
  const history = !!returnView;
  const filtered = useMemo(() => periodAtlas(library, dates), [library, dates]);
  const atlas = history ? timelineAtlas(filtered) : filtered;
  const { exploreSegments } = segments;
  useEffect(() => {
    if (!focused || history || tab !== "Segments") return;
    exploreSegments(true);
    return () => exploreSegments(false);
  }, [focused, history, tab, exploreSegments]);
  const [view, move] = useState<Viewport>(() =>
    fitBox(
      [...atlas.tracks].sort(([a], [b]) => b.start - a.start)[0][1].bounds,
      size,
    ),
  );
  const { width, height } = size;
  const box = useMemo(
    () => extent(view, { width, height }),
    [view, width, height],
  );
  const [selection, select] = useReducer(selectStretch, {
    mode: "browse",
  } satisfies Selection);
  const near = "near" in selection ? selection.near : undefined;
  const source = "source" in selection ? selection.source : undefined;
  const start = "start" in selection ? selection.start : undefined;
  const end = selection.mode === "stretch" ? selection.end : undefined;
  const work = useMemo(
    () =>
      (function* () {
        const scene = yield* paint(
          source
            ? {
                bounds: atlas.bounds,
                tracks: new Map([[source, atlas.tracks.get(source)!]]),
              }
            : atlas,
          box,
          view.scale * 3,
        );
        return { ...scene, dates, source, view, atlas };
      })(),
    [atlas, box, view, source, dates],
  );
  const { value, previous, failure } = useWork(work);
  const clock = useTimeline(
    atlas,
    history &&
      !source &&
      !near &&
      focused &&
      !choosing &&
      !layers &&
      !failure &&
      canContinueHistory(value ?? previous, atlas, view),
  );
  const [message, say] = useState("");
  function clear() {
    select({ type: "clear" });
    say("");
  }
  function pick(hit: Hit) {
    select({ type: "pick", hit });
    say(
      start && hit.d - start.d < minimumSpan
        ? "Choose a finish at least " + u.distance(minimumSpan) + " later."
        : "",
    );
  }
  function tap(p: XY) {
    if (end || indexing) return;
    const found = hits(
      atlas,
      p,
      Math.max(view.scale * 14, value?.step ?? 0),
      source,
    );
    const available =
      atlas.order && !source
        ? found.filter((h) => atlas.order!.get(h.run)! <= clock.through)
        : found;
    if (full && available.length) expand(false);
    if (!available.length) {
      select({ type: "near" });
      say(
        source
          ? "Tap closer to the selected route."
          : "No path here. Try zooming in.",
      );
      return;
    }
    say("");
    if (source && available.length === 1) pick(available[0]);
    else select({ type: "near", hits: available });
  }
  const rows = useMemo<Item[]>(() => {
    if (near && source)
      return near.map((h) => ({
        title: "Pass at " + u.distance(h.d),
        detail: runLabel(h.run),
        open: () => pick(h),
      }));
    if (source) return [];
    if (!near && history) return [];
    if (!near && tab === "Courses")
      return groups
        .filter((g) => g.runs.some((r) => value?.visible.has(r)))
        .map((g) => ({
          title: g.name,
          detail: count(
            g.runs.filter((r) => atlas.tracks.has(r)).length,
            "run",
          ),
          open: () => openCourse(g.id),
        }));
    if (!near && tab === "Segments")
      return (segments.results ?? [])
        .map(({ route, efforts }) => ({
          route,
          efforts: dates
            ? efforts.filter((e) => atlas.tracks.has(e.source))
            : efforts,
        }))
        .filter(({ route: r, efforts }) =>
          dates
            ? efforts.some(
                (e) =>
                  value?.visible.has(e.source) &&
                  intersects(e.source, e.from, e.to, box),
              )
            : value?.visible.has(r.source) &&
              intersects(r.source, r.from, r.to, box),
        )
        .map(({ route: r, efforts }) => ({
          title: r.name,
          detail: count(efforts.length, "effort"),
          open: () => segments.open(r),
        }));
    const list = near
      ? near.map((h) => h.run)
      : Array.from(value?.visible ?? []).sort((a, b) => b.start - a.start);
    return list.map((r) => ({
      run: r,
      open: () =>
        router.push({ pathname: "/summary", params: { id: identity(r) } }),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    near,
    source,
    groups,
    value,
    tab,
    history,
    segments.results,
    box,
    u.unit,
    start,
    atlas,
    dates,
  ]);
  const scene =
    value ??
    (previous?.dates === dates && previous?.source === source
      ? previous
      : undefined);
  const comparing = !!dates?.second && !source;
  const heated = !comparing && !source && mode === "Heat";
  const passes = heated && frequency === "passes";
  const ink = base.palette;
  const colors = comparing
    ? [ink.ghost, ink.you, ink.dark ? "#FFC35A" : "#B46400", ink.sub]
    : heated
      ? ink.dark
        ? heat
        : lightHeat
      : [ink.you, ink.you, ink.you, ink.you];
  function zoom(n: number) {
    move({
      ...view,
      scale: Math.min(360 / width, Math.max(0.000002, view.scale * n)),
    });
  }
  const period = dates?.second
    ? dates.first.label + " vs " + dates.second.label
    : (dates?.first.label ?? "All time");
  const ordered = useMemo(
    () => (atlas.order ? Array.from(atlas.tracks.keys()) : []),
    [atlas],
  );
  const panel = comparing ? "Totals" : "History";
  function toggleHistory() {
    clear();
    if (returnView) {
      move(returnView.view);
      setMode(returnView.mode);
      remember(undefined);
    } else {
      remember({ view, mode });
      expand(false);
      if (!comparing) {
        move(fitBox(atlas.bounds, listSize));
        setMode("Heat");
      }
    }
  }
  return (
    <View style={{ flex: 1, gap: 8 }}>
      <View onLayout={(e) => measure(e.nativeEvent.layout.height)}>
        <ScreenHeader
          title={history && !source ? panel : "Map"}
          action={
            !indexing && !source ? (
              <Row style={{ gap: 6, maxWidth: "66%" }}>
                {narrow ? (
                  <IconButton
                    label={"Map dates, " + period}
                    icon={CalendarDays}
                    press={() => choose(true)}
                  />
                ) : (
                  <Action
                    label={"Map dates, " + period}
                    text={
                      period.length <= 14
                        ? period
                        : comparing
                          ? "Compare"
                          : "Custom"
                    }
                    kind={dates ? "ghost" : "secondary"}
                    icon={CalendarDays}
                    press={() => choose(true)}
                    style={{ flexShrink: 1 }}
                  />
                )}
                <IconButton
                  label={(history ? "Close " : "Open ") + panel}
                  icon={history ? X : comparing ? ChartColumn : History}
                  press={toggleHistory}
                />
              </Row>
            ) : undefined
          }
        />
      </View>
      <View
        style={{
          height,
          borderRadius: 18,
          overflow: "hidden",
          backgroundColor: c.panel,
        }}
      >
        {focused && (
          <Surface
            view={view}
            size={size}
            scene={scene}
            through={
              history && !source && !comparing ? clock.through : undefined
            }
            passes={passes}
            markers={
              start ? (end ? [start.point, end.point] : [start.point]) : []
            }
            direction={!start ? source : undefined}
            colors={colors}
            key={base.url ?? "local"}
            streetUrl={base.url}
            failed={unavailable}
            move={move}
            tap={tap}
          />
        )}
        <View
          pointerEvents="box-none"
          style={{
            position: "absolute",
            top: 10,
            left: 10,
            right: 10,
            flexDirection: "row",
            gap: 8,
          }}
        >
          {!source && (
            <Action
              icon={LayerIcon}
              label="Layers"
              press={() => showLayers(true)}
            />
          )}
          {native &&
            prefs.online === "On" &&
            style !== "Route" &&
            (offline || failed) && (
              <Action
                label={offline ? "Offline" : "Retry streets"}
                disabled={offline}
                press={() => fail(false)}
                style={{ flexShrink: 1 }}
              />
            )}
          <View style={{ flex: 1 }} pointerEvents="none" />
          {!indexing && atlas.tracks.size > 0 && (
            <IconButton
              label={source ? "Fit selected run" : "Fit runs"}
              icon={Route}
              press={() =>
                move(
                  fitBox(
                    source ? atlas.tracks.get(source)!.bounds : atlas.bounds,
                    size,
                  ),
                )
              }
            />
          )}
        </View>
        {zoomButtons && (
          <View
            style={{
              position: "absolute",
              right: 10,
              bottom: streets ? 30 : 12,
              gap: 6,
            }}
          >
            <IconButton label="Zoom in" icon={Plus} press={() => zoom(0.5)} />
            <IconButton label="Zoom out" icon={Minus} press={() => zoom(2)} />
          </View>
        )}
        {(heated || comparing) && (
          <Button
            label={
              comparing
                ? "Comparison key, open layers"
                : "Heatmap key, open layers"
            }
            press={() => showLayers(true)}
            style={{
              position: "absolute",
              bottom: streets ? 30 : 10,
              left: 10,
              maxWidth: zoomButtons ? "75%" : "94%",
              backgroundColor: ink.bg,
              alignContent: "center",
              borderRadius: 20,
              flexDirection: "row",
              flexWrap: "wrap",
              gap: 10,
              paddingHorizontal: 12,
              paddingVertical: 6,
            }}
          >
            {(comparing
              ? ["A only", "B only", "Both"]
              : ["1", "2–4", "5–9", "10+"]
            ).map((label, i) => (
              <Row key={label} style={{ gap: 4 }}>
                <View
                  style={{
                    backgroundColor: colors[i],
                    width: 10,
                    height: 10,
                    borderRadius: 5,
                  }}
                />
                <T size={12} color={ink.ink}>
                  {label}
                </T>
              </Row>
            ))}
            {heated && (
              <T size={12} color={ink.ink}>
                {passes ? "passes" : "runs"}
              </T>
            )}
          </Button>
        )}
      </View>
      {layers && (
        <Layers
          close={() => showLayers(false)}
          mode={comparing ? undefined : mode}
          setMode={setMode}
          frequency={frequency}
          setFrequency={setFrequency}
          style={style}
          changeStyle={(next) => {
            setOverride(next);
            fail(false);
          }}
          native={native}
          offline={offline}
          failed={failed}
        />
      )}
      {choosing && (
        <DatePicker
          atlas={library}
          dates={dates}
          close={() => choose(false)}
          apply={(range) => {
            clear();
            setDates(range);
            choose(false);
            expand(false);
            const filtered = periodAtlas(library, range);
            const nextView = filtered.tracks.size
              ? fitBox(filtered.bounds, listSize)
              : view;
            move(nextView);
            const priorMode = returnView?.mode ?? mode;
            setMode(priorMode);
            remember(
              range?.second ? { view: nextView, mode: priorMode } : undefined,
            );
          }}
        />
      )}
      {full ? (
        <Row style={{ gap: 8 }}>
          {history && !comparing && ordered.length > 1 && (
            <IconButton
              label={clock.play ? "Pause history" : "Play history"}
              icon={clock.play ? Pause : Play}
              press={clock.toggle}
            />
          )}
          <Button
            label="Show list"
            press={() => expand(false)}
            style={{ flex: 1, flexDirection: "row", gap: 8 }}
          >
            <ChevronUp color={c.sub} size={20} />
            <T weight="semi" fit>
              {history
                ? comparing
                  ? "Totals"
                  : date(ordered[clock.through - 1])
                : tab}
            </T>
          </Button>
        </Row>
      ) : (
        <>
          {near || source ? (
            <Row style={{ gap: 8 }}>
              <T display size={16} style={{ flex: 1 }}>
                {source
                  ? near
                    ? "Choose a pass"
                    : end
                      ? "Selected stretch"
                      : start
                        ? "Tap the finish"
                        : "Tap the start"
                  : count(near?.length ?? 0, "nearby run")}
              </T>
              <Action label="Clear" press={clear} />
            </Row>
          ) : (
            <Row style={{ gap: 6 }}>
              <View style={{ flex: 1 }}>
                {history ? (
                  <T weight="semi" color={c.sub} fit>
                    {comparing
                      ? "Selected periods"
                      : period.length > 14 || narrow
                        ? period
                        : "Playback"}
                  </T>
                ) : (
                  <Segmented
                    role="tab"
                    options={["Runs", "Courses", "Segments"].map((name) => {
                      const total =
                        name === tab && value && !indexing && rows.length
                          ? name + " · " + rows.length
                          : name;
                      return {
                        value: name,
                        label: total,
                        text: narrow || total.length > 13 ? name : total,
                      };
                    })}
                    value={tab}
                    change={(next) => {
                      say("");
                      setTab(next);
                    }}
                  />
                )}
              </View>
              <IconButton
                label="Hide list"
                icon={ChevronDown}
                press={() => expand(true)}
              />
            </Row>
          )}
          {failure ? (
            <T color={c.warning}>Couldn’t draw routes.</T>
          ) : !value || indexing ? (
            <T color={c.sub}>Drawing routes…</T>
          ) : message ? (
            <T color={c.warning}>{message}</T>
          ) : source ? (
            <T fit>
              {runLabel(source)} · {start ? u.distance(start.d) : date(source)}
              {end ? " → " + u.distance(end.d) : ""}
            </T>
          ) : !near && !history && !rows.length && tab !== "Segments" ? (
            <T color={c.sub}>No {tab.toLowerCase()} in view.</T>
          ) : null}
          {history && !near && !source ? (
            <ScrollView contentContainerStyle={{ paddingBottom: 10 }}>
              {comparing && dates ? (
                <Comparison
                  atlas={atlas}
                  dates={dates}
                  colors={[c.ghost, c.you]}
                />
              ) : (
                <Timeline atlas={atlas} ready={!!value} clock={clock} />
              )}
            </ScrollView>
          ) : source && end && start ? (
            <Compare start={start} end={end} />
          ) : source && !near ? (
            <T color={c.sub}>
              Follow the recorded direction. Choose at least{" "}
              {u.distance(minimumSpan)}.
            </T>
          ) : (
            <FlatList
              data={indexing ? [] : rows}
              key={tab + !!near}
              initialNumToRender={5}
              windowSize={3}
              ListEmptyComponent={
                tab === "Segments" ? (
                  <T>
                    {segments.error
                      ? "Couldn’t load segments."
                      : segments.scanning
                        ? "Looking for shared stretches…"
                        : "No segments here yet."}
                  </T>
                ) : undefined
              }
              renderItem={({ item, index }) => {
                const { title, detail } =
                  "run" in item
                    ? {
                        title: runLabel(item.run),
                        detail:
                          date(item.run) +
                          " \u00b7 " +
                          u.distance(item.run.distance),
                      }
                    : item;
                return (
                  <Row
                    style={{
                      borderBottomWidth: 1,
                      borderColor: c.line,
                      gap: 8,
                    }}
                  >
                    <Button
                      label={title}
                      press={item.open}
                      style={{
                        flex: 1,
                        alignItems: "flex-start",
                        paddingVertical: 10,
                      }}
                    >
                      <T fit weight="semi">
                        {title}
                      </T>
                      <T size={12} color={c.sub}>
                        {detail}
                      </T>
                    </Button>
                    {near &&
                    !source &&
                    near[index].run.distance >= minimumSpan ? (
                      <Action
                        label="Select stretch"
                        press={() => {
                          const r = near[index].run;
                          select({ type: "source", run: r });
                          move(fitBox(atlas.tracks.get(r)!.bounds, size));
                        }}
                      />
                    ) : (
                      <ChevronRight color={c.sub} size={16} />
                    )}
                  </Row>
                );
              }}
            />
          )}
        </>
      )}
    </View>
  );
}
function Compare({ start, end }: { start: Hit; end: Hit }) {
  const { runs } = useLibrary();
  const segments = useSessionSegments(),
    u = useUnits();
  const [active, go] = useState(false);
  const work = useMemo(
    () =>
      active
        ? resolveSaved(runs, [
            definition(start.run, { from: start.d, to: end.d }, "Map stretch"),
          ])
        : undefined,
    [active, runs, start, end],
  );
  const { value, failure } = useWork(work);
  if (failure) return <T>Couldn’t find efforts. Clear and try again.</T>;
  if (value && !value.length)
    return <T>No matching stretch. Clear and try again.</T>;
  return (
    <View style={{ gap: 8 }}>
      <T>{u.distance(end.d - start.d)} · Same direction</T>
      <Action
        kind="primary"
        label={
          !active
            ? "Find efforts"
            : value?.length
              ? "View " + count(value[0].efforts.length, "effort")
              : "Finding efforts…"
        }
        loading={active && !value}
        press={() =>
          value?.length ? segments.compareStretch(value[0]) : go(true)
        }
      />
    </View>
  );
}
