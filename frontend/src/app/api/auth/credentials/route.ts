import { NextResponse } from "next/server";
import {
  boundedBody,
  cookieOptions,
  localAccessEnabled,
  passwordAuthEnabled,
  sameOrigin,
  sanitizeReturnTo,
  SESSION_COOKIE,
} from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json(
      { code: "forbidden_origin", error: "Request origin is not allowed." },
      { status: 403 },
    );
  }
  if (await localAccessEnabled()) {
    return NextResponse.json(
      { code: "local_mode", error: "Local single-owner deployment does not use workspace credentials." },
      { status: 409 },
    );
  }
  if (!passwordAuthEnabled()) {
    return NextResponse.json(
      { code: "password_auth_disabled", error: "Email sign-in is disabled on this deployment." },
      { status: 403 },
    );
  }

  let body: {
    mode?: string;
    email?: string;
    password?: string;
    displayName?: string;
    returnTo?: string;
    challengeToken?: string;
    code?: string;
  };
  try {
    body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await boundedBody(request, 4096)));
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Invalid body");
  } catch (error) {
    if (error instanceof Error && error.message === "BODY_LIMIT") {
      return NextResponse.json(
        { code: "body_limit", error: "The authentication payload exceeds the size limit." },
        { status: 413 },
      );
    }
    return NextResponse.json(
      { code: "invalid_json", error: "Invalid authentication payload." },
      { status: 400 },
    );
  }

  const mode =
    body?.mode === "register"
      ? "register"
      : body?.mode === "mfa_verify"
        ? "mfa_verify"
        : "login";
  const upstreamPath =
    mode === "mfa_verify" ? "/api/web/auth/mfa/verify" : `/api/web/auth/${mode}`;
  if (!process.env.CAIRN_API_URL || !process.env.CAIRN_API_KEY) {
    return NextResponse.json(
      { code: "service_unconfigured", error: "Authentication service is not configured yet." },
      { status: 503 },
    );
  }

  const upstreamBody =
    mode === "mfa_verify"
      ? {
          challenge_token: body?.challengeToken || "",
          code: body?.code || "",
        }
      : {
          email: body?.email || "",
          password: body?.password || "",
          display_name: body?.displayName || "",
        };

  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(new URL(upstreamPath, process.env.CAIRN_API_URL), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Cairn-API-Key": process.env.CAIRN_API_KEY,
      },
      body: JSON.stringify(upstreamBody),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return NextResponse.json(
      { code: "service_unavailable", error: "Account service could not be reached. Retry shortly." },
      { status: 503 },
    );
  }

  const payload = await upstreamRes.json().catch(() => ({}));
  if (upstreamRes.ok && payload.mfa_required && payload.challenge_token) {
    return NextResponse.json(
      {
        ok: true,
        mfa_required: true,
        challenge_token: String(payload.challenge_token),
        expires_in: Number(payload.expires_in || 300),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!upstreamRes.ok || !payload.token) {
    return NextResponse.json(
      {
        code: payload.code || "auth_failed",
        error: payload.message || payload.error || "Sign-in failed. Check your details and try again.",
      },
      { status: upstreamRes.ok ? 502 : upstreamRes.status, headers: { "Cache-Control": "no-store" } },
    );
  }

  const redirectTo = sanitizeReturnTo(body?.returnTo);
  const response = NextResponse.json(
    {
      ok: true,
      redirectTo,
      account_id: payload.account_id,
      verification_email_sent: Boolean(payload.verification_email_sent),
      email_delivery_configured: Boolean(payload.email_delivery_configured),
      used_recovery_code: Boolean(payload.used_recovery_code),
      recovery_codes_remaining:
        typeof payload.recovery_codes_remaining === "number"
          ? payload.recovery_codes_remaining
          : undefined,
    },
    { status: mode === "register" ? 201 : 200 },
  );
  response.cookies.set(SESSION_COOKIE, String(payload.token), cookieOptions());
  response.headers.set("Cache-Control", "no-store");
  return response;
}

