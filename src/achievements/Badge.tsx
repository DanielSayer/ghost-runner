import Svg, { Circle, G, Path, Polygon } from "react-native-svg";
import mark from "../brand/mark.json";
import { useTheme } from "../ui/theme";
import { series } from "./catalogue";
import type { Medal } from "./ledger";

const gems = [
  ["#FFD1A0", "#E29056", "#A15733", "#51291E"],
  ["#EFFAFF", "#BBCFDB", "#778B9D", "#23374B"],
  ["#FFF4B3", "#FFCC52", "#E6952C", "#623911"],
  ["#B9FFE3", "#52E6AB", "#14A580", "#094535"],
  ["#D0F5FF", "#6DCBFF", "#3283DC", "#11356C"],
  ["#F2DFFF", "#C6A5FF", "#9158EA", "#412681"],
  ["#FFD2DB", "#FF7E97", "#D93766", "#691433"],
  ["#FFF1D3", "#FFAF75", "#FF6955", "#822632"],
];
const symbols = {
  tree: "M24 4L10 22H16L6 36H42L32 22H38ZM24 36V44",
  gift: "M6 19H42V41H6ZM4 12H44V19H4ZM24 12V41M24 12C4 12 15 -5 24 12C33 -5 44 12 24 12",
  moon: "M36 34A19 19 0 0 1 15 7A19 19 0 1 0 39 34ZM34 7V17M29 12H39",
  sun: "M24 14A10 10 0 1 0 24.01 14M24 4V8M24 40V44M4 24H8M40 24H44M10 10L13 13M35 35L38 38M10 38L13 35M35 13L38 10",
  target: "M24 5A19 19 0 1 0 24.01 5M24 14A10 10 0 1 0 24.01 14M24 23V25",
  globe: "M24 5A19 19 0 1 0 24.01 5M24 5Q6 24 24 43Q42 24 24 5M5 24H43",
  trophy:
    "M13 7H35V18Q35 32 24 32Q13 32 13 18ZM13 11H5Q5 26 14 24M35 11H43Q43 26 34 24M24 32V41M15 42H33",
  road: "M8 42L18 6M40 42L30 6M24 8V14M24 22V28M24 36V42",
  mountain: "M3 39L18 10L27 27L33 17L45 39ZM13 20L18 24L23 20",
  time: "M24 6A18 18 0 1 0 24.1 6M24 13V25L32 30",
  calendar: "M7 11H41V41H7ZM7 20H41M15 6V15M33 6V15M17 30L22 35L32 25",
  speed: "M28 4L8 28H21L19 44L40 19H26Z",
  star: "M24 4L30 17L44 19L34 29L36 43L24 36L12 43L14 29L4 19L18 17Z",
  pace: "M3 25H12L19 9L28 40L35 18L39 25H45",
  flag: "M9 43V7C20 0 25 16 40 8V28C26 36 19 20 9 27",
  secret: "M14 16C14 3 35 3 35 16C35 25 24 23 24 31M24 39V40",
  heart: "M24 41L7 24C-3 9 15 0 24 14C33 0 51 9 41 24Z",
};
function emblem(m: Medal) {
  if (m.family === "Total runs") return symbols.trophy;
  if (
    [
      "Sleigh Bells",
      "Christmas Spirit",
      "Festive Season",
      "The Nightmare Before Christmas",
    ].includes(m.title)
  )
    return symbols.tree;
  if (["Happy Birthday to Me", "Unboxing"].includes(m.title))
    return symbols.gift;
  if (
    [
      "Night Owl",
      "After Hours",
      "The Witching Hour",
      "Cinderella",
      "While You Were Sleeping",
    ].includes(m.title)
  )
    return symbols.moon;
  if (["Rise and Grind", "Early Bird", "Lunch Break"].includes(m.title))
    return symbols.sun;
  if (
    [
      "Far From Home",
      "Frequent Flyer",
      "Two Hemispheres",
      "A Small World",
      "Halfway Around the World",
    ].includes(m.title)
  )
    return symbols.globe;
  if (
    ["Right on the Money", "Nailed It", "Perfectly Balanced"].includes(m.title)
  )
    return symbols.target;
  if (m.category === "Ghosts" || m.family === "Ghost wins") return;
  if (m.category === "Secrets") return m.run ? symbols.star : symbols.secret;
  if (m.category === "Calendar") return symbols.calendar;
  if (m.category === "Courses" || m.family === "Exploration")
    return symbols.flag;
  if (m.category === "Speed") return symbols.speed;
  if (m.category === "Consistency") return symbols.heart;
  if (m.category === "Pacing") return symbols.pace;
  if (m.unit === "m") return symbols.mountain;
  if (m.category === "Time of day" || m.unit === "hours") return symbols.time;
  return symbols.road;
}
const vertex = (i: number, r: number) => [
  50 + r * Math.sin((i * Math.PI) / 5),
  50 - r * Math.cos((i * Math.PI) / 5),
];
const polygon = (r: number) =>
  Array.from({ length: 10 }, (_, i) => vertex(i, r))
    .flat()
    .join(" ");
export function rarity(m: Medal) {
  const tiers = Object.values(series).find(
    ([family]) => family === m.family,
  )?.[2].length;
  const rank = tiers
    ? Math.floor((4 * m.tier) / (tiers - 1))
    : [
          "Completionist",
          "The Holy Grail",
          "Leap of Faith",
          "A Year in the Making",
          "Speed Demon",
        ].includes(m.title)
      ? 4
      : m.category === "Secrets" || m.category === "Ghosts"
        ? 2
        : m.category === "Speed" || m.target >= 10
          ? 3
          : 1;
  return ["Common", "Uncommon", "Rare", "Epic", "Legendary"][rank];
}
export function Jewel({ medal: m }: { medal: Medal }) {
  const c = useTheme();
  const seed = Array.from(m.title).reduce((n, ch) => n + ch.charCodeAt(0), 0);
  const [light, base, shadow, ink] = m.run
    ? gems[m.category === "Milestones" ? Math.min(7, m.tier) : seed % 8]
    : [c.sub, c.line, c.bg, c.sub];
  const path = emblem(m);
  return (
    <G>
      <Polygon points={polygon(48)} fill={base} />
      {Array.from({ length: 10 }, (_, i) => (
        <Polygon
          key={i}
          points={[
            ...vertex(i, 48),
            ...vertex(i + 1, 48),
            ...vertex(i + 1, 37),
            ...vertex(i, 37),
          ].join(" ")}
          fill={
            [light, base, shadow, ink, shadow, ink, shadow, base, light, base][
              i
            ]
          }
          opacity={i === 3 || i === 5 ? 0.5 : 0.88}
        />
      ))}
      <Polygon
        points={polygon(37)}
        stroke={light}
        strokeWidth={1.3}
        fill={base}
      />
      <Polygon
        points={polygon(33)}
        stroke={ink}
        strokeWidth={1.1}
        opacity={0.45}
        fill="none"
      />
      <G transform="translate(26 24)">
        {path ? (
          <Path
            d={path}
            stroke={ink}
            fill="none"
            strokeWidth={4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <>
            <Path d={mark.body} fill={ink} />
            <Path
              d={mark.eyes}
              stroke={light}
              strokeLinecap="round"
              strokeWidth={4}
            />
          </>
        )}
      </G>
      {[0, 1, 2].map((i) => (
        <Circle key={i} cx={44 + i * 6} cy={75} r={1.55} fill={ink} />
      ))}
      {m.run && (
        <Path
          d="M20 8L22 16L30 18L22 20L20 28L18 20L10 18L18 16Z"
          fill="#fff"
        />
      )}
    </G>
  );
}
export function Badge({ medal, size = 72 }: { medal: Medal; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Jewel medal={medal} />
    </Svg>
  );
}
