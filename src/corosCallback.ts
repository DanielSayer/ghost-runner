export const port = 48965;
export const redirectUri = "http://127.0.0.1:" + port + "/coros";
export const finish = "ghost-runner://coros-complete";

// Only the completion signal is handed off to the app scheme. The code stays
// inside the process that holds the verifier.
export function callback(requestLine: string, state: string) {
  const path = /^GET (\/coros\?[^ ]+) HTTP\/1\.[01]\r\n/.exec(requestLine)?.[1];
  if (!path) return;
  const params = new URL(path, redirectUri).searchParams;
  if (params.getAll("state").length !== 1 || params.get("state") !== state)
    return;
  if (params.has("error")) return { denied: true as const };
  const code = params.get("code");
  if (code && params.getAll("code").length === 1)
    return { denied: false as const, code };
}
