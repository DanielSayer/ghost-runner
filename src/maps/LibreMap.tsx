import { useUnits } from "../ui/Appearance";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Linking, View, Text } from "react-native";
import {
  Camera,
  type CameraRef,
  GeoJSONSource,
  Layer,
  Map,
  Marker,
} from "@maplibre/maplibre-react-native";
import type { Fix } from "../engine/recording";
import { T, useTheme } from "../ui/theme";
import { pins } from "./camera";
import { cameraView, lngLat, mapStyleUrl } from "./basemap";
import type { GeographicProps } from "./Geographic.native";
import type { Runners } from "./mapProps";
import { useRunners } from "./useRunners";

const Line = memo(function Line({
  points,
  color,
  width,
  dashed = false,
  outline,
}: {
  points: Fix[];
  color: string;
  width: number;
  dashed?: boolean;
  outline?: string;
}) {
  const data = useMemo(
    () => ({ type: "LineString" as const, coordinates: points.map(lngLat) }),
    [points],
  );
  if (points.length < 2) return null;
  return (
    <GeoJSONSource data={data}>
      {outline && (
        <Layer
          type="line"
          paint={{ "line-color": outline, "line-width": width + 4 }}
          layout={{ "line-cap": "round", "line-join": "round" }}
        />
      )}
      <Layer
        type="line"
        paint={{
          "line-color": color,
          "line-width": width,
          ...(dashed ? { "line-dasharray": [2, 1] } : {}),
        }}
        layout={{ "line-cap": "round", "line-join": "round" }}
      />
    </GeoJSONSource>
  );
});

function MovingPins({ playback }: { playback: Runners }) {
  const c = useTheme();
  const pair = useRunners(playback)!;
  return (
    <>
      {pair.map((p, i) => {
        const color = i ? c.ghost : c.you;
        return (
          <Marker
            key={i}
            lngLat={lngLat(p)}
            anchor={i ? "top" : "bottom"}
            offset={[0, i ? -6 : 6]}
          >
            <View
              style={{
                alignItems: "center",
                flexDirection: i ? "column-reverse" : "column",
              }}
            >
              <View
                style={{
                  backgroundColor: color,
                  borderRadius: 12,
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderWidth: 1,
                  borderColor: c.bg,
                }}
              >
                <T size={12} weight="semi" color={c.onAccent}>
                  {i ? "Ghost" : "You"}
                </T>
              </View>
              <View
                style={{
                  height: 13,
                  width: 13,
                  borderRadius: 7,
                  backgroundColor: color,
                  borderColor: c.bg,
                  borderWidth: 2,
                }}
              />
            </View>
          </Marker>
        );
      })}
    </>
  );
}

function Credits() {
  const c = useTheme();
  return (
    <Text
      style={{
        textAlign: "center",
        fontSize: 10,
        color: c.sub,
        backgroundColor: c.panel,
        paddingVertical: 3,
      }}
    >
      <Text
        accessibilityRole="link"
        onPress={() => Linking.openURL("https://openfreemap.org/")}
      >
        OpenFreeMap
      </Text>
      {" \u00b7 "}
      <Text
        accessibilityRole="link"
        onPress={() => Linking.openURL("https://openmaptiles.org/")}
      >
        &copy; OpenMapTiles
      </Text>
      {" \u00b7 "}
      <Text
        accessibilityRole="link"
        onPress={() =>
          Linking.openURL("https://www.openstreetmap.org/copyright")
        }
      >
        &copy; OpenStreetMap contributors
      </Text>
    </Text>
  );
}

export function Geographic({
  run,
  section,
  selected,
  segments,
  runners,
  mode,
  manual,
  failed,
  segmentPreview,
  interactive,
}: GeographicProps) {
  const u = useUnits();
  const c = useTheme();
  const camera = useRef<CameraRef>(null);
  const [size, resize] = useState({ width: 0, height: 0 });
  const [loaded, load] = useState(false);
  const { width, height } = size;
  const focus = mode === "section" && section?.length ? section : run.points;
  const view = useMemo(
    () => (width && height ? cameraView(focus, width, height) : null),
    [width, height, focus],
  );
  const marks = useMemo(
    () =>
      segmentPreview && selected?.length
        ? [
            { point: selected[0], label: "Start" },
            { point: selected[selected.length - 1], label: "End" },
          ]
        : pins(run, u.scale),
    [run, segmentPreview, selected, u.scale],
  );
  useEffect(() => {
    if (loaded) return;
    const id = setTimeout(failed, 15000);
    return () => clearTimeout(id);
  }, [loaded, failed]);
  useEffect(() => {
    if (!loaded || !view || mode === "manual") return;
    if (mode === "follow" && runners) {
      const update = () =>
        camera.current?.jumpTo(
          cameraView(runners.at(runners.clock.read()), width, height),
        );
      update();
      return runners.clock.subscribe(update);
    }
    camera.current?.easeTo({ ...view, duration: 300 });
  }, [view, loaded, mode, runners, width, height]);
  return (
    <View style={{ flex: 1 }}>
      <View
        pointerEvents={
          segmentPreview || (!runners && !interactive) ? "none" : "auto"
        }
        style={{ flex: 1 }}
        onLayout={(e) => resize(e.nativeEvent.layout)}
      >
        {view && (
          <Map
            style={{ flex: 1 }}
            mapStyle={mapStyleUrl(c.dark)}
            androidView="texture"
            touchRotate={false}
            touchPitch={false}
            compass={false}
            logo={false}
            attribution={false}
            onRegionWillChange={(e) => {
              if (e.nativeEvent.userInteraction) manual();
            }}
            onDidFinishLoadingMap={() => load(true)}
            onDidFailLoadingMap={failed}
          >
            <Camera ref={camera} initialViewState={view} />
            <Line
              points={run.points}
              color={segmentPreview ? c.sub : c.you}
              width={segmentPreview ? 2.5 : 3.5}
              outline={c.bg}
            />
            {segments?.map((s, i) => (
              <Line
                key={i}
                points={s.points}
                width={5}
                dashed={s.gain < -0.05}
                color={
                  Math.abs(s.gain) < 0.05
                    ? c.sub
                    : s.gain > 0
                      ? c.you
                      : c.warning
                }
              />
            ))}
            {selected && (
              <Line
                points={selected}
                width={segmentPreview ? 5 : 8}
                color={segmentPreview ? c.you : c.ink}
                outline={c.bg}
              />
            )}
            {marks.map(({ point, label }) => (
              <Marker
                key={label}
                lngLat={lngLat(point)}
                anchor={
                  segmentPreview
                    ? label === "Start"
                      ? "bottom"
                      : "top"
                    : "center"
                }
              >
                <View
                  style={{
                    backgroundColor: c.bg,
                    borderColor: label === "Start" ? c.you : c.ink,
                    borderWidth: 1,
                    borderRadius: 12,
                    paddingHorizontal: 5,
                    paddingVertical: 3,
                  }}
                >
                  <T size={10}>{label}</T>
                </View>
              </Marker>
            ))}
            {runners && <MovingPins playback={runners} />}
          </Map>
        )}
      </View>
      <Credits />
    </View>
  );
}
