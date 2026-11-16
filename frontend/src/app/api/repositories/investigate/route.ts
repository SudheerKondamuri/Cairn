import { NextResponse } from "next/server";
import { boundedBody, sameOrigin, signedIn } from "@/lib/auth";
import {
  downloadAuthorizedArchive,
  GitHubError,
  githubToken,
} from "@/lib/github-connection";
import { upstream, UpstreamError } from "@/lib/upstream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function failure(error: unknown) {
  const known = error instanceof GitHubError || error instanceof UpstreamError;
  return NextResponse.json(
    { error: known ? error.message : "Repository service is unavailable." },
    {
      status: known ? error.status : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

export async function POST(request: Request) {
  if (!(await signedIn()))
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!sameOrigin(request))
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  const token = await githubToken();
  if (!token)
    return NextResponse.json(
      { error: "Connect GitHub first." },
      { status: 403 },
    );

  const key = request.headers.get("Idempotency-Key") || "";
  if (key.length < 16 || key.length > 128)
    return NextResponse.json(
      { error: "Invalid submission identifier." },
      { status: 400 },
    );

  let data: Record<string, unknown>;
  try {
    data = JSON.parse(
      new TextDecoder().decode(await boundedBody(request, 64_000)),
    );
  } catch {
    return NextResponse.json(
      { error: "Invalid investigation request." },
      { status: 400 },
    );
  }

  if (
    !Number.isSafeInteger(data?.repo) ||
    typeof data.ref !== "string" ||
    data.ref.length > 200 ||
    typeof data.report !== "string" ||
    !data.report.trim() ||
    data.report.length > 20_000 ||
    !data.manifest ||
    typeof data.manifest !== "object" ||
    Array.isArray(data.manifest)
  ) {
    return NextResponse.json(
      { error: "Select a repository, enter a report, and provide runtime settings." },
      { status: 400 },
    );
  }

  try {
    const archive = await downloadAuthorizedArchive(
      token,
      data.repo as number,
      data.ref,
    );
    const shortRepo = archive.repository.split("/")[1] || "source";
    const form = new FormData();
    form.set(
      "source",
      new Blob([Buffer.from(archive.bytes)], { type: "application/gzip" }),
      `${shortRepo}-${archive.commit.slice(0, 12)}.tar.gz`,
    );
    form.set("report", data.report);
    form.set("manifest", JSON.stringify(data.manifest));
    form.set("source_repository", archive.repository);
    form.set("source_commit", archive.commit);
    form.set("source_ref", archive.ref);
    form.set("strip_archive_root", "1");

    const response = await upstream("/api/web/investigations", {
      method: "POST",
      headers: { "Idempotency-Key": key },
      body: form,
    });
    const body = await response.json();
    return NextResponse.json(
      {
        ...body,
        repository: archive.repository,
        commit: archive.commit,
      },
      {
        status: response.status,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    return failure(error);
  }
}

