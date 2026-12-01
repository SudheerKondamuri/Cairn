import { NextResponse } from "next/server";
import {
  boundedBody,
  localAccessEnabled,
  passwordAuthEnabled,
  sameOrigin,
} from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json(
      { code: "forbidden_origin", error: "Request origin is not allowed." },
      { status: 403 },
    );
  }
  if (await localAccessEnabled()) {
    return NextResponse.json(
      { code: "local_mode", error: "Local single-owner mode does not use password reset." },
      { status: 409 },
    );
  }
  if (!passwordAuthEnabled()) {
    return NextResponse.json(
      { code: "password_auth_disabled", error: "Password authentication is disabled on this deployment." },
      { status: 403 },
    );
  }

  let body: { email?: string };
  try {
    body = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(await boundedBody(request, 2048)),
    );
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new Error("Invalid body");
    }
  } catch (error) {
    if (error instanceof Error && error.message === "BODY_LIMIT") {
      return NextResponse.json(
        { code: "body_limit", error: "Request payload exceeds the size limit." },
        { status: 413 },
      );
    }
    return NextResponse.json(
      { code: "invalid_json", error: "Invalid password reset request." },
      { status: 400 },
    );
  }

  if (!process.env.CAIRN_API_URL || !process.env.CAIRN_API_KEY) {
    return NextResponse.json(
      { code: "service_unconfigured", error: "Account service is not configured yet." },
      { status: 503 },
    );
  }

  try {
    const upstreamRes = await fetch(
      new URL("/api/web/auth/password-reset/request", process.env.CAIRN_API_URL),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Cairn-API-Key": process.env.CAIRN_API_KEY,
        },
        body: JSON.stringify({ email: String(body.email || "").trim() }),
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      },
    );
    const payload = await upstreamRes.json().catch(() => ({}));
    return NextResponse.json(
      upstreamRes.ok
        ? {
            ok: true,
            message:
              payload.message ||
              "If an active workspace account matches that email address, a password reset link has been sent.",
          }
        : {
            code: payload.code || "reset_request_failed",
            error: payload.message || payload.error || "Unable to request a password reset right now.",
          },
      { status: upstreamRes.status, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { code: "service_unavailable", error: "Account service could not be reached. Retry shortly." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
