// With Expo running, use npx tsx scripts/checkAchievements.ts [origin].
// A fresh browser context keeps this independent of the runner's library.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

function synthetic(day: number, seconds: number) {
  const points = Array.from({ length: 501 }, (_, i) => {
    const time = new Date(
      Date.UTC(2025, 11, day, 1, 0, i * seconds),
    ).toISOString();
    return `<trkpt lat="0" lon="${i / 11119}"><time>${time}</time></trkpt>`;
  });
  return {
    name: `run-${day}.gpx`,
    mimeType: "application/gpx+xml",
    buffer: Buffer.from(
      `<gpx version="1.1"><trk><trkseg>${points.join("")}</trkseg></trk></gpx>`,
    ),
  };
}
async function main() {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    const errors: Error[] = [];
    page.on("pageerror", (e) => errors.push(e));
    const tap = (name: string) =>
      page.getByRole("button", { name, exact: true }).first().click();
    await page.goto(process.argv[2] ?? "http://localhost:8081/");
    const tab = (name: string) => page.getByRole("tab", { name }).click();
    await tab("Profile");
    await tap("Settings");
    await page.getByText("Appearance", { exact: true }).waitFor();
    await tap("Back");
    await tap("Achievements");
    await page.getByText("Import a run to earn your first medal.").waitFor();
    await tap("Back");
    await tab("Home");
    // The preloaded Courses empty card used to crash Home on web.
    await page
      .getByText("Import a run to see its course.", { exact: false })
      .waitFor({ state: "attached" });
    await tap("Import runs");
    const picker = page.waitForEvent("filechooser");
    await tap("Choose files");
    await (await picker).setFiles([synthetic(24, 4), synthetic(25, 3)]);
    await tap("View achievements");
    await page.getByRole("button", { name: "This run", exact: true }).waitFor();
    await tap("Recent");
    await tap("Ghostbuster, earned");
    await tap("Pin to cabinet");
    await tap("Close");
    await tap("Share cabinet");
    const download = page.waitForEvent("download");
    await tap("Download PNG");
    const stream = await (await download).createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(chunk);
    const png = Buffer.concat(chunks);
    assert.equal(png.toString("ascii", 1, 4), "PNG");
    assert.equal(png.readUInt32BE(16), 1080);
    assert.equal(png.readUInt32BE(20), 1080);
    await tap("Close");
    await tap("Ghostbuster");
    await tap("Replay race");
    await page.waitForURL("**/replay");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
