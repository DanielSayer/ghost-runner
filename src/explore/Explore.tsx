import { DatePicker } from "./DatePicker";
import { Timeline, Comparison, useTimeline } from "./Timeline";
import { periodAtlas, timelineAtlas, type Dates } from "./periods";
import { router, useIsFocused } from "expo-router";
import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import { View, FlatList, Platform, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { isRunningInExpoGo } from "expo";
import { useNetInfo } from "@react-native-community/netinfo";
import {
  CalendarDays,
  Plus,
  Minus,
  Maximize2,
  Minimize2,
  Scan,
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
import { extent, fitBox, type Size, type Viewport } from "./view";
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
  const [dates, setDates] = useState<Dates>();
  const [choosing, choose] = useState(false);
  const [full, expand] = useState(false);
  const [size, resize] = useState<Size>();
  return (
    <SafeAreaView style={{ flex: 1, paddingHorizontal: 14, gap: 10 }}>
      <ScreenHeader
        title="Run map"
        action={
          atlas?.tracks.size ? (
            <Row style={{ gap: 6 }}>
              <Action
                label="Map dates"
                text={dates?.second ? "Compare" : dates ? "Filtered" : "Dates"}
                kind={dates ? "ghost" : "secondary"}
                icon={CalendarDays}
                press={() => choose(true)}
              />
              <IconButton
                label={full ? "Show activity list" : "Full screen map"}
                icon={full ? Minimize2 : Maximize2}
                press={() => expand(!full)}
              />
            </Row>
          ) : undefined
        }
      />
      <View style={{ flex: 1 }} onLayout={(e) => resize(e.nativeEvent.layout)}>
        {previewFailure || atlasFailure ? (
          <T>Couldn’t load routes.</T>
        ) : (!atlas && !preview?.tracks.size) || !size || busy ? (
          <Loading />
        ) : atlas && !atlas.tracks.size ? (
          <View style={{ gap: 16, marginVertical: 32 }}>
            <T>Import a GPS recording to see your routes here.</T>
            <Action label="Import runs" press={() => router.push("/import")} />
          </View>
        ) : (
          <Explorer
            atlas={atlas ?? preview!}
            indexing={!atlas}
            dates={dates}
            choosing={choosing}
            close={() => choose(false)}
            setDates={setDates}
            full={full}
            expand={expand}
            size={{
              width: size.width,
              height: size.height * (full ? 1 : 0.55),
            }}
          />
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
  dates,
  choosing,
  close,
  setDates,
  size,
  indexing,
  full,
  expand,
}: {
  atlas: Atlas;
  dates?: Dates;
  choosing: boolean;
  close: () => void;
  setDates: (d?: Dates) => void;
  size: Size;
  indexing: boolean;
  full: boolean;
  expand: (v: boolean) => void;
}) {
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
  const streets =
    native && mapAvailable({ ...prefs, map: style }, network, failed);
  const base = basemap(streets ? style : "Route", c);
  const offline =
    network.isConnected === false || network.isInternetReachable === false;
  const [frequency, setFrequency] = useState("runs");
  const [mode, setMode] = useState("Routes"),
    [tab, setTab] = useState("Runs");
  const history = tab === "History";
  const filtered = useMemo(() => periodAtlas(library, dates), [library, dates]);
  const atlas = history ? timelineAtlas(filtered) : filtered;
  const { exploreSegments } = segments;
  useEffect(() => {
    if (!focused || tab !== "Segments") return;
    exploreSegments(true);
    return () => exploreSegments(false);
  }, [focused, tab, exploreSegments]);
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
        return { ...scene, dates, source };
      })(),
    [atlas, box, view.scale, source, dates],
  );
  const { value, previous, failure } = useWork(work);
  const clock = useTimeline(
    atlas,
    !!value && history && !source && !near && focused && !choosing && !full,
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
    if (full) expand(false);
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
  return (
    <View style={{ flex: 1, gap: 8 }}>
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
        <View style={{ position: "absolute", top: 10, left: 10, right: 10 }}>
          <Row style={{ gap: 6 }}>
            {!source && !comparing && (
              <Action
                label={mode === "Heat" ? "Show routes" : "Show heatmap"}
                text={mode === "Heat" ? "Routes" : "Heatmap"}
                press={() => setMode(mode === "Heat" ? "Routes" : "Heat")}
              />
            )}
            {native && prefs.online === "On" && (
              <Action
                label={
                  failed
                    ? "Retry streets"
                    : offline
                      ? "Offline"
                      : streets
                        ? "Hide streets"
                        : "Streets"
                }
                disabled={offline}
                press={() => {
                  fail(false);
                  setOverride(
                    streets
                      ? "Route"
                      : prefs.map === "Route"
                        ? "Streets"
                        : prefs.map,
                  );
                }}
              />
            )}
            <View style={{ flex: 1 }} />
            {!indexing && atlas.tracks.size > 0 && (
              <IconButton
                label="Fit all runs"
                icon={Scan}
                press={() => move(fitBox(atlas.bounds, size))}
              />
            )}
          </Row>
        </View>
        <View style={{ position: "absolute", right: 10, bottom: 44, gap: 6 }}>
          <IconButton label="Zoom in" icon={Plus} press={() => zoom(0.5)} />
          <IconButton label="Zoom out" icon={Minus} press={() => zoom(2)} />
        </View>
        {comparing && (
          <Row
            style={{
              position: "absolute",
              bottom: 32,
              left: 10,
              backgroundColor: c.bg,
              padding: 12,
              borderRadius: 16,
              gap: 12,
            }}
          >
            {["A only", "B only", "Both"].map((label, i) => (
              <Row key={label} style={{ gap: 4 }}>
                <View
                  style={{
                    backgroundColor: colors[i],
                    width: 10,
                    height: 10,
                    borderRadius: 6,
                  }}
                />
                <T size={12}>{label}</T>
              </Row>
            ))}
          </Row>
        )}
        {heated && (
          <View
            style={{
              position: "absolute",
              bottom: 30,
              left: 10,
              right: 68,
              maxWidth: 245,
              backgroundColor: c.bg,
              borderRadius: 20,
              padding: 3,
            }}
          >
            <Segmented
              role="radio"
              options={[
                { value: "runs", text: "Unique runs" },
                { value: "passes", text: "All passes" },
              ]}
              value={frequency}
              change={setFrequency}
              track={c.bg}
            />
            <Row
              style={{
                justifyContent: "space-evenly",
                backgroundColor: c.bg,
                padding: 8,
                borderRadius: 12,
              }}
            >
              {colors.map((color, i) => (
                <Row key={color} style={{ gap: 4 }}>
                  <View
                    style={{
                      backgroundColor: color,
                      width: 10,
                      height: 10,
                      borderRadius: 5,
                    }}
                  />
                  <T size={12}>{["1", "2–4", "5–9", "10+"][i]}</T>
                </Row>
              ))}
              <T size={12}>{passes ? "passes" : "runs"}</T>
            </Row>
          </View>
        )}
      </View>
      {choosing && (
        <DatePicker
          atlas={library}
          dates={dates}
          close={close}
          apply={(range) => {
            clear();
            setDates(range);
            close();
            expand(false);
            if (range?.second) setTab("History");
            const filtered = periodAtlas(library, range);
            if (filtered.tracks.size) move(fitBox(filtered.bounds, size));
          }}
        />
      )}
      {!full && (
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
            <Segmented
              role="tab"
              options={["Runs", "Courses", "Segments", "History"].map(
                (value) => ({
                  value,
                  text: value === "History" && comparing ? "Periods" : value,
                }),
              )}
              value={tab}
              change={(next) => {
                say("");
                if (next === "History" && !history && atlas.tracks.size) {
                  move(fitBox(atlas.bounds, size));
                  if (!comparing) setMode("Heat");
                }
                setTab(next);
              }}
            />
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
          ) : (
            !near &&
            !history && (
              <T color={c.sub}>
                {count(rows.length, tab.slice(0, -1).toLowerCase())} in view ·
                Tap a path to compare
              </T>
            )
          )}
          {history && !near && !source ? (
            <ScrollView contentContainerStyle={{ paddingBottom: 10 }}>
              {comparing && dates ? (
                <Comparison atlas={atlas} dates={dates} colors={colors} />
              ) : (
                <Timeline
                  atlas={atlas}
                  ready={!!value}
                  clock={clock}
                  range={dates?.first.label ?? "All time"}
                />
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
