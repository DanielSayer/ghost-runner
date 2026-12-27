import assert from "node:assert/strict";
import { test } from "node:test";
import { filmMessage } from "../src/share/filmBridge";

test("a film can finish only after receiving video data", () => {
  const chunks: string[] = [];
  const done = JSON.stringify({ done: true });
  assert.throws(() => filmMessage(done, chunks));
  for (const chunk of ["YWJj", "ZA=="]) {
    const message = filmMessage(JSON.stringify({ chunk }), chunks);
    assert.ok("chunk" in message);
    chunks.push(message.chunk);
  }
  assert.deepEqual(filmMessage(done, chunks), { done: true });
  assert.throws(() => filmMessage('{"chunk":"YWJj"}', chunks));
});

test("invalid bridge messages fail instead of leaving video creation busy", () => {
  for (const value of [
    null,
    {},
    { done: false },
    { ready: true, progress: 0 },
    { progress: "50" },
    { progress: -1 },
    { progress: 101 },
    { chunk: "" },
    { chunk: " !!!" },
    { chunk: "AAA" },
  ])
    assert.throws(() => filmMessage(JSON.stringify(value), []));
  for (const value of [
    { ready: true },
    { progress: 0 },
    { progress: 100 },
    { error: true },
  ])
    assert.deepEqual(filmMessage(JSON.stringify(value), []), value);
});
