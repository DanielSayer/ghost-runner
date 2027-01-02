import Storage from "@react-native-async-storage/async-storage";
import { AuthRequest } from "expo-auth-session";
import { openAuthSessionAsync, dismissAuthSession } from "expo-web-browser";
import * as SecureStore from "expo-secure-store";
import { createMcp, reconnect, unavailable } from "./corosMcp";
import { ProviderError, type ActivityProvider } from "../activityProvider";

import {
  stored,
  validClient,
  validIssuer,
  validSession,
  type Client,
  type Session,
} from "./credentials";
import { callback, port, redirectUri, finish } from "./corosCallback";
const scopes = ["openid", "mcp.tools", "offline_access"];
const key = "coros.session.v1";

async function post(
  url: string,
  data: Record<string, string | string[]>,
  json = false,
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      redirect: "error",
      headers: {
        "Content-Type": json
          ? "application/json"
          : "application/x-www-form-urlencoded",
      },
      body: json
        ? JSON.stringify(data)
        : new URLSearchParams(data as Record<string, string>).toString(),
    });
    if (!response.ok)
      throw response.status === 400 || response.status === 401
        ? new ProviderError(reconnect, "reconnect", "HTTP " + response.status)
        : new ProviderError(unavailable, undefined, "HTTP " + response.status);
    if (url.endsWith("/revoke")) return;
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function register(): Promise<Client> {
  const previous = stored(
    await SecureStore.getItemAsync("coros.client.v1"),
    validClient,
  );
  if (previous) return previous;
  const discovery = await fetch(
    "https://mcp.coros.com/.well-known/oauth-protected-resource/mcp",
  );
  const issuer = (await discovery.json()).authorization_servers?.[0];
  if (!validIssuer(issuer)) throw new ProviderError(unavailable);
  const result = await post(
    issuer + "/connect/register",
    {
      client_name: "Ghost Runner",
      redirect_uris: [redirectUri],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: scopes.join(" "),
    },
    true,
  );
  const client = { issuer, clientId: result?.client_id };
  if (!validClient(client) || result.token_endpoint_auth_method !== "none")
    throw new ProviderError(unavailable);
  await SecureStore.setItemAsync("coros.client.v1", JSON.stringify(client));
  return client;
}

// COROS accepts HTTP loopback callbacks for public clients, but rejects custom
// schemes. Only a completion signal leaves the loopback handler.
async function authorise(client: Client) {
  const tcp = (await import("react-native-tcp-socket")).default;
  const request = new AuthRequest({
    clientId: client.clientId,
    redirectUri,
    scopes,
    usePKCE: true,
    extraParams: { resource: client.issuer + "/mcp" },
  });
  const url = await request.makeAuthUrlAsync({
    authorizationEndpoint: client.issuer + "/oauth2/authorize",
  });
  let result: ReturnType<typeof callback>;
  const server = tcp.createServer((socket) => {
    let buffer = "";
    socket.on("error", () => socket.destroy());
    socket.setTimeout(5000, () => socket.destroy());
    socket.on("data", (chunk) => {
      buffer += chunk.toString();
      if (buffer.length > 8192) return socket.destroy();
      if (!buffer.includes("\r\n")) return;
      const response = callback(buffer, request.state);
      if (!response || result)
        return socket.end(
          "HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n",
        );
      result = response;
      socket.end(
        "HTTP/1.1 302 Found\r\nLocation: " +
          finish +
          "\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
      );
    });
  });
  try {
    await new Promise<void>((resolve, reject) => {
      server.on("error", () =>
        reject(
          new ProviderError(
            "Couldn’t start sign-in. Close other sign-in windows and retry.",
          ),
        ),
      );
      server.listen({ host: "127.0.0.1", port }, resolve);
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        openAuthSessionAsync(url, finish),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            reject(new ProviderError("Sign-in timed out. Please try again."));
            try {
              dismissAuthSession();
            } catch {}
          }, 300000);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
    if (result?.denied)
      throw new ProviderError(
        "COROS access was declined. You can still choose files.",
      );
    if (!result || !request.codeVerifier) return false;
    await exchange(client, {
      grant_type: "authorization_code",
      code: result.code,
      code_verifier: request.codeVerifier,
      redirect_uri: redirectUri,
    });
    return true;
  } finally {
    if (server.listening) server.close();
  }
}

async function exchange(
  client: Client,
  params: Record<string, string>,
  current = async () => true,
) {
  const result = await post(client.issuer + "/oauth2/token", {
    client_id: client.clientId,
    resource: client.issuer + "/mcp",
    ...params,
  });
  if (!result) throw new ProviderError(reconnect, "reconnect");
  const session: Session = {
    issuer: client.issuer,
    clientId: client.clientId,
    access: result.access_token,
    refresh: result.refresh_token ?? params.refresh_token,
    expires: Date.now() + 1000 * (result.expires_in ?? 300),
  };
  if (!validSession(session)) throw new ProviderError(reconnect, "reconnect");
  if (!(await current())) throw new ProviderError(reconnect, "reconnect");
  // Background imports also run while an iPhone is locked.
  await SecureStore.setItemAsync(key, JSON.stringify(session), {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
  });
  return session;
}
async function read(): Promise<Session | null> {
  const value = await SecureStore.getItemAsync(key);
  return stored(value, validSession);
}
// A refresh token can be single use. Share one refresh between the background
// check and open screens, and never restore a session removed meanwhile.
let refreshing: Promise<Session> | undefined;
async function access() {
  const session = await read();
  if (!session) throw new ProviderError(reconnect, "reconnect");
  if (session.expires > Date.now() + 30000) return session.access;
  if (!session.refresh) throw new ProviderError(reconnect, "reconnect");
  refreshing ??= exchange(
    session,
    { grant_type: "refresh_token", refresh_token: session.refresh },
    async () => (await read())?.refresh === session.refresh,
  ).finally(() => {
    refreshing = undefined;
  });
  return (await refreshing).access;
}
export function corosProvider(): ActivityProvider {
  const lastImportKey = "ghost-coros-last";
  let mcp: ReturnType<typeof createMcp> | undefined;
  async function api() {
    if (mcp) return mcp;
    const session = await read();
    if (!session) throw new ProviderError(reconnect, "reconnect");
    return (mcp = createMcp(session.issuer + "/mcp", access));
  }
  return {
    name: "COROS",
    lastImport: () => Storage.getItem(lastImportKey),
    rememberImport: () => Storage.setItem(lastImportKey, String(Date.now())),
    connected: async () => !!(await read()),
    connect: async () => {
      mcp = undefined;
      return authorise(await register());
    },
    disconnect: async () => {
      const session = await read();
      await SecureStore.deleteItemAsync(key);
      mcp = undefined;
      if (session) {
        const results = await Promise.allSettled(
          [session.refresh, session.access]
            .filter((v): v is string => !!v)
            .map((token) =>
              post(session.issuer + "/oauth2/revoke", {
                token,
                client_id: session.clientId,
              }),
            ),
        );
        if (results.some((r) => r.status === "rejected"))
          throw new ProviderError(
            "Disconnected on this device. Couldn’t confirm revocation with COROS. Check connected apps in COROS.",
          );
      }
    },
    list: async (start, end, warn) => (await api()).list(start, end, warn),
    recording: async (activity) => (await api()).recording(activity),
  };
}
