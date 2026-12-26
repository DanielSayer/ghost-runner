import { Direction } from "./Direction";
import {
  Camera,
  Map,
  GeoJSONSource,
  Layer,
  type CameraRef,
  type LineLayerSpecification,
  Marker,
} from "@maplibre/maplibre-react-native";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../ui/theme";
import { MapCredits } from "../maps/MapCredits";
import { geographic, project, type Scene, type XY } from "./atlas";
import type { Props, Viewport } from "./view";
function camera(v: Viewport) {
  return {
    center: geographic(v.center),
    zoom: Math.log2(360 / (512 * v.scale)),
  };
}

type Colour = NonNullable<LineLayerSpecification["paint"]>["line-color"];
function Trail({ data, color }: { data: string; color: Colour }) {
  return (
    <GeoJSONSource data={data}>
      <Layer
        type="line"
        paint={{
          "line-color": color,
          "line-width": 13,
          "line-blur": 8,
          "line-opacity": 0.34,
        }}
        layout={{ "line-cap": "round" }}
      />
      <Layer
        type="line"
        paint={{ "line-color": color, "line-width": 3.2 }}
        layout={{ "line-cap": "round" }}
      />
    </GeoJSONSource>
  );
}
const Paths = memo(function Paths({
  lines,
  color,
}: {
  lines: XY[][];
  color: string;
}) {
  const data = useMemo(
    () =>
      JSON.stringify({
        type: "MultiLineString",
        coordinates: lines.map((line) => line.map(geographic)),
      }),
    [lines],
  );
  return lines.length ? <Trail data={data} color={color} /> : null;
});

// Serialize once per buffered layer. Playback updates the two paint
// expressions without replacing thousands of coordinates on each tick.
function HistoryPaths({
  history,
  through,
  passes,
  colors,
}: {
  history: NonNullable<Scene["history"]>;
  through: number;
  passes: boolean;
  colors: string[];
}) {
  const data = useMemo(
    () =>
      JSON.stringify({
        type: "FeatureCollection",
        features: history.map(({ line, at }) => ({
          type: "Feature",
          properties: {
            start: at.runs[0],
            r2: at.runs[1],
            r5: at.runs[2],
            r10: at.runs[3],
            p2: at.passes[1],
            p5: at.passes[2],
            p10: at.passes[3],
          },
          geometry: { type: "LineString", coordinates: line.map(geographic) },
        })),
      }),
    [history],
  );
  const k = passes ? "p" : "r";
  const color: Colour = [
    "case",
    [">", ["get", "start"], through],
    "rgba(0,0,0,0)",
    ["<=", ["coalesce", ["get", k + "10"], 1e9], through],
    colors[3],
    ["<=", ["coalesce", ["get", k + "5"], 1e9], through],
    colors[2],
    ["<=", ["coalesce", ["get", k + "2"], 1e9], through],
    colors[1],
    colors[0],
  ];
  return <Trail data={data} color={color} />;
}
export default function NativeAtlas({
  view,
  scene,
  through,
  passes,
  colors,
  markers,
  direction,
  streetUrl,
  failed,
  move,
  tap,
}: Props) {
  const c = useTheme(),
    ref = useRef<CameraRef>(null),
    last = useRef(view);
  useEffect(() => {
    if (view !== last.current) {
      last.current = view;
      ref.current?.jumpTo(camera(view));
    }
  }, [view]);
  // Keep drawing the local tracks while the style downloads. Never reuse
  // a pending response after an opt-out, a style change or a retry.
  const [download, setDownload] = useState<{
    url: string;
    style: string;
  }>();
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!streetUrl) return;
    const request = new AbortController();
    fetch(streetUrl, { signal: request.signal })
      .then(async (response) => {
        if (!response.ok) throw Error("Street style unavailable");
        // MapLibre accepts JSON text. Keep it encoded so each playback
        // tick doesn't have to stringify the entire street style again.
        const style = await response.text();
        const { version, layers } = JSON.parse(style);
        if (version !== 8 || !Array.isArray(layers))
          throw Error("Invalid street style");
        if (!request.signal.aborted) setDownload({ url: streetUrl, style });
      })
      .catch(() => {
        if (!request.signal.aborted) failed();
      });
    return () => request.abort();
  }, [streetUrl, failed]);
  useEffect(() => {
    if (!streetUrl || loaded) return;
    const timer = setTimeout(failed, 15000);
    return () => clearTimeout(timer);
  }, [streetUrl, loaded, failed]);
  const style = download?.url === streetUrl ? download?.style : undefined;
  const base = useMemo(
    () =>
      style ?? {
        version: 8 as const,
        sources: {},
        layers: [
          {
            id: "ground",
            type: "background" as const,
            paint: { "background-color": c.panel },
          },
        ],
      },
    [style, c.panel],
  );
  return (
    <>
      <Map
        style={{ flex: 1 }}
        mapStyle={base}
        touchRotate={false}
        touchPitch={false}
        logo={false}
        attribution={false}
        onDidFinishLoadingMap={style ? () => setLoaded(true) : undefined}
        onDidFailLoadingMap={style ? failed : undefined}
        onPress={(e) => tap(project(...e.nativeEvent.lngLat))}
        onRegionDidChange={(e) => {
          const { center, zoom } = e.nativeEvent;
          const next = {
            center: project(...center),
            scale: 360 / (512 * 2 ** zoom),
          };
          if (
            Math.abs(next.scale - last.current.scale) < next.scale * 0.001 &&
            Math.hypot(
              next.center[0] - last.current.center[0],
              next.center[1] - last.current.center[1],
            ) <
              next.scale * 0.5
          )
            return;
          last.current = next;
          move(next);
        }}
      >
        <Camera ref={ref} initialViewState={camera(view)} />
        {scene?.history && through !== undefined ? (
          <HistoryPaths
            history={scene.history}
            through={through}
            passes={passes}
            colors={colors}
          />
        ) : (
          (passes ? scene?.passLines : scene?.lines)?.map((lines, i) => (
            <Paths key={i} lines={lines} color={colors[i]} />
          ))
        )}
        {direction && (
          <Direction run={direction}>
            {(point) => (
              <Marker lngLat={geographic(point)}>
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    backgroundColor: c.you + "55",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <View
                    style={{
                      width: 15,
                      height: 15,
                      borderRadius: 8,
                      borderWidth: 3,
                      borderColor: c.ink,
                      backgroundColor: c.bg,
                    }}
                  />
                </View>
              </Marker>
            )}
          </Direction>
        )}
        {markers.map((m, i) => (
          <Marker key={i} lngLat={geographic(m)}>
            <View
              style={{
                width: 16,
                height: 16,
                borderRadius: 8,
                backgroundColor: c.ghost,
                borderWidth: 2,
                borderColor: c.bg,
              }}
            />
          </Marker>
        ))}
      </Map>
      {style && (
        <View style={{ position: "absolute", bottom: 0, left: 0, right: 0 }}>
          <MapCredits />
        </View>
      )}
    </>
  );
}
