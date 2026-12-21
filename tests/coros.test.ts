import { test } from "node:test";
import assert from "node:assert/strict";
import { activities, createMcp, recording } from "../src/corosMcp";
import { selectedSources } from "../src/activityProvider";
import { readSources } from "../src/importFiles";

const sample =
  "Sport Records — 2026-01-01 to 2026-01-07 (1 records)\n========================\n\n1. Outdoor Run — 2026-01-02\n   Location: Sample\n   Time Window: startTimestamp=123 | endTimestamp=456\n   Duration: 0:24:00 | Distance: 5.00 km\n   LabelId: 987654321011121314 | SportType: 100";
test("COROS text preserves large identifiers and distinguishes empty from changed formats", () => {
  assert.deepEqual(activities(sample), [
    {
      id: "100:987654321011121314",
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
      if (params.name === "querySportRecords") {
        assert.deepEqual(params.arguments.sportTypeCodes, [100, 102, 103]);
        return new Response(
          "event: message\r\ndata: " +
            JSON.stringify({
              id,
              result: {
                content: [{ type: "text", text: JSON.stringify(sample) }],
              },
            }) +
            "\r\n\r\n",
        );
      }
      assert.deepEqual(params.arguments, {
        labelId: "987654321011121314",
        sportType: 100,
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
  assert.deepEqual(await api.recording(runs[0]), new Uint8Array([1, 2, 3]));
  assert.equal(calls.length, 4);
});

test("expired access and download limits stay actionable through the file pipeline", async () => {
  for (const status of [401, 429]) {
    const api = createMcp(
      "https://test.invalid/mcp",
      async () => "token",
      async () => new Response(null, { status }),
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
  }
});
