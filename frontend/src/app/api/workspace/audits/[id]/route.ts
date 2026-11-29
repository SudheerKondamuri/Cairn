import { NextResponse } from "next/server";
import { signedIn } from "@/lib/auth";
import { upstream, UpstreamError } from "@/lib/upstream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await signedIn())) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }
  const { id } = await params;
  if (!/^(inv|aud)-[a-zA-Z0-9-]{1,100}$/.test(id)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  try {
    const response = await upstream(`/api/web/audits/${encodeURIComponent(id)}`);
    return NextResponse.json(await response.json(), {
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

