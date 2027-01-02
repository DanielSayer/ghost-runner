import { toByteArray } from "base64-js";
import { ProviderError, type Activity } from "../activityProvider";
import { limits } from "../sources";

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

function validBlock(block: unknown): block is Block {
  if (
    !block ||
    typeof block !== "object" ||
    !("type" in block) ||
    typeof block.type !== "string"
  )
    return false;
  if ("text" in block && typeof block.text !== "string") return false;
  if (block.type === "text" && !("text" in block)) return false;
  if (block.type !== "resource") return true;
  if (!("resource" in block)) return false;
  const resource = block.resource;
  return (
    !!resource &&
    typeof resource === "object" &&
    (!("blob" in resource) || typeof resource.blob === "string")
  );
}

function validResult(value: unknown, method: string): value is Result {
  if (!value || typeof value !== "object") return false;
  if ("isError" in value && typeof value.isError !== "boolean") return false;
  if (method === "initialize")
    return (
      "protocolVersion" in value &&
      typeof value.protocolVersion === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value.protocolVersion)
    );
  return (
    "content" in value &&
    Array.isArray(value.content) &&
    value.content.every(validBlock)
  );
}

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

// COROS querySportRecords tool schema: outdoor, indoor, trail and track.
const runningSports = [100, 101, 102, 103];

export function activities(
  text: string,
  warn?: (message: string) => void,
): Activity[] {
  let partial = false;
  const rows: Activity[] = [];
  for (const row of text.split(/^\s*\d+\.\s+/m).slice(1)) {
    const date = row.match(/\d{4}-\d{2}-\d{2}/)?.[0];
    const ids = row.match(/LabelId:\s*(\d+)\s*\|\s*SportType:\s*(\d+)\b/i);
    if (ids && !runningSports.includes(Number(ids[2]))) continue;
    if (!date || !ids) {
      const sport = row.match(/SportType:\s*(\d+)\b/i)?.[1];
      if (!sport || runningSports.includes(Number(sport))) partial = true;
      continue;
    }
    const duration = row.match(/Duration:\s*([^|\n]+)/)?.[1].trim();
    const distance = row.match(/Distance:\s*([^|\n]+)/)?.[1].trim();
    const bound = (name: string) =>
      Number(row.match(new RegExp(name + "Timestamp=(\\d+)"))?.[1]);
    // Most runs are outdoors, so only name the other kinds.
    const kind = row.split(/\s+[—–-]\s+|\n/)[0];
    const totals = [distance, duration].filter(Boolean);
    const start = bound("start"),
      end = bound("end");
    rows.push({
      id: ids[2] + ":" + ids[1],
      ...(end > start && { start, end }),
      ...(ids[2] === "101" && { indoor: true }),
      date,
      description: (kind === "Outdoor Run" && totals.length
        ? totals
        : [kind, ...totals]
      ).join(" · "),
    });
  }
  if (!rows.length && (partial || !/\(0 records?\)/i.test(text)))
    throw new ProviderError(
      "Couldn’t read the COROS run list. Try again or choose files.",
    );
  if (partial) {
    const message = "Some COROS runs could not be read. Retry or choose files.";
    if (!warn) throw new ProviderError(message);
    warn(message);
  }
  return rows;
}

export function recording(result: Result) {
  const blob = result.content?.find(
    (b) => b.type === "resource" && b.resource?.blob,
  )?.resource?.blob;
  if (!blob || blob.length > Math.ceil(limits.file / 3) * 4)
    throw new ProviderError(
      unreadable,
      "recording",
      blob
        ? `File too large (${blob.length})`
        : "No file. " + (result.content?.map(plain).join(" ") ?? ""),
    );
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
        throw new ProviderError(reconnect, "reconnect", "HTTP " + res.status);
      if (res.status === 429) throw new ProviderError(quota);
      if (!res.ok)
        throw new ProviderError(unavailable, undefined, "HTTP " + res.status);
      if (notification) return {};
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
        const value: unknown = response.result;
        const result = validResult(value, method) ? value : null;
        if (response.error || !result || result.isError) {
          const message =
            method === "tools/call"
              ? (result?.content?.map(plain).join(" ") ?? "")
              : "";
          const detail = [message, response.error?.message]
            .filter((v) => typeof v === "string" && v)
            .join(" ");
          if (/quota|limit reached|50 files/i.test(message))
            throw new ProviderError(quota, undefined, detail);
          if (
            method === "tools/call" &&
            "name" in params &&
            params.name === "downloadActivityFitFiles"
          )
            throw new ProviderError(unreadable, "recording", detail);
          throw new ProviderError(unavailable, undefined, detail);
        }
        if (method === "initialize")
          session = res.headers.get("mcp-session-id");
        return result;
      }
      throw new ProviderError(unavailable);
    } catch (error) {
      if (error instanceof ProviderError) throw error;
      throw new ProviderError(unavailable, undefined, String(error));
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
    async list(
      startDate: string,
      endDate: string,
      warn?: (message: string) => void,
    ) {
      const result = await call("querySportRecords", {
        startDate,
        endDate,
        sportTypeCodes: runningSports,
        limit: 50,
      });
      return activities(result.content?.map(plain).join("\n") ?? "", warn);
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
