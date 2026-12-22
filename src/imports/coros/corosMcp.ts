import { toByteArray } from "base64-js";
import { ProviderError, type Activity } from "../activityProvider";
import { limits } from "../importFiles";

export const reconnect = "Reconnect COROS to continue.";
export const unavailable =
  "Couldn’t reach COROS. Check your connection and retry.";
const quota =
  "COROS download limit reached. Try again later or choose a saved file.";
const unreadable =
  "COROS couldn’t provide this recording. Check it has finished syncing or import the file.";
type Block = { type: string; text?: string; resource?: { blob?: string } };
type Result = {
  content?: Block[];
  isError?: boolean;
  protocolVersion?: string;
};

function plain(block: Block) {
  const text = block.text ?? "";
  try {
    const value = JSON.parse(text);
    if (typeof value === "string") return value;
  } catch {
    /* Some clients receive unquoted text. */
  }
  return text;
}

export function activities(text: string): Activity[] {
  const rows: Activity[] = [];
  for (const row of text.split(/^\s*\d+\.\s+/m).slice(1)) {
    const date = row.match(/\d{4}-\d{2}-\d{2}/)?.[0];
    const ids = row.match(
      /LabelId:\s*(\d+)\s*\|\s*SportType:\s*(100|102|103)\b/i,
    );
    if (!date || !ids) continue;
    const duration = row.match(/Duration:\s*([^|\n]+)/)?.[1].trim();
    const distance = row.match(/Distance:\s*([^|\n]+)/)?.[1].trim();
    rows.push({
      id: ids[2] + ":" + ids[1],
      date,
      description: [row.split(/\s+[—–-]\s+|\n/)[0], distance, duration]
        .filter(Boolean)
        .join(" · "),
    });
  }
  if (!rows.length && !/\(0 records?\)/i.test(text))
    throw new ProviderError(
      "Couldn’t read the COROS run list. Try again or choose files.",
    );
  return rows;
}

export function recording(result: Result) {
  const blob = result.content?.find(
    (b) => b.type === "resource" && b.resource?.blob,
  )?.resource?.blob;
  if (!blob || blob.length > Math.ceil(limits.file / 3) * 4)
    throw new ProviderError(unreadable);
  return toByteArray(blob);
}

export function createMcp(
  endpoint: string,
  access: () => Promise<string>,
  request = fetch,
) {
  let session: string | null = null;
  let version = "2025-06-18";
  let ready = false,
    sequence = 0;
  async function send(
    method: string,
    params: object,
    notification = false,
  ): Promise<Result> {
    const id = notification ? undefined : ++sequence;
    const token = await access();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);
    try {
      const res = await request(endpoint, {
        method: "POST",
        redirect: "error",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          Authorization: "Bearer " + token,
          ...(session ? { "Mcp-Session-Id": session } : {}),
          ...(method !== "initialize"
            ? { "MCP-Protocol-Version": version }
            : {}),
        },
        body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
      });
      if (res.status === 401 || res.status === 403)
        throw new ProviderError(reconnect);
      if (res.status === 429) throw new ProviderError(quota);
      if (!res.ok) throw new ProviderError(unavailable);
      if (notification) return {};
      if (method === "initialize") session = res.headers.get("mcp-session-id");
      const raw = await res.text();
      const frames = raw.trimStart().startsWith("{")
        ? [raw]
        : raw
            .split(/\r?\n\r?\n/)
            .map((event) =>
              event
                .split(/\r?\n/)
                .filter((line) => line.startsWith("data:"))
                .map((line) => line.slice(5).trimStart())
                .join("\n"),
            )
            .filter(Boolean);
      for (const frame of frames) {
        const response = JSON.parse(frame);
        if (response.id !== id) continue;
        const result: Result = response.result;
        if (response.error || !result || result.isError) {
          const message = result?.content?.map(plain).join(" ") ?? "";
          if (/quota|limit reached|50 files/i.test(message))
            throw new ProviderError(quota);
          throw new ProviderError(
            method === "tools/call" &&
              "name" in params &&
              params.name === "downloadActivityFitFiles"
              ? unreadable
              : unavailable,
          );
        }
        return result;
      }
      throw new ProviderError(unavailable);
    } catch (error) {
      if (error instanceof ProviderError) throw error;
      throw new ProviderError(unavailable);
    } finally {
      clearTimeout(timeout);
    }
  }
  async function call(name: string, args: object) {
    if (!ready) {
      const init = await send("initialize", {
        protocolVersion: version,
        capabilities: {},
        clientInfo: { name: "Ghost Runner", version: "1.0" },
      });
      version = init.protocolVersion ?? version;
      await send("notifications/initialized", {}, true);
      ready = true;
    }
    try {
      return await send("tools/call", { name, arguments: args });
    } catch (error) {
      ready = false;
      session = null;
      throw error;
    }
  }
  return {
    async list(startDate: string, endDate: string) {
      const result = await call("querySportRecords", {
        startDate,
        endDate,
        sportTypeCodes: [100, 102, 103],
        limit: 50,
      });
      return activities(result.content?.map(plain).join("\n") ?? "");
    },
    async recording(activity: Activity) {
      const [sport, labelId] = activity.id.split(":");
      return recording(
        await call("downloadActivityFitFiles", {
          sportType: Number(sport),
          labelId,
          limit: 1,
        }),
      );
    },
  };
}
