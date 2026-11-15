import { NextResponse } from "next/server";
import { boundedBody, sameOrigin, signedIn } from "@/lib/auth";
import { upstream, UpstreamError } from "@/lib/upstream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AUDIT_ID = /^inv-[a-zA-Z0-9-]{1,100}$/;
const FINDING_ID = /^f-[0-9]{2,6}$/;

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; findingId: string }> },
) {
  if (!(await signedIn())) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const { id, findingId } = await params;
  if (!AUDIT_ID.test(id) || !FINDING_ID.test(findingId)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  try {
    const body = await boundedBody(request, 8192);
    const response = await upstream(
      `/api/web/audits/${encodeURIComponent(id)}/findings/${encodeURIComponent(findingId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body,
      },
    );
    return NextResponse.json(await response.json(), {
      status: response.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof UpstreamError) {
      return NextResponse.json(
        {
          ...(error.data || {}),
          error: error.message,
        },
        { status: error.status, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(
      { error: "Finding triage could not be saved." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

