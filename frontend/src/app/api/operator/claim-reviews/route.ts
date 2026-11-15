import { NextResponse } from "next/server";
import { boundedBody, sameOrigin, signedIn } from "@/lib/auth";
import { upstream, UpstreamError } from "@/lib/upstream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_MULTIPART_BYTES = 11 * 1024 * 1024;
const MAX_JSON_BYTES = 64 * 1024;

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

  const contentType = request.headers.get("content-type") || "application/json";
  const isMultipart = contentType.startsWith("multipart/form-data");
  const limit = isMultipart ? MAX_MULTIPART_BYTES : MAX_JSON_BYTES;

  if (Number(request.headers.get("content-length") || 0) > limit) {
    return NextResponse.json(
      {
        error: isMultipart
          ? "Claim upload exceeds the 10 MiB source archive limit."
          : "Claim payload exceeds the size limit.",
      },
      { status: 413 },
    );
  }

  try {
    const bytes = await boundedBody(request, limit);
    const response = await upstream("/api/web/claim-reviews", {
      method: "POST",
      headers: {
        "Content-Type": contentType,
        "Idempotency-Key": key,
      },
      body: bytes,
    });
    const body = await response.json();
    return NextResponse.json(body, {
      status: response.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "BODY_LIMIT") {
      return NextResponse.json(
        { error: "Submitted claim payload exceeds the size limit." },
        { status: 413, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (error instanceof UpstreamError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(
      { error: "Claim verification service is unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

