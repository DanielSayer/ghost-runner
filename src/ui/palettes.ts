const base = {
  radius: 20,
  body: "Figtree-Medium",
  semi: "Figtree-SemiBold",
  bold: "Figtree-Bold",
};
const dark = {
  ...base,
  dark: true,
  destructive: "#FF8077",
  warning: "#FFAD94",
  zones: ["#98A1B2", "#65B6FF", "#52DBAF", "#D0FC50", "#FFB55C", "#FF757B"],
};
const light = {
  ...base,
  dark: false,
  destructive: "#B72136",
  warning: "#994014",
  zones: ["#586579", "#195BAC", "#007357", "#596800", "#A44C00", "#BB2533"],
};
export const palettes = [
  {
    ...dark,
    name: "Pacer",
    bg: "#0E1114",
    panel: "#1A1E23",
    line: "#2B3138",
    ink: "#F5F7F6",
    sub: "#A6AEB6",
    you: "#6FE7B0",
    ghost: "#BEA2FF",
    onAccent: "#0C1712",
    terrain: "#16241F",
    contour: "#3C5C4F",
    water: "#14364C",
  },
  {
    ...dark,
    name: "Splits",
    bg: "#08090A",
    panel: "#141618",
    line: "#2A2E32",
    ink: "#F4F5F5",
    sub: "#9DA4AA",
    you: "#FF7A59",
    ghost: "#6CC8FF",
    onAccent: "#160805",
    terrain: "#111517",
    contour: "#323B40",
    water: "#12293A",
  },
  {
    ...light,
    name: "Daybreak",
    bg: "#F3F5F9",
    panel: "#FFFFFF",
    line: "#DFE4EC",
    ink: "#141B2B",
    sub: "#566076",
    you: "#3049D8",
    ghost: "#B23A5E",
    onAccent: "#FFFFFF",
    terrain: "#E6ECF7",
    contour: "#B4C2DD",
    water: "#B9D6F2",
  },
  {
    ...dark,
    name: "Contour",
    bg: "#12150F",
    panel: "#1D2119",
    line: "#343A2C",
    ink: "#F4F1E6",
    sub: "#B0B09C",
    you: "#F2B45A",
    ghost: "#8FD0C0",
    onAccent: "#1B1305",
    terrain: "#20291C",
    contour: "#5B6D46",
    water: "#1B3A40",
  },
  {
    ...dark,
    name: "Echo",
    bg: "#100E1A",
    panel: "#1C192A",
    line: "#322D47",
    ink: "#F6F3FF",
    sub: "#B0A9C6",
    you: "#FFA3C4",
    ghost: "#8FB4FF",
    onAccent: "#1D0A13",
    terrain: "#1D1A33",
    contour: "#4A4378",
    water: "#1A2F57",
  },
];
export type Palette = (typeof palettes)[number];
/** An accent wash for tags and quiet buttons. */
export const tint = (color: string) => color + "24";

// Themes saved before the Pacer redesign keep their light or dark character.
const retired: Record<string, string> = {
  Tide: "Splits",
  Ember: "Splits",
  Orchid: "Echo",
  Glacier: "Daybreak",
  Dune: "Daybreak",
  Fern: "Daybreak",
  Lilac: "Daybreak",
};
export function savedPalette(name: string | null) {
  const current = retired[name ?? ""] ?? name;
  return palettes.find((p) => p.name === current) ?? palettes[0];
}
