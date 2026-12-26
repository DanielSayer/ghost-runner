export const colours = {
  Mint: "#73EDB7",
  Sky: "#77D4FF",
  Lilac: "#C1A4FF",
  Rose: "#FF95B4",
  Mango: "#FFBD65",
  Snow: "#F0F6FF",
} as const;
export const faces = ["Happy", "Wink", "Focused", "Shades"] as const;
export const hats = ["None", "Headband", "Cap"] as const;
export type Avatar = {
  colour: keyof typeof colours;
  face: (typeof faces)[number];
  hat: (typeof hats)[number];
};
export const original: Avatar = {
  colour: "Mint",
  face: "Happy",
  hat: "Headband",
};
export function decodeAvatar(raw: string | null): Avatar {
  if (raw === null) return original;
  const value = JSON.parse(raw);
  if (
    !value ||
    !Object.hasOwn(colours, value.colour) ||
    typeof value.colour !== "string" ||
    !faces.includes(value.face) ||
    !hats.includes(value.hat)
  )
    throw Error("Invalid avatar");
  return { colour: value.colour, face: value.face, hat: value.hat };
}
