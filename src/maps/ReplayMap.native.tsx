import type { Ref } from "react";
import {
  useLayoutEffect,
  useState,
  useRef,
  useEffect,
  useMemo,
  memo,
} from "react";
import {
  Modal,
  View,
  Platform,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import MapView, {
  Marker,
  MapMarker,
  Polyline,
  MapStyleElement,
} from "react-native-maps";
import { useNetInfo } from "@react-native-community/netinfo";
import { Maximize2, Minimize2, Scan, Focus } from "lucide-react-native";
import { Course } from "./Course";
import { Run, Fix } from "../engine/race";
import { Button, T, Row, useTheme } from "../ui/theme";
import type { MapProps } from "./mapProps";
import { coordinate, frame, pins } from "./camera";

type Positions = Omit<MapProps, "children">;
type Mode = "section" | "overview" | "follow" | "manual";
function mapStyle(c: ReturnType<typeof useTheme>): MapStyleElement[] {
  return [
    { elementType: "geometry", stylers: [{ color: c.panel }] },
    { elementType: "labels.text.fill", stylers: [{ color: c.sub }] },
    { elementType: "labels.text.stroke", stylers: [{ color: c.bg }] },
    {
      featureType: "road",
      elementType: "geometry",
      stylers: [{ color: c.contour }],
    },
    {
      featureType: "poi.park",
      elementType: "geometry",
      stylers: [{ color: c.terrain }],
    },
    {
      featureType: "water",
      elementType: "geometry",
      stylers: [{ color: c.water }],
    },
    { featureType: "transit", stylers: [{ visibility: "off" }] },
    { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  ];
}
// Let Google Maps capture the first native text layout before freezing marker bitmaps.
function useMarkerLayout() {
  const [tracking, setTracking] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setTracking(false), 900);
    return () => clearTimeout(id);
  }, []);
  return tracking;
}
const Track = memo(function Track({ run }: { run: Run }) {
  const c = useTheme();
  const tracking = useMarkerLayout();
  const line = useMemo(() => run.points.map(coordinate), [run]);
  return (
    <>
      <Polyline coordinates={line} strokeColor={c.bg} strokeWidth={7} />
      <Polyline
        coordinates={line}
        strokeColor={c.you}
        strokeWidth={3.5}
        zIndex={1}
      />
      {pins(run).map(({ point, label }) => (
        <Marker
          key={label}
          coordinate={coordinate(point)}
          anchor={{ x: label.length > 1 ? 1 : 0.5, y: 0.5 }}
          title={label.length > 1 ? label : label + " km"}
          zIndex={2}
          tracksViewChanges={tracking}
        >
          <View
            style={{
              backgroundColor: c.bg,
              borderWidth: 1,
              borderColor: c.ink,
              paddingHorizontal: 5,
              borderRadius: 12,
              minWidth: 21,
              height: 21,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <T size={10}>{label}</T>
          </View>
        </Marker>
      ))}
    </>
  );
});
const Runner = memo(function Runner({
  point,
  isYou,
  ref,
}: {
  point: Fix;
  isYou: boolean;
  ref: Ref<MapMarker>;
}) {
  const tracking = useMarkerLayout();
  const c = useTheme(),
    color = isYou ? c.you : c.ghost;
  return (
    <Marker
      ref={ref}
      coordinate={coordinate(point)}
      anchor={{ x: 0.5, y: isYou ? 0.84 : 0.16 }}
      title={isYou ? "You" : "Ghost"}
      zIndex={isYou ? 5 : 4}
      tracksViewChanges={tracking}
    >
      <View
        style={{
          alignItems: "center",
          flexDirection: isYou ? "column" : "column-reverse",
        }}
      >
        <View
          style={{
            backgroundColor: color,
            paddingHorizontal: 8,
            borderRadius: 12,
            height: 23,
            justifyContent: "center",
            borderColor: c.bg,
            borderWidth: 1,
          }}
        >
          <T weight="semi" color={c.onAccent} size={12}>
            {isYou ? "You" : "Ghost"}
          </T>
        </View>
        <View
          style={{
            width: 13,
            height: 13,
            borderRadius: 7,
            borderWidth: 2,
            borderColor: c.bg,
            backgroundColor: color,
          }}
        />
      </View>
    </Marker>
  );
});
function Geographic({
  section,
  run,
  runners: playback,
  mode,
  manual,
  failed,
  segments,
  selected,
}: { mode: Mode; manual: () => void; failed: () => void } & Positions) {
  const you = useRef<MapMarker>(null);
  const ghost = useRef<MapMarker>(null);
  const runners = useMemo(
    () => playback?.at(playback.clock.read()),
    [playback],
  );
  const c = useTheme();
  const basemap = useMemo(() => mapStyle(c), [c]);
  const overlays = useMemo(
    () => (
      <>
        {segments?.map((s, i) => (
          <Polyline
            key={i}
            coordinates={s.points.map(coordinate)}
            strokeWidth={5}
            lineDashPattern={s.gain < -0.05 ? [6, 4] : undefined}
            strokeColor={
              Math.abs(s.gain) < 0.05 ? c.sub : s.gain > 0 ? c.you : c.warning
            }
          />
        ))}
        {selected && (
          <Polyline
            coordinates={selected.map(coordinate)}
            strokeWidth={8}
            strokeColor={c.ink}
            zIndex={3}
          />
        )}
      </>
    ),
    [segments, selected, c],
  );
  const ref = useRef<MapView>(null);
  const [size, resize] = useState({ width: 0, height: 0 });
  const [ready, setReady] = useState(false),
    [loaded, setLoaded] = useState(false);
  const overview = useMemo(
    () =>
      size.width && size.height
        ? frame(run.points, size.width, size.height)
        : null,
    [run, size],
  );
  useLayoutEffect(() => {
    if (!ready || !overview || !playback) return;
    // Move all three native objects from one sample without rendering the map again.
    const update = () => {
      const points = playback.at(playback.clock.read());
      you.current?.setCoordinates(coordinate(points[0]));
      ghost.current?.setCoordinates(coordinate(points[1]));
      if (mode === "follow") {
        ref.current?.animateToRegion(frame(points, size.width, size.height), 0);
      }
    };
    update();
    return playback.clock.subscribe(update);
  }, [ready, overview, mode, playback, size]);
  useEffect(() => {
    if (loaded || Platform.OS !== "android") return;
    const timer = setTimeout(failed, 15000);
    return () => clearTimeout(timer);
  }, [loaded, failed]);
  useEffect(() => {
    if (!ready || !overview || mode === "manual") return;
    if (mode === "section" && section) {
      ref.current?.animateToRegion(
        frame(section, size.width, size.height),
        300,
      );
      return;
    }
    if (mode === "overview" || mode === "section") {
      ref.current?.animateToRegion(overview, 300);
      return;
    }
  }, [mode, ready, overview, size, section]);
  return (
    <View
      style={{ flex: 1 }}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        resize({ width, height });
      }}
    >
      {overview && (
        <MapView
          ref={ref}
          style={StyleSheet.absoluteFill}
          initialRegion={overview}
          customMapStyle={basemap}
          userInterfaceStyle={c.dark ? "dark" : "light"}
          toolbarEnabled={false}
          showsCompass={false}
          rotateEnabled={false}
          pitchEnabled={false}
          moveOnMarkerPress={false}
          onMapReady={() => setReady(true)}
          onMapLoaded={() => setLoaded(true)}
          onRegionChangeStart={(_, d) => {
            if (d?.isGesture) manual();
          }}
          onPanDrag={manual}
          onTouchStart={manual}
        >
          <Track run={run} />
          {overlays}
          {runners && <Runner ref={ghost} point={runners[1]} isYou={false} />}
          {runners && <Runner ref={you} point={runners[0]} isYou />}
        </MapView>
      )}
    </View>
  );
}
export function ReplayMap({ children, ...positions }: MapProps) {
  const c = useTheme();
  const { width, fontScale, height } = useWindowDimensions();
  const compact = width < 385 || fontScale > 1.15;
  const [full, expand] = useState(false),
    [mode, change] = useState<Mode>("overview");
  const [previousSection, rememberSection] = useState(positions.section);
  if (previousSection !== positions.section) {
    rememberSection(positions.section);
    if (positions.section) change("section");
    else change((prev) => (prev === "section" ? "overview" : prev));
  }
  const [failed, fail] = useState(false);
  const network = useNetInfo(),
    offline =
      network.isConnected === false || network.isInternetReachable === false;
  // The standalone Android preview has no Google Maps API key.
  const diagramOnly =
    Platform.OS === "android" && process.env.EXPO_PUBLIC_ROUTE_DIAGRAM === "1";
  const visible = !diagramOnly && !offline && !failed;
  const unavailable = useMemo(() => () => fail(true), []);
  if (!visible && full) expand(false);
  const preview = !positions.runners && !full;
  const previewHeight = Math.max(240, Math.min(420, height * 0.39));
  const body = (
    <>
      {visible && !preview && (
        <Row
          style={{
            paddingHorizontal: 10,
            backgroundColor: c.panel,
            minHeight: 54,
          }}
        >
          <Row style={{ gap: 6 }}>
            <Button
              label="Whole course"
              press={() => change("overview")}
              style={{ paddingHorizontal: 10, height: 48 }}
            >
              <Row style={{ gap: 6 }}>
                <Scan size={20} color={mode === "overview" ? c.you : c.sub} />
                {!compact && (
                  <T
                    weight="semi"
                    size={13}
                    color={mode === "overview" ? c.you : c.sub}
                  >
                    Whole course
                  </T>
                )}
              </Row>
            </Button>
            {positions.runners && (
              <Button
                label="Follow runners"
                press={() => change("follow")}
                style={{ paddingHorizontal: 10, height: 48 }}
              >
                <Row style={{ gap: 6 }}>
                  <Focus size={20} color={mode === "follow" ? c.you : c.sub} />
                  {!compact && (
                    <T
                      weight="semi"
                      size={13}
                      color={mode === "follow" ? c.you : c.sub}
                    >
                      Follow
                    </T>
                  )}
                </Row>
              </Button>
            )}
          </Row>
          <Button
            label={full ? "Exit full screen" : "Full screen"}
            press={() => {
              if (mode === "manual") change("overview");
              expand(!full);
            }}
            style={{ width: 48, height: 48 }}
          >
            {full ? (
              <Minimize2 size={19} color={c.ink} />
            ) : (
              <Maximize2 size={19} color={c.ink} />
            )}
          </Button>
        </Row>
      )}
      {visible ? (
        <View
          style={
            full
              ? { flex: 1 }
              : !positions.runners
                ? { height: previewHeight }
                : { height: Math.min(320, Math.max(208, height * 0.32)) }
          }
        >
          <View pointerEvents={preview ? "none" : "auto"} style={{ flex: 1 }}>
            <Geographic
              {...positions}
              mode={mode}
              manual={() => change("manual")}
              failed={unavailable}
            />
          </View>
          {preview && (
            <Button
              label="Open full screen map"
              press={() => expand(true)}
              style={{
                ...StyleSheet.absoluteFill,
                justifyContent: "flex-start",
                alignItems: "flex-end",
                padding: 12,
              }}
            >
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  backgroundColor: c.panel,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Maximize2 size={19} color={c.ink} />
              </View>
            </Button>
          )}
        </View>
      ) : (
        <>
          <View style={{ aspectRatio: 360 / 232, width: "100%" }}>
            <Course {...positions} />
          </View>
          {!diagramOnly && (
            <Row style={{ paddingHorizontal: 16, minHeight: 44 }}>
              <T size={12} color={c.sub} style={{ flex: 1 }}>
                {offline ? "Showing route offline" : "Map unavailable"}
              </T>
              {!offline && (
                <Button label="Retry map" press={() => fail(false)}>
                  <T weight="semi" color={c.you}>
                    Retry map
                  </T>
                </Button>
              )}
            </Row>
          )}
        </>
      )}
      {children}
    </>
  );
  if (!full || !visible) return body;
  return (
    <>
      {!positions.runners && <View style={{ height: previewHeight }} />}
      <Modal visible onRequestClose={() => expand(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: c.panel }}>
          {body}
        </SafeAreaView>
      </Modal>
    </>
  );
}
