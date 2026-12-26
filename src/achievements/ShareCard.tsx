import { useRef, useState } from "react";
import { Platform, ScrollView, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, G, Path, Rect, Text } from "react-native-svg";
import { Share2, X } from "lucide-react-native";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { toByteArray } from "base64-js";
import { Sheet } from "../ui/Sheet";
import { Action, IconButton, Row, Segmented, T, useTheme } from "../ui/theme";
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
function raster(svg: Svg, height: number) {
  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => reject(Error()), 10000);
    svg.toDataURL(
      (data) => {
        clearTimeout(timer);
        if (data) resolve(data.replace(/\s/g, ""));
        else reject(Error());
      },
      { width: 1080, height },
    );
  });
}
async function send(svg: Svg, height: number) {
  const data = await raster(svg, height);
  if (Platform.OS === "web") {
    const link = document.createElement("a");
    link.href = "data:image/png;base64," + data;
    link.download = "ghost-runner.png";
    link.click();
    return;
  }
  if (!(await Sharing.isAvailableAsync())) throw Error();
  const file = new File(Paths.cache, "ghost-medal-" + Date.now() + ".png");
  try {
    file.create();
    file.write(toByteArray(data));
    await Sharing.shareAsync(file.uri, {
      mimeType: "image/png",
      UTI: "public.png",
    });
  } finally {
    if (file.exists) file.delete();
  }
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
  const [height, set] = useState(1080),
    [busy, working] = useState(false),
    [error, fail] = useState(false);
  const svg = useRef<Svg>(null),
    c = useTheme(),
    screen = useWindowDimensions(),
    insets = useSafeAreaInsets();
  const size = Math.floor(
    Math.min(
      screen.width - 56,
      420,
      ((screen.height - insets.bottom - 268) * 1080) / height,
    ),
  );
  const w = Math.max(160, size),
    mid = height / 2,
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
  async function share() {
    if (!svg.current || busy) return;
    working(true);
    fail(false);
    try {
      await send(svg.current, height);
    } catch {
      fail(true);
    } finally {
      working(false);
    }
  }
  return (
    <Sheet
      close={close}
      locked={busy}
      header={(dismiss) => (
        <Row>
          <T display size={20}>
            {single ? "Share medal" : "Share cabinet"}
          </T>
          <IconButton label="Close" bare icon={X} press={() => dismiss()} />
        </Row>
      )}
    >
      {() => (
        <ScrollView
          contentContainerStyle={{
            gap: 14,
            paddingHorizontal: 20,
            paddingBottom: insets.bottom + 18,
          }}
        >
          <Segmented
            role="radio"
            options={[
              { value: 1080, text: "Post · 1:1" },
              { value: 1920, text: "Story · 9:16" },
            ]}
            value={height}
            change={(n) => {
              if (!busy) set(n);
            }}
          />
          <Svg
            ref={svg}
            width={w}
            height={(w * height) / 1080}
            viewBox={"0 0 1080 " + height}
            style={{ alignSelf: "center" }}
          >
            <Rect width={1080} height={height} fill={c.bg} />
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
          </Svg>
          <T color={c.sub} style={{ textAlign: "center" }}>
            {stats
              ? "Includes the medals shown and lifetime totals."
              : "Only the medal and its challenge are included."}
          </T>
          {error && (
            <T color={c.warning}>
              Couldn’t share the image. Try again or take a screenshot.
            </T>
          )}
          <Action
            icon={Share2}
            kind="primary"
            loading={busy}
            disabled={busy}
            label={Platform.OS === "web" ? "Download PNG" : "Share image"}
            press={share}
          />
        </ScrollView>
      )}
    </Sheet>
  );
}
