import { test } from "node:test";
import { Encoder } from "@garmin/fitsdk";
import { callback } from "../src/imports/coros/corosCallback";
import { batch, courses } from "../src/library/catalog";
import assert from "node:assert/strict";
import { activities, createMcp, recording } from "../src/imports/coros/corosMcp";
import { providerProgress, selectedSources } from "../src/imports/activityProvider";
import { readSources } from "../src/imports/importFiles";

test("provider progress distinguishes connecting from browse and import messages", () => {
  assert.deepEqual(providerProgress("connect", "Old import"), {
    connecting: true,
    message: "",
  });
  assert.deepEqual(providerProgress("idle"), { connecting: false, message: "" });
  assert.deepEqual(providerProgress("browse"), {
    connecting: false,
    message: "Finding runs…",
  });
  assert.equal(providerProgress("import", "1 of 2").message, "1 of 2");
});

test("authorisation accepts only a single matching state on the callback path", () => {
  const read = (path: string) =>
    callback("GET " + path + " HTTP/1.1\r\n", "expected");
  assert.equal(read("/coros?state=foreign&code=abc"), undefined);
  assert.equal(read("/other?state=expected&code=abc"), undefined);
  assert.equal(read("/coros?state=expected&state=foreign&code=abc"), undefined);
  assert.deepEqual(read("/coros?state=expected&error=access_denied"), {
    denied: true,
  });
  assert.deepEqual(read("/coros?state=expected&code=a%2Bb"), {
    denied: false,
    code: "a+b",
  });
});

test("selected FIT resources become replayable runs and duplicate imports are skipped", async () => {
  const provider = {
    name: "COROS",
    connect: async () => true,
    connected: async () => true,
    disconnect: async () => {},
    list: async () => [],
    async recording(activity: { id: string }) {
      const encoder = new Encoder();
      for (let i = 0; i < 100; i++) {
        const record = {
          mesgNum: 20,
          timestamp: new Date(
            1700000000000 + Number(activity.id) * 86400000 + i * 5000,
          ),
          positionLat: 0,
          positionLong: i * 1500,
        };
        encoder.writeMesg(record);
      }
      return recording({
        content: [
          {
            type: "resource",
            resource: { blob: Buffer.from(encoder.close()).toString("base64") },
          },
        ],
      });
    },
  };
  const runs = [1, 2].map((n) => ({
    id: String(n),
    date: "2026-01-0" + n,
    description: "Run",
  }));
  const files = await readSources(selectedSources(provider, runs));
  const first = batch([], files);
  assert.equal(courses(first.runs)[0].runs.length, 2);
  assert.deepEqual(
    batch(first.runs, files).outcomes.map((o) => o.status),
    ["Already saved", "Already saved"],
  );
});

const sample =
  "Sport Records — 2026-01-01 to 2026-01-07 (1 records)\n========================\n\n1. Outdoor Run — 2026-01-02\n   Location: Sample\n   Time Window: startTimestamp=123 | endTimestamp=456\n   Duration: 0:24:00 | Distance: 5.00 km\n   LabelId: 987654321011121314 | SportType: 100";
test("COROS text preserves large identifiers and distinguishes empty from changed formats", () => {
  assert.deepEqual(activities(sample), [
    {
      id: "100:987654321011121314",
      start: 123,
      end: 456,
      date: "2026-01-02",
      description: "Outdoor Run · 5.00 km · 0:24:00",
    },
  ]);
  assert.deepEqual(activities("Sport Records — dates (0 records)"), []);
  assert.throws(() => activities("unrecognised response"), /run list/);
  assert.throws(
    () =>
      recording({ content: [{ type: "text", text: "https://example.org" }] }),
    /recording/,
  );
});

test("initialise once, list without exporting, then request only the selected activity", async () => {
  const list =
    sample.replace("(1 records)", "(2 records)") +
    "\n\n2. Trail Run - 2026-01-03\n   LabelId: 987654321011121315 | SportType: 102";
  const calls: string[] = [];
  const api = createMcp(
    "https://test.invalid/mcp",
    async () => "token",
    async (_, opts) => {
      const { method, id, params } = JSON.parse(String(opts?.body));
      const headers = new Headers(opts?.headers);
      assert.equal(headers.get("authorization"), "Bearer token");
      calls.push(params.name ?? method);
      if (method === "initialize")
        return Response.json(
          { id, result: { protocolVersion: "2025-06-18" } },
          { headers: { "Mcp-Session-Id": "one" } },
        );
      assert.equal(headers.get("mcp-session-id"), "one");
      if (method === "notifications/initialized")
        return new Response(null, { status: 202 });
      assert.equal(method, "tools/call");
      if (params.name === "querySportRecords") {
        assert.deepEqual(params.arguments.sportTypeCodes, [100, 101, 102, 103]);
        return new Response(
          "event: message\r\ndata: " +
            JSON.stringify({
              id,
              result: {
                content: [{ type: "text", text: JSON.stringify(list) }],
              },
            }) +
            "\r\n\r\n",
        );
      }
      assert.equal(params.name, "downloadActivityFitFiles");
      assert.deepEqual(params.arguments, {
        labelId: "987654321011121315",
        sportType: 102,
        limit: 1,
      });
      return Response.json({
        id,
        result: { content: [{ type: "resource", resource: { blob: "AQID" } }] },
      });
    },
  );
  const runs = await api.list("20260101", "20260107");
  assert.deepEqual(calls, [
    "initialize",
    "notifications/initialized",
    "querySportRecords",
  ]);
  assert.equal(runs[1].id, "102:987654321011121315");
  assert.deepEqual(await api.recording(runs[1]), new Uint8Array([1, 2, 3]));
  assert.equal(calls.length, 4);
});

test("expired access and download limits stay actionable through the file pipeline", async () => {
  for (const status of [401, 429]) {
    let handshakes = 0;
    const api = createMcp(
      "https://test.invalid/mcp",
      async () => "token",
      async (_, opts) => {
        const { method, id, params } = JSON.parse(String(opts?.body));
        if (method === "initialize") {
          assert.equal(new Headers(opts?.headers).has("mcp-session-id"), false);
          handshakes++;
          return Response.json(
            { id, result: { protocolVersion: "2025-06-18" } },
            { headers: { "Mcp-Session-Id": "one" } },
          );
        }
        if (method === "notifications/initialized")
          return new Response(null, { status: 202 });
        assert.equal(method, "tools/call");
        assert.equal(params.name, "downloadActivityFitFiles");
        return new Response(null, { status });
      },
    );
    const provider = {
      ...api,
      name: "COROS",
      connect: async () => true,
      connected: async () => true,
      disconnect: async () => {},
    };
    const [result] = await readSources(
      selectedSources(provider, activities(sample)),
    );
    assert.match(
      "error" in result ? result.error : "",
      status === 401 ? /Reconnect/ : /limit reached/,
    );
    await assert.rejects(api.recording(activities(sample)[0]));
    assert.equal(handshakes, 2);
  }
});
