import { NextResponse } from "next/server";
import { signedIn } from "@/lib/auth";
import { upstream, UpstreamError } from "@/lib/upstream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AUDIT_ID_RE = /^(inv|aud)-[a-zA-Z0-9-]{1,100}$/;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await signedIn())) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }
  const { id } = await params;
  if (!AUDIT_ID_RE.test(id)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  const baseline = (
    new URL(request.url).searchParams.get("baseline") || ""
  ).trim();
  if (!AUDIT_ID_RE.test(baseline)) {
    return NextResponse.json(
      { error: "Select a valid baseline audit ID to compare." },
      { status: 400 },
    );
  }

  try {
    const response = await upstream(
      `/api/web/audits/${encodeURIComponent(id)}/compare?baseline=${encodeURIComponent(baseline)}`,
    );
    return NextResponse.json(await response.json(), {
      status: response.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof UpstreamError) {
      return NextResponse.json(
        { ...(error.data || {}), error: error.message },
        { status: error.status, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(
      { error: "Comparison service is unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
