import { NextResponse } from "next/server";
import { boundedBody, cookieOptions, sameOrigin, SESSION_COOKIE, signedIn } from "@/lib/auth";
import { upstream, UpstreamError } from "@/lib/upstream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  if (!(await signedIn())) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }
  const { action } = await params;
  if (action !== "export") {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  try {
    const response = await upstream("/api/web/account/export");
    const payload = await response.json();
    return new NextResponse(JSON.stringify(payload, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": 'attachment; filename="cairn-workspace-export.json"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof UpstreamError) {
      return NextResponse.json(
        { ...(error.data || {}), error: error.message },
        { status: error.status, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(
      { error: "Unable to export workspace data." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  if (!(await signedIn())) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const { action } = await params;
  if (!["delete", "password", "allowance-requests"].includes(action)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  try {
    const bytes = await boundedBody(request, 4096);
    const response = await upstream(`/api/web/account/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: bytes,
    });
    const body = await response.json();
    const out = NextResponse.json(body, {
      status: response.status,
      headers: { "Cache-Control": "no-store" },
    });
    if (action === "delete" && response.ok) {
      out.cookies.delete("cairn_github_connection");
      out.cookies.set(SESSION_COOKIE, "", { ...cookieOptions(), maxAge: 0 });
    }
    return out;
  } catch (error) {
    if (error instanceof UpstreamError) {
      return NextResponse.json(
        { ...(error.data || {}), error: error.message },
        { status: error.status, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(
      {
        error:
          action === "delete"
            ? "Workspace deletion could not be completed."
            : action === "password"
              ? "Password update could not be completed."
              : "Account request could not be completed.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

