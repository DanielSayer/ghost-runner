export type Client = { issuer: string; clientId: string };
export type Session = Client & {
  access: string;
  refresh?: string;
  expires: number;
};

export function validIssuer(value: unknown): value is string {
  return (
    typeof value === "string" && /^https:\/\/mcp[a-z]*\.coros\.com$/.test(value)
  );
}

function nonempty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function validClient(value: unknown): value is Client {
  return (
    !!value &&
    typeof value === "object" &&
    "issuer" in value &&
    validIssuer(value.issuer) &&
    "clientId" in value &&
    nonempty(value.clientId)
  );
}

export function validSession(value: unknown): value is Session {
  return (
    validClient(value) &&
    "access" in value &&
    nonempty(value.access) &&
    "expires" in value &&
    Number.isFinite(value.expires) &&
    (!("refresh" in value) ||
      value.refresh === undefined ||
      nonempty(value.refresh))
  );
}

// Ignore malformed credentials so a new sign-in can replace them.
export function stored<T>(
  raw: string | null,
  valid: (value: unknown) => value is T,
): T | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return valid(value) ? value : null;
  } catch {
    return null;
  }
}
