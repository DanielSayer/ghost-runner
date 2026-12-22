import type { Palette } from "../ui/palettes";
// Only built-in palette values are interpolated into the offline HTML.
export function themedFilm(html: string, palette: Palette) {
  return html.replace("__FILM_PALETTE__", JSON.stringify(palette));
}
