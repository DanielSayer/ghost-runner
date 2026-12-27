import { localUri } from "./incoming";
import type { Source } from "./sources";

type SharedPayload = { shareType: string; value: string };
type ResolvedPayload = {
  contentUri?: string | null;
  originalName?: string | null;
  contentSize?: number | null;
};
type LocalSource = (uri: string, name?: string, size?: number) => Source;

export async function resolveSharedSources(
  documents: string[],
  payloads: SharedPayload[],
  resolve: () => Promise<ResolvedPayload[]>,
  source: LocalSource,
) {
  const sources: Source[] = [];
  const failures: { name: string; error: string }[] = [];
  function failed(name?: string | null) {
    failures.push({
      name: name || "Shared file",
      error:
        "Could not read the file. Save it to your phone and choose it again.",
    });
  }
  function add(
    uri?: string | null,
    name?: string | null,
    size?: number | null,
  ) {
    if (!uri || !localUri(uri)) return failed(name);
    try {
      sources.push(source(uri, name ?? undefined, size ?? undefined));
    } catch {
      failed(name);
    }
  }
  for (const uri of documents) add(uri);
  const files = payloads.filter(
    (p) => p.shareType === "file" && localUri(p.value),
  );
  const rejected = files.length !== payloads.length;
  // The native resolver can supply filenames, but can also fetch URLs.
  if (files.length && !rejected) {
    let resolved: ResolvedPayload[];
    try {
      resolved = await resolve();
    } catch {
      resolved = [];
    }
    for (const p of resolved) add(p.contentUri, p.originalName, p.contentSize);
    for (let i = resolved.length; i < files.length; i++) failed();
  } else {
    for (const p of files) add(p.value);
  }
  return { sources, rejected, failures };
}
