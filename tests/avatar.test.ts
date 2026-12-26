import test from "node:test";
import assert from "node:assert/strict";
import {
  colours,
  faces,
  hats,
  original,
  decodeAvatar,
} from "../src/profile/avatar";

test("new profiles start with a ghost and every combination round-trips", () => {
  assert.deepEqual(decodeAvatar(null), original);
  for (const colour of Object.keys(colours))
    for (const face of faces)
      for (const hat of hats) {
        const avatar = { colour, face, hat };
        assert.deepEqual(decodeAvatar(JSON.stringify(avatar)), avatar);
      }
});
test("invalid profile data cannot supply arbitrary SVG values", () => {
  for (const invalid of [
    { colour: "constructor" },
    { colour: "url(#invalid)" },
    { hat: null },
    { face: "Unknown" },
  ]) {
    assert.throws(() =>
      decodeAvatar(JSON.stringify({ ...original, ...invalid })),
    );
  }
  assert.throws(() => decodeAvatar("invalid"));
});
