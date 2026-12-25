import { Direction } from "./Direction";
import { useRef, memo } from "react";
import { Animated, PanResponder, View } from "react-native";
import Svg, { Path, Circle, G } from "react-native-svg";
import { useTheme } from "../ui/theme";
import type { Props } from "./view";
import { historyLines, type XY } from "./atlas";

// Expo Go and web: move one composite during drags, redraw on release.
export default memo(function Canvas({
  view,
  size,
  scene,
  through,
  passes,
  colors,
  markers,
  direction,
  move,
  tap,
}: Props) {
  const c = useTheme(),
    offset = useRef(new Animated.ValueXY()).current;
  const {
      center: [x, y],
      scale,
    } = view,
    { width, height } = size;
  const px = ([u, v]: XY) => [
    (u - x) / scale + width / 2,
    (y - v) / scale + height / 2,
  ];
  const bands =
    scene &&
    (through !== undefined
      ? historyLines(scene, through, passes)
      : passes
        ? scene.passLines
        : scene.lines);
  const reset = () => offset.setValue({ x: 0, y: 0 });
  const gestures = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderMove: (_, g) => offset.setValue({ x: g.dx, y: g.dy }),
    onPanResponderTerminate: reset,
    onPanResponderRelease: (e, g) => {
      reset();
      if (Math.hypot(g.dx, g.dy) > 5)
        move({ center: [x - g.dx * scale, y + g.dy * scale], scale });
      else
        tap([
          x + (e.nativeEvent.locationX - width / 2) * scale,
          y - (e.nativeEvent.locationY - height / 2) * scale,
        ]);
    },
  });
  return (
    <View
      style={{ flex: 1, overflow: "hidden", backgroundColor: c.panel }}
      {...gestures.panHandlers}
    >
      <Animated.View
        pointerEvents="none"
        style={{ transform: offset.getTranslateTransform() }}
      >
        <Svg width={width} height={height}>
          {bands?.map((lines, i) => {
            if (!lines.length) return null;
            const d = lines
              .map(([a, b]) => "M" + px(a).join(" ") + "L" + px(b).join(" "))
              .join("");
            return (
              <G key={i} stroke={colors[i]} strokeLinecap="round" fill="none">
                <Path d={d} strokeWidth={12} strokeOpacity={0.09} />
                <Path d={d} strokeWidth={7} strokeOpacity={0.18} />
                <Path d={d} strokeWidth={3.2} />
              </G>
            );
          })}
          {direction && (
            <Direction run={direction}>
              {(point) => (
                <Circle
                  cx={px(point)[0]}
                  cy={px(point)[1]}
                  r={6}
                  fill={c.bg}
                  stroke={c.ink}
                  strokeWidth={3}
                />
              )}
            </Direction>
          )}
          {markers.map((m, i) => (
            <Circle
              key={i}
              cx={px(m)[0]}
              cy={px(m)[1]}
              r={7}
              stroke={c.bg}
              strokeWidth={2}
              fill={c.ghost}
            />
          ))}
        </Svg>
      </Animated.View>
    </View>
  );
});
