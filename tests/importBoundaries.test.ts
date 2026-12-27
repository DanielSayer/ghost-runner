import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveSharedSources } from "../src/imports/sharedSources";
import {
  notifyIncoming,
  receiveDocument,
  takeDocuments,
  takeShareIntent,
} from "../src/imports/incoming";
import {
  stored,
  validClient,
  validSession,
} from "../src/imports/coros/credentials";
import { activities, createMcp } from "../src/imports/coros/corosMcp";

test("only explicit shares request native read feedback, once", () => {
  receiveDocument("FILE:///run.fit");
  assert.equal(takeShareIntent(), false);
  notifyIncoming();
  assert.equal(takeShareIntent(), true);
  assert.equal(takeShareIntent(), false);
  assert.deepEqual(takeDocuments(), ["FILE:///run.fit"]);
});

const file = { shareType: "file", value: "content://shared/run" };
test("failed documents, missing resolutions and bad metadata preserve later shares", async () => {
  const result = await resolveSharedSources(
    ["file:///bad"],
    Array(5).fill(file),
    async () => [
      {},
      { contentUri: "https://example.org/run.fit" },
      { contentUri: "file:///bad", originalName: "bad.fit" },
      { contentUri: "file:///ok", originalName: "ok.fit" },
    ],
    (uri, name) => {
      if (uri === "file:///bad") throw Error();
      return { name: name ?? uri, read: async () => new Uint8Array() };
    },
  );
  assert.deepEqual(
    result.sources.map((s) => s.name),
    ["ok.fit"],
  );
  assert.equal(result.failures.length, 5);
  assert.equal(result.failures[3].name, "bad.fit");
  assert.equal(result.rejected, false);
});

test("an empty or rejected resolver still yields a read failure", async () => {
  for (const resolve of [
    async () => [],
    async () => {
      throw Error();
    },
  ]) {
    const result = await resolveSharedSources([], [file], resolve, () =>
      assert.fail(),
    );
    assert.match(result.failures[0].error, /read/);
  }
});

test("corrupt credentials are ignored while valid sessions can refresh", () => {
  const client = { issuer: "https://mcp.coros.com", clientId: "client" };
  const session = { ...client, access: "access", expires: 1 };
  assert.equal(stored("{", validClient), null);
  assert.equal(validClient({ ...client, clientId: 42 }), false);
  assert.equal(
    validClient({ ...client, issuer: "https://mcp.coros.com.invalid" }),
    false,
  );
  assert.deepEqual(stored(JSON.stringify(session), validSession), session);
  for (const bad of [{ access: "" }, { expires: "123" }, { refresh: 42 }])
    assert.equal(
      stored(JSON.stringify({ ...session, ...bad }), validSession),
      null,
    );
});

test("a partial COROS response warns without dropping readable runs", () => {
  const run = "1. Run 2026-01-01\nLabelId: 123 | SportType: 100";
  const warnings: string[] = [];
  const list = activities(
    run + "\n2. Run\nLabelId: 456 | SportType: 102",
    (message) => warnings.push(message),
  );
  assert.equal(list.length, 1);
  assert.equal(warnings.length, 1);
  assert.throws(
    () => activities(run + "\n2. Run 2026-01-02\nSportType: 103"),
    /Some COROS/,
  );
  assert.equal(activities(run + "\n2. Ride\nSportType: 200").length, 1);
});

test("malformed initialization never triggers an initialized notification", async () => {
  for (const result of [true, {}, { protocolVersion: 1 }]) {
    const methods: string[] = [];
    const api = createMcp(
      "https://test.invalid",
      async () => "token",
      async (_, options) => {
        const { id, method } = JSON.parse(String(options?.body));
        methods.push(method);
        return Response.json({ id, result });
      },
    );
    await assert.rejects(api.list("a", "b"));
    assert.deepEqual(methods, ["initialize"]);
  }
});

test("invalid tool blocks cannot masquerade as an empty list", async () => {
  const api = createMcp(
    "https://test.invalid",
    async () => "token",
    async (_, options) => {
      const { id, method } = JSON.parse(String(options?.body));
      return Response.json({
        id,
        result:
          method === "initialize"
            ? { protocolVersion: "2025-06-18" }
            : { content: [{ type: "text", text: ["(0 records)"] }] },
      });
    },
  );
  await assert.rejects(api.list("a", "b"));
});
