import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { cookies } from "next/headers";
import { sessionToken } from "./auth";

export const connectionCookie = "cairn_github_connection";

// Seal the short-lived GitHub App user token to this Cairn session.
function connectionKey(session: string) {
  const secret = process.env.CAIRN_API_KEY;
  if (!secret || !session)
    throw new Error("GitHub connection requires a private session.");
  return createHash("sha256")
    .update("github-connection-v1\0" + secret + "\0" + session)
    .digest();
}
export function sealToken(token: string, session: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", connectionKey(session), iv);
  const encrypted = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString(
    "base64url",
  );
}
export async function githubToken() {
  const raw = (await cookies()).get(connectionCookie)?.value;
  if (!raw) return null;
  try {
    const sealed = Buffer.from(raw, "base64url");
    const cipher = createDecipheriv(
      "aes-256-gcm",
      connectionKey(await sessionToken()),
      sealed.subarray(0, 12),
    );
    cipher.setAuthTag(sealed.subarray(12, 28));
    return Buffer.concat([
      cipher.update(sealed.subarray(28)),
      cipher.final(),
    ]).toString();
  } catch {
    return null;
  }
}
export class GitHubError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
async function github<T>(path: string, token: string): Promise<T> {
  const res = await fetch("https://api.github.com" + path, {
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/vnd.github+json",
      "User-Agent": "Cairn",
    },
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
    redirect: "error",
  });
  if (!res.ok)
    throw new GitHubError(
      res.status,
      res.status === 401
        ? "Reconnect GitHub to refresh access."
        : "Check the selected repositories, revision, and installation permissions on GitHub.",
    );
  return res.json();
}
async function pages<T>(path: string, key: string, token: string) {
  const items: T[] = [];
  for (let page = 1; page <= 20; page++) {
    const data = await github<Record<string, T[]>>(
      path + "?per_page=100&page=" + page,
      token,
    );
    items.push(...data[key]);
    if (data[key].length < 100) return items;
  }
  throw new GitHubError(
    422,
    "This installation exceeds the repository picker limit.",
  );
}
type Repo = { id: number; full_name: string; default_branch: string };
export async function repositories(token: string) {
  const installations = await pages<{
    id: number;
    suspended_at: string | null;
  }>("/user/installations", "installations", token);
  const available: Repo[] = [];
  for (const installation of installations.filter((i) => !i.suspended_at)) {
    const repos = await pages<Repo>(
      `/user/installations/${installation.id}/repositories`,
      "repositories",
      token,
    );
    available.push(
      ...repos.map(({ id, full_name, default_branch }) => ({
        id,
        full_name,
        default_branch,
      })),
    );
  }
  return available;
}
const MAX_ARCHIVE_BYTES = 10 * 1024 * 1024;
const ALLOWED_TARBALL_HOSTS = new Set([
  "codeload.github.com",
  "github.com",
  "api.github.com",
]);

async function readBoundedBytes(response: Response, maxBytes: number) {
  const contentLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new GitHubError(413, "Repository archive exceeds the 10 MiB limit.");
  }
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maxBytes) {
        await reader.cancel();
        throw new GitHubError(
          413,
          "Repository archive exceeds the 10 MiB limit.",
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

async function resolveAuthorizedCommit(
  token: string,
  repositoryId: number,
  ref: string,
) {
  const repo = (await repositories(token)).find((r) => r.id === repositoryId);
  if (!repo) throw new GitHubError(403, "Repository access has been removed.");
  const base =
    "/repos/" + repo.full_name.split("/").map(encodeURIComponent).join("/");
  const requestedRef = ref.trim() || repo.default_branch;
  const commit = await github<{ sha: string }>(
    base + "/commits/" + encodeURIComponent(requestedRef),
    token,
  );
  if (!/^[a-f0-9]{40}$/.test(commit.sha))
    throw new Error("GitHub returned an invalid revision.");
  return { repo, base, requestedRef, sha: commit.sha };
}

export async function revisionEvidence(
  token: string,
  repositoryId: number,
  ref: string,
) {
  const { repo, base, sha } = await resolveAuthorizedCommit(
    token,
    repositoryId,
    ref,
  );
  const result = await github<{
    total_count: number;
    check_runs: {
      id: number;
      head_sha: string;
      name: string;
      status: string;
      conclusion: string | null;
    }[];
  }>(base + "/commits/" + sha + "/check-runs?per_page=100", token);
  return {
    repository: repo.full_name,
    commit: sha,
    checks: result.check_runs
      .filter((r) => r.head_sha === sha)
      .map((r) => ({
        id: r.id,
        name: r.name.slice(0, 160),
        outcome: r.conclusion || r.status,
      })),
    total_checks: result.total_count,
  };
}

export async function downloadAuthorizedArchive(
  token: string,
  repositoryId: number,
  ref: string,
) {
  const { repo, base, requestedRef, sha } = await resolveAuthorizedCommit(
    token,
    repositoryId,
    ref,
  );
  const initial = await fetch(
    `https://api.github.com${base}/tarball/${sha}`,
    {
      headers: {
        Authorization: "Bearer " + token,
        Accept: "application/vnd.github+json",
        "User-Agent": "Cairn",
      },
      signal: AbortSignal.timeout(30_000),
      cache: "no-store",
      redirect: "manual",
    },
  );
  let archiveResponse = initial;
  if ([301, 302, 303, 307, 308].includes(initial.status)) {
    const location = initial.headers.get("location");
    if (!location) {
      throw new GitHubError(502, "GitHub returned an empty archive redirect.");
    }
    let redirectUrl: URL;
    try {
      redirectUrl = new URL(location);
    } catch {
      throw new GitHubError(502, "GitHub returned an invalid archive redirect.");
    }
    if (
      redirectUrl.protocol !== "https:" ||
      !ALLOWED_TARBALL_HOSTS.has(redirectUrl.hostname)
    ) {
      throw new GitHubError(502, "GitHub returned an untrusted archive host.");
    }
    archiveResponse = await fetch(redirectUrl, {
      headers: {
        ...(redirectUrl.hostname !== "codeload.github.com"
          ? { Authorization: "Bearer " + token }
          : {}),
        "User-Agent": "Cairn",
        Accept: "application/gzip",
      },
      signal: AbortSignal.timeout(30_000),
      cache: "no-store",
      redirect: "error",
    });
  }
  if (!archiveResponse.ok) {
    throw new GitHubError(
      archiveResponse.status,
      archiveResponse.status === 401
        ? "Reconnect GitHub to refresh access."
        : "Unable to download the repository archive from GitHub.",
    );
  }
  const bytes = await readBoundedBytes(archiveResponse, MAX_ARCHIVE_BYTES);
  if (bytes.length === 0) {
    throw new GitHubError(502, "GitHub returned an empty source archive.");
  }
  return {
    repositoryId: repo.id,
    repository: repo.full_name,
    commit: sha,
    ref: requestedRef,
    bytes,
  };
}
