import { NextResponse } from "next/server";
import { signedIn } from "@/lib/auth";
import { upstream, UpstreamError } from "@/lib/upstream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AUDIT_ID = /^inv-[a-zA-Z0-9-]{1,100}$/;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await signedIn())) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }
  const { id } = await params;
  const baseline = new URL(request.url).searchParams.get("baseline") || "";
  if (!AUDIT_ID.test(id) || !AUDIT_ID.test(baseline)) {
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
      { error: "Audit comparison could not be computed." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

