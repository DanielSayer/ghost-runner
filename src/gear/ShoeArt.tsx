import Svg, { Path, G } from "react-native-svg";
import { useTheme } from "../ui/theme";

export function ShoeArt({
  width = 100,
  color,
}: {
  width?: number;
  color?: string;
}) {
  const c = useTheme();
  const accent = color ?? c.you;
  return (
    <Svg width={width} height={width * 0.6} viewBox="0 0 140 84">
      <G
        transform="rotate(-9 70 42)"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <Path
          d="M15 51 22 16Q23 11 28 16Q40 31 55 20L61 10Q64 6 68 10L92 34Q99 41 120 46Q130 48 132 58L108 66H24Z"
          fill={accent}
        />
        <Path
          d="M14 49Q42 50 63 56Q102 66 132 54Q138 59 131 64Q119 73 89 73L20 66Q10 64 14 49Z"
          fill={c.ink}
          stroke={c.panel}
          strokeWidth={3}
        />
        <Path
          d="M61 24L69 19M69 32L77 27M77 40L85 35M19 38Q32 38 40 49"
          fill="none"
          stroke={c.onAccent}
          strokeWidth={4}
        />
        <Path
          d="M42 39L55 34L53 40L68 37L49 51L50 44L40 46Z"
          fill={c.onAccent}
        />
        <Path
          d="M26 60L38 61M46 62L53 63M95 67L112 65"
          stroke={c.panel}
          strokeWidth={3}
        />
      </G>
    </Svg>
  );
}
