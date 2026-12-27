import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveSharedSources } from "../src/imports/sharedSources";

const source = (uri: string, name = uri, size?: number) => ({
  name,
  size,
  read: async () => new Uint8Array(),
});

test("mixed shares import local documents and files without resolving links", async () => {
  let resolutions = 0;
  const { sources, rejected } = await resolveSharedSources(
    ["file:///document.gpx"],
    [
      { shareType: "file", value: "content://share/run.fit" },
      { shareType: "url", value: "https://example.com/run.fit" },
    ],
    async () => {
      resolutions++;
      return [];
    },
    source,
  );
  assert.equal(resolutions, 0);
  assert.deepEqual(
    sources.map((s) => s.name),
    ["file:///document.gpx", "content://share/run.fit"],
  );
  assert.equal(rejected, true);
});

test("file-only shares retain resolved activity names and sizes", async () => {
  const uris: string[] = [];
  const { sources, rejected } = await resolveSharedSources(
    [],
    [{ shareType: "file", value: "content://share/run" }],
    async () => [
      {
        contentUri: "file:///cached",
        originalName: "run.fit",
        contentSize: 42,
      },
    ],
    (uri, name, size) => {
      uris.push(uri);
      return source(uri, name, size);
    },
  );
  assert.deepEqual(uris, ["file:///cached"]);
  assert.equal(sources[0].name, "run.fit");
  assert.equal(sources[0].size, 42);
  assert.equal(rejected, false);
});
