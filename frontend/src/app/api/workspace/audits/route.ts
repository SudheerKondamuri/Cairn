import { NextResponse } from "next/server";
import { sameOrigin, signedIn } from "@/lib/auth";
import { upstream, UpstreamError } from "@/lib/upstream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_UPLOAD_BYTES = 11 * 1024 * 1024;

export async function POST(request: Request) {
  if (!(await signedIn())) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const key = request.headers.get("Idempotency-Key") || "";
  if (key.length < 16 || key.length > 128) {
    return NextResponse.json(
      { error: "Invalid submission identifier." },
      { status: 400 },
    );
  }
  if (Number(request.headers.get("content-length") || 0) > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "Upload limit is 10 MiB." },
      { status: 413 },
    );
  }

  try {
    const incoming = await request.formData();
    const file = incoming.get("source");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { error: "Select a .tar.gz source archive to audit." },
        { status: 400 },
      );
    }
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Source archive exceeds the 10 MiB compressed limit." },
        { status: 413 },
      );
    }

    const forward = new FormData();
    forward.set("source", file, file.name);
    for (const field of [
      "archive_project",
      "rule_profile",
      "osv_consent",
      "strip_archive_root",
    ]) {
      const value = incoming.get(field);
      if (typeof value === "string" && value.trim()) {
        forward.set(field, value.trim());
      }
    }
    const rawProjectId = incoming.get("project_id");
    if (typeof rawProjectId === "string" && rawProjectId.trim()) {
      const pid = rawProjectId.trim();
      if (!/^prj-[a-zA-Z0-9-]{4,64}$/.test(pid)) {
        return NextResponse.json(
          { error: "Invalid project identifier." },
          { status: 400 },
        );
      }
      forward.set("project_id", pid);
    }

    const response = await upstream("/api/web/audits", {
      method: "POST",
      headers: { "Idempotency-Key": key },
      body: forward,
    });
    const body = await response.json();
    return NextResponse.json(body, {
      status: response.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof UpstreamError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(
      { error: "Audit service is unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

