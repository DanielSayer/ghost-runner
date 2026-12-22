import { chromium } from "playwright-core";
import { writeFileSync } from "node:fs";
import { story } from "../src/share/story";
import { example } from "./shareExample";
async function main() {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    page.on("pageerror", console.error);
    await page.setContent(require("./filmHtml")());
    const film = await page.evaluate(
      async (data) => {
        const player = window as unknown as {
          preview: (data: unknown) => Promise<void>;
          renderFilm: (data: unknown) => Promise<string>;
        };
        await player.preview(data);
        return player.renderFilm(data);
      },
      story(...example),
    );
    writeFileSync(process.argv[2], Buffer.from(film, "base64"));
  } finally {
    await browser.close();
  }
}
void main();
