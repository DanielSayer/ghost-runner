// Regenerate the app icons from the brand mark: npx tsx scripts/brandIcons.ts
import { chromium } from "playwright-core";
import mark from "../src/brand/mark.json";
import { palettes } from "../src/ui/palettes";

const { bg, you } = palettes[0];
function art(size: number, share: number, fill: string, background?: string) {
  const scale = (size * share) / 48;
  const inset = (size - 48 * scale) / 2;
  // The eyes are cut out so the monochrome icon survives system tinting.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" style="display:block">
    <mask id="eyes" maskUnits="userSpaceOnUse" x="0" y="0" width="48" height="48"><path fill="#fff" d="M0 0h48v48H0z"/><path d="${mark.eyes}" stroke="#000" stroke-width="3.6" stroke-linecap="round"/></mask>
    ${background ? `<path fill="${background}" d="M0 0h${size}v${size}H0z"/>` : ""}
    <path mask="url(#eyes)" transform="translate(${inset} ${inset}) scale(${scale})" d="${mark.body}" fill="${fill}"/></svg>`;
}
async function main() {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (const [file, size, svg] of [
      ["icon", 1024, art(1024, 0.66, you, bg)],
      // Launchers can mask everything outside the middle two thirds.
      ["android-icon-foreground", 1024, art(1024, 0.48, you)],
      ["android-icon-monochrome", 1024, art(1024, 0.48, "#fff")],
      // Android status bars draw the alpha channel at 24 dp.
      ["notification-icon", 96, art(96, 0.9, "#fff")],
      ["splash-icon", 1024, art(1024, 0.48, you)],
      ["favicon", 48, art(48, 0.96, you)],
    ] as const) {
      const page = await browser.newPage({
        viewport: { width: size, height: size },
      });
      await page.setContent(`<body style="margin:0">${svg}`);
      await page.screenshot({
        path: `assets/${file}.png`,
        omitBackground: true,
      });
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
void main();
