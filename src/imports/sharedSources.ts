import type { Source } from "./sources";

type SharedPayload = { shareType: string; value: string };
type ResolvedPayload = {
  contentUri?: string | null;
  originalName?: string | null;
  contentSize?: number | null;
};
type LocalSource = (uri: string, name?: string, size?: number) => Source;

const local = (uri: string) => /^(file|content):\/\//i.test(uri);

export async function resolveSharedSources(
  documents: string[],
  payloads: SharedPayload[],
  resolve: () => Promise<ResolvedPayload[]>,
  source: LocalSource,
) {
  const sources = documents.map((uri) => {
    try {
      return source(uri);
    } catch {
      return {
        name: "Shared file",
        read: async () => {
          throw Error("unreadable");
        },
      };
    }
  });
  const files = payloads.filter(
    (p) => p.shareType === "file" && local(p.value),
  );
  let rejected = files.length !== payloads.length;
  // Only the native resolver can supply names for some local files. It can
  // also fetch URLs, so use direct local sources for mixed shares.
  if (files.length && !rejected) {
    try {
      for (const p of await resolve()) {
        if (p.contentUri && local(p.contentUri))
          sources.push(
            source(
              p.contentUri,
              p.originalName ?? undefined,
              p.contentSize ?? undefined,
            ),
          );
      }
    } catch {
      rejected = true;
    }
  } else {
    for (const p of files) {
      try {
        sources.push(source(p.value));
      } catch {
        rejected = true;
      }
    }
  }
  return { sources, rejected };
}
