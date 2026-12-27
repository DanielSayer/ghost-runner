export function filmScript(method: "preview" | "renderFilm", data: string) {
  return `window.${method}(${data}).catch(()=>window.ReactNativeWebView.postMessage(JSON.stringify({error:true})));true;`;
}

type FilmMessage =
  | { ready: true }
  | { error: true }
  | { progress: number }
  | { chunk: string }
  | { done: true };

export function filmMessage(
  raw: string,
  chunks: readonly string[],
): FilmMessage {
  const msg: unknown = JSON.parse(raw);
  if (!msg || typeof msg !== "object" || Object.keys(msg).length !== 1)
    throw Error("Invalid video message");
  if ("ready" in msg && msg.ready === true) return { ready: true };
  if ("error" in msg && msg.error === true) return { error: true };
  if ("done" in msg && msg.done === true && chunks.length)
    return { done: true };
  if (
    "progress" in msg &&
    typeof msg.progress === "number" &&
    Number.isInteger(msg.progress) &&
    msg.progress >= 0 &&
    msg.progress <= 100
  )
    return { progress: msg.progress };
  if (
    "chunk" in msg &&
    typeof msg.chunk === "string" &&
    msg.chunk.length % 4 === 0 &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(msg.chunk) &&
    !chunks.at(-1)?.endsWith("=")
  )
    return { chunk: msg.chunk };
  throw Error("Invalid video message");
}
