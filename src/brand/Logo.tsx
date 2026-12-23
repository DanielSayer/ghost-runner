import Svg, { Path } from "react-native-svg";
import { Row, T, useTheme } from "../ui/theme";
import mark from "./mark.json";

export function Mark({
  size = 24,
  color,
  eyes,
  outline,
}: {
  size?: number;
  color?: string;
  eyes?: string;
  outline?: string;
}) {
  const c = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      {outline && (
        <Path
          d={mark.body}
          stroke={outline}
          strokeWidth={5}
          strokeLinejoin="round"
        />
      )}
      <Path d={mark.body} fill={color ?? c.you} />
      <Path
        d={mark.eyes}
        stroke={eyes ?? c.bg}
        strokeWidth={3.6}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function Lockup() {
  return (
    <Row style={{ gap: 9, justifyContent: "flex-start", flexShrink: 1 }}>
      <Mark size={28} />
      <T weight="bold" size={18} style={{ letterSpacing: -0.4 }}>
        Ghost Runner
      </T>
    </Row>
  );
}
