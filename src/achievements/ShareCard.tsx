import { Platform } from "react-native";
import { Circle, G, Path, Rect, Text } from "react-native-svg";
import { useTheme } from "../ui/theme";
import { ImageShare } from "../share/ImageShare";
import mark from "../brand/mark.json";
import { Jewel, rarity } from "./Badge";
import type { Medal } from "./ledger";

function wrap(text: string, limit: number) {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines.at(-1);
    if (!last || last.length + word.length >= limit) lines.push(word);
    else lines[lines.length - 1] += " " + word;
  }
  return lines;
}
export function ShareCard({
  medals,
  stats,
  close,
}: {
  medals: Medal[];
  stats?: { earned: number; runs: number; km: number };
  close: () => void;
}) {
  const c = useTheme();
  return (
    <ImageShare
      title={stats ? "Share cabinet" : "Share medal"}
      caption={
        stats
          ? "Includes the medals shown and lifetime totals."
          : "Only the medal and its challenge are included."
      }
      close={close}
    >
      {(height) => {
        const mid = height / 2,
          story = height > 1080;
        const m = medals[0],
          single = !stats;
        const centre = mid - (story ? 110 : 68);
        const diameter = single
          ? story
            ? 600
            : 446
          : medals.length === 3
            ? 292
            : medals.length === 2
              ? 382
              : 420;
        function label(
          text: string,
          x: number,
          y: number,
          fontSize: number,
          fill = c.ink,
        ) {
          return (
            <Text
              key={text + y + x}
              x={x}
              y={y}
              fontFamily={Platform.OS === "web" ? "Arial" : c.bold}
              fontWeight={Platform.OS === "web" ? "bold" : "normal"}
              fontSize={fontSize}
              textAnchor="middle"
              fill={fill}
            >
              {text}
            </Text>
          );
        }
        return (
          <G>
            {" "}
            {Array.from({ length: 19 }, (_, i) => (
              <Circle
                key={i}
                cx={540}
                cy={centre}
                r={245 + 37 * i}
                stroke={c.ghost}
                strokeWidth={2.5}
                opacity={0.15}
                fill="none"
              />
            ))}
            <Rect width={1080} height={story ? 395 : 186} fill={c.bg} />
            <G
              transform={"translate(349 " + (story ? 230 : 66) + ") scale(1.3)"}
            >
              <Path d={mark.body} fill={c.you} />
              <Path
                d={mark.eyes}
                stroke={c.bg}
                strokeWidth={3.5}
                strokeLinecap="round"
              />
            </G>
            {label("Ghost Runner", 582, story ? 277 : 113, 47)}
            {label(
              single
                ? rarity(m).toUpperCase() + "   /   " + m.category.toUpperCase()
                : "T R O P H Y    C A B I N E T",
              540,
              story ? 372 : 177,
              29,
              c.you,
            )}
            {medals.map((item, i) => {
              const x = 540 + (i - (medals.length - 1) / 2) * (diameter + 40);
              return (
                <G key={item.title}>
                  <G
                    transform={
                      "translate(" +
                      (x - diameter / 2) +
                      " " +
                      (centre - diameter / 2) +
                      ") scale(" +
                      diameter / 100 +
                      ")"
                    }
                  >
                    <Jewel medal={item} />
                  </G>
                  {stats &&
                    wrap(item.title, 15).map((line, j) =>
                      label(
                        line,
                        x,
                        centre + diameter / 2 + 48 + j * 40,
                        Math.min(34, Math.floor(460 / line.length)),
                      ),
                    )}
                </G>
              );
            })}
            {single ? (
              <G>
                {label(
                  m.title,
                  540,
                  centre + diameter / 2 + 104,
                  Math.min(77, Math.floor(1480 / m.title.length)),
                )}
                {wrap(m.description, 42).map((line, j) =>
                  label(
                    line,
                    540,
                    centre + diameter / 2 + 188 + j * 53,
                    Math.min(41, Math.floor(1610 / line.length)),
                    c.sub,
                  ),
                )}
              </G>
            ) : (
              <G>
                {[
                  [stats.km.toFixed(1), "KM"],
                  [String(stats.runs), "RUNS"],
                  [String(stats.earned), "MEDALS"],
                ].map(([number, unit], i) => (
                  <G key={unit}>
                    {label(
                      number,
                      218 + i * 322,
                      mid + (story ? 480 : 369),
                      Math.min(74, Math.floor(460 / number.length)),
                    )}
                    {label(
                      unit,
                      218 + i * 322,
                      mid + (story ? 541 : 425),
                      31,
                      c.you,
                    )}
                  </G>
                ))}
              </G>
            )}
          </G>
        );
      }}
    </ImageShare>
  );
}
