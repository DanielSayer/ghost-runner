import { useRunners } from "../replay/useRunners";
import { memo, useMemo } from "react";
import Svg, {
  Path,
  Circle,
  G,
  Rect,
  Text as Label,
  Polyline,
} from "react-native-svg";
import { Fix, offset } from "../engine/race";
import type { MapProps } from "./ReplayMap";
import { useTheme } from "../ui/theme";

// Decorative contours only. The route itself uses projected track coordinates.
const contours = [
  [48, 36],
  [267, 208],
  [376, -60],
  [-32, 244],
].flatMap(([x, y], k) =>
  Array.from({ length: 25 }, (_, i) => {
    const r = 6 + 7 * i;
    return Array.from({ length: 91 }, (_, j) => {
      const a = (j * Math.PI) / 45,
        b =
          r *
          (1 + 0.14 * Math.sin(a * 3 + k + r * 0.006) + 0.06 * Math.cos(a * 5));
      return (
        (j ? "L" : "M") +
        (x + Math.cos(a) * b * 1.35).toFixed(1) +
        " " +
        (y + Math.sin(a) * b * 0.84).toFixed(1)
      );
    }).join("");
  }),
);
export const Terrain = memo(function Terrain() {
  const c = useTheme();
  return (
    <G>
      <Rect width={360} height={232} fill={c.terrain} />
      {contours.map((d, i) => (
        <Path
          key={i}
          d={d}
          fill="none"
          stroke={c.contour}
          opacity={i % 5 === 0 ? 0.68 : 0.38}
          strokeWidth={0.8}
        />
      ))}
    </G>
  );
});
export function Course({
  run,
  runners: playback,
  segments,
  selected,
}: Omit<MapProps, "children">) {
  const runners = useRunners(playback);
  const c = useTheme();
  const { line, xy } = useMemo(() => {
    const origin = run.points[0];
    let left = 0,
      right = 0,
      top = 0,
      bottom = 0;
    for (const p of run.points) {
      const { x, y } = offset(origin, p);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    const scale = Math.min(286 / (right - left), 154 / (bottom - top));
    const xy = (p: Fix) => {
      const { x, y } = offset(origin, p);
      return [
        180 + (x - (left + right) / 2) * scale,
        116 + (y - (top + bottom) / 2) * scale,
      ];
    };
    const line = run.points
      .filter(
        (_, i) =>
          i % Math.ceil(run.points.length / 1200) === 0 ||
          i === run.points.length - 1,
      )
      .map((p) => xy(p).join(","))
      .join(" ");
    return { line, xy };
  }, [run]);
  const overlays = useMemo(
    () => (
      <G>
        {segments?.map((s, i) => (
          <Polyline
            key={i}
            points={s.points.map((p) => xy(p).join(",")).join(" ")}
            fill="none"
            strokeWidth={4}
            strokeDasharray={s.gain < -0.05 ? "6 4" : undefined}
            stroke={
              Math.abs(s.gain) < 0.05 ? c.sub : s.gain > 0 ? c.you : c.warning
            }
          />
        ))}
        {selected && (
          <Polyline
            points={selected.map((p) => xy(p).join(",")).join(" ")}
            fill="none"
            strokeWidth={7}
            stroke={c.ink}
          />
        )}
      </G>
    ),
    [segments, selected, xy, c],
  );
  function marker(p: Fix, name: string, color: string, above: boolean) {
    const [x, y] = xy(p),
      dy = above ? -34 : 14;
    return (
      <G x={x} y={y}>
        <Path
          d={above ? "M-5 -15 L0 -6 L5 -15Z" : "M-5 15 L0 6 L5 15Z"}
          fill={color}
        />
        <Circle r={13} fill={color} opacity={0.2} />
        <Circle r={6} fill={color} stroke={c.bg} strokeWidth={2} />
        <Rect x={-23} y={dy} width={46} height={20} rx={7} fill={color} />
        <Label
          x={0}
          y={dy + 14}
          fontFamily="Inter"
          fontSize={11}
          textAnchor="middle"
          fill={c.onAccent}
        >
          {name}
        </Label>
      </G>
    );
  }
  return (
    <Svg width="100%" height="100%" viewBox="0 0 360 232">
      <Terrain />
      <Polyline
        points={line}
        fill="none"
        stroke={c.bg}
        strokeWidth={8}
        strokeLinejoin="round"
      />
      <Polyline
        points={line}
        fill="none"
        stroke={c.you}
        strokeWidth={3.5}
        strokeLinejoin="round"
      />
      {overlays}
      {runners ? (
        <>
          {marker(runners[1], "Ghost", c.ghost, false)}
          {marker(runners[0], "You", c.you, true)}
        </>
      ) : (
        <>
          {marker(run.points[0], "Start", c.you, true)}
          {marker(run.points[run.points.length - 1], "Finish", c.ink, false)}
        </>
      )}
    </Svg>
  );
}
