import { NextResponse } from "next/server";
import { boundedBody, sameOrigin, signedIn } from "@/lib/auth";
import { upstream, UpstreamError } from "@/lib/upstream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AUDIT_ID_RE = /^(inv|aud)-[a-zA-Z0-9-]{1,100}$/;
const FINDING_ID_RE = /^f-[0-9]{2,6}$/;

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; findingId: string }> },
) {
  if (!(await signedIn())) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }
  if (!sameOrigin(request)) {
    return NextResponse.json(
      { error: "Request origin is not allowed." },
      { status: 403 },
    );
  }
  const { id, findingId } = await params;
  if (!AUDIT_ID_RE.test(id) || !FINDING_ID_RE.test(findingId)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  try {
    const bytes = await boundedBody(request, 4096);
    const response = await upstream(
      `/api/web/audits/${encodeURIComponent(id)}/findings/${encodeURIComponent(findingId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: bytes,
      },
    );
    return NextResponse.json(await response.json(), {
      status: response.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "BODY_LIMIT") {
      return NextResponse.json(
        { error: "The triage payload exceeds the size limit." },
        { status: 413, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (error instanceof UpstreamError) {
      return NextResponse.json(
        { ...(error.data || {}), error: error.message },
        { status: error.status, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(
      { error: "Finding triage service is unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
