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

export async function POST(request: Request) {
  if (!(await signedIn())) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const token = await githubToken();
  if (!token) {
    return NextResponse.json({ error: "Connect GitHub first." }, { status: 403 });
  }
  const key = request.headers.get("Idempotency-Key") || "";
  if (key.length < 16 || key.length > 128) {
    return NextResponse.json(
      { error: "Invalid submission identifier." },
      { status: 400 },
    );
  }

  let data: Record<string, unknown>;
  try {
    data = JSON.parse(
      new TextDecoder().decode(await boundedBody(request, 64_000)),
    );
  } catch {
    return NextResponse.json({ error: "Invalid audit request." }, { status: 400 });
  }

  if (
    !Number.isSafeInteger(data?.repo) ||
    typeof data.ref !== "string" ||
    data.ref.length > 200
  ) {
    return NextResponse.json(
      { error: "Select an authorized repository and ref." },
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
    form.set("source_repository", archive.repository);
    form.set("source_repository_id", String(archive.repositoryId));
    form.set("source_commit", archive.commit);
    form.set("source_ref", archive.ref);
    form.set("strip_archive_root", "1");
    form.set("rule_profile", "v1");
    if (data.osv_consent === true) {
      form.set("osv_consent", "1");
    }
    if (typeof data.project_id === "string" && data.project_id.trim()) {
      const pid = data.project_id.trim();
      if (!/^prj-[a-zA-Z0-9-]{4,64}$/.test(pid)) {
        return NextResponse.json(
          { error: "Invalid project identifier." },
          { status: 400 },
        );
      }
      form.set("project_id", pid);
    }

    const response = await upstream("/api/web/audits", {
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
        ref: archive.ref,
      },
      { status: response.status, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const known = error instanceof GitHubError || error instanceof UpstreamError;
    return NextResponse.json(
      {
        error: known ? error.message : "Repository audit service is unavailable.",
      },
      {
        status: known ? error.status : 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}

