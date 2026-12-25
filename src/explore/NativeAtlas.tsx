import { Direction } from "./Direction";
import {
  Camera,
  Map,
  GeoJSONSource,
  Layer,
  type CameraRef,
  Marker,
} from "@maplibre/maplibre-react-native";
import { memo, useEffect, useMemo, useRef } from "react";
import { View } from "react-native";
import { useTheme } from "../ui/theme";
import { mapStyleUrl } from "../maps/basemap";
import { geographic, project, type XY } from "./atlas";
import type { Props, Viewport } from "./view";
function camera(v: Viewport) {
  return {
    center: geographic(v.center),
    zoom: Math.log2(360 / (512 * v.scale)),
  };
}
const Paths = memo(function Paths({
  lines,
  color,
}: {
  lines: XY[][];
  color: string;
}) {
  const data = useMemo(
    () => ({
      type: "MultiLineString" as const,
      coordinates: lines.map((line) => line.map(geographic)),
    }),
    [lines],
  );
  return lines.length ? (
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
  ) : null;
});
export default function NativeAtlas({
  view,
  scene,
  colors,
  markers,
  direction,
  streets,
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
  const base = useMemo(
    () =>
      streets
        ? mapStyleUrl(c.dark)
        : {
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
    [streets, c],
  );
  return (
    <Map
      style={{ flex: 1 }}
      mapStyle={base}
      touchRotate={false}
      touchPitch={false}
      attribution={streets}
      onDidFailLoadingMap={failed}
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
      {scene?.lines.map((lines, i) => (
        <Paths key={i} lines={lines} color={colors[i]} />
      ))}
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
  );
}
