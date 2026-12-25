import { useUnits } from "../ui/Appearance";
import type { Ref } from "react";
import {
  useLayoutEffect,
  useState,
  useRef,
  useEffect,
  useMemo,
  memo,
} from "react";
import { View, Platform, StyleSheet } from "react-native";

import MapView, {
  Marker,
  MapMarker,
  Polyline,
  MapStyleElement,
} from "react-native-maps";

import type { Run, Fix } from "../engine/recording";
import { T, useTheme } from "../ui/theme";
import type { GeographicProps } from "./Geographic.native";
import { coordinate, frame, pins } from "./camera";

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
const Track = memo(function Track({
  run,
  highlight,
}: {
  run: Run;
  highlight?: Fix[];
}) {
  const u = useUnits();
  const c = useTheme();
  const tracking = useMarkerLayout();
  const line = useMemo(() => run.points.map(coordinate), [run]);
  return (
    <>
      <Polyline coordinates={line} strokeColor={c.bg} strokeWidth={7} />
      <Polyline
        coordinates={line}
        strokeColor={highlight ? c.sub : c.you}
        strokeWidth={3.5}
        zIndex={1}
      />
      {(highlight
        ? [
            { point: highlight[0], label: "Start" },
            { point: highlight[highlight.length - 1], label: "End" },
          ]
        : pins(run, u.scale)
      ).map(({ point, label }) => (
        <Marker
          key={label}
          coordinate={coordinate(point)}
          anchor={
            highlight
              ? { x: 0.5, y: label === "Start" ? 1 : 0 }
              : { x: label.length > 1 ? 1 : 0.5, y: 0.5 }
          }
          title={Number(label) ? label + " " + u.unit : label}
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
export function Geographic({
  section,
  run,
  runners: playback,
  mode,
  manual,
  failed,
  segments,
  selected,
  segmentPreview,
  interactive,
}: GeographicProps) {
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
            strokeColor={segmentPreview ? c.you : c.ink}
            zIndex={3}
          />
        )}
      </>
    ),
    [segments, selected, c, segmentPreview],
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
      pointerEvents={interactive ? "auto" : "none"}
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
          <Track run={run} highlight={segmentPreview ? selected : undefined} />
          {overlays}
          {runners && <Runner ref={ghost} point={runners[1]} isYou={false} />}
          {runners && <Runner ref={you} point={runners[0]} isYou />}
        </MapView>
      )}
    </View>
  );
}
