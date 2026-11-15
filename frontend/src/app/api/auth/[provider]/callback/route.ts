import { readState } from "@/lib/oauth-state";
import { createHash } from "node:crypto";
import { sealToken, connectionCookie } from "@/lib/github-connection";
import { Google, GitHub } from "antarctic";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { appOrigin, cookieOptions, sanitizeReturnTo, SESSION_COOKIE, sessionToken } from "@/lib/auth";
export const runtime = "nodejs";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ provider: string }> },
) {
  const { provider } = await params;
  const jar = await cookies();
  const stored = jar.get("cairn_oauth")?.value;
  jar.set("cairn_oauth", "", { path: "/api/auth", maxAge: 0 });
  const existingSession = await sessionToken();
  try {
    const url = new URL(request.url),
      oauthError = url.searchParams.get("error"),
      code = url.searchParams.get("code"),
      state = url.searchParams.get("state");
    if (oauthError) {
      return NextResponse.redirect(
        new URL(
          existingSession
            ? "/operator/settings?error=connection_denied"
            : "/operator/sign-in?error=denied",
          appOrigin(),
        ),
      );
    }
    const saved = readState(stored || "");
    if (
      !code ||
      !state ||
      saved.state !== state ||
      saved.provider !== provider ||
      !["google", "github"].includes(provider)
    )
      throw new Error("Invalid callback");
    const redirect = `${appOrigin()}/api/auth/${provider}/callback`;
    const tokens =
      provider === "google"
        ? await new Google(
            process.env.GOOGLE_CLIENT_ID!,
            process.env.GOOGLE_CLIENT_SECRET!,
            redirect,
          ).validateAuthorizationCode(code, saved.verifier)
        : await new GitHub(
            process.env.GITHUB_CLIENT_ID!,
            process.env.GITHUB_CLIENT_SECRET!,
            redirect,
          ).validateAuthorizationCode(code);
    const profileResponse = await fetch(
      provider === "google"
        ? "https://openidconnect.googleapis.com/v1/userinfo"
        : "https://api.github.com/user",
      {
        headers: {
          Authorization: `Bearer ${tokens.accessToken()}`,
          "User-Agent": "Cairn",
          Accept: "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!profileResponse.ok) throw new Error("Profile unavailable");
    const profile = await profileResponse.json();
    const subject = provider === "google" ? profile.sub : profile.id;
    if (
      (typeof subject !== "string" && typeof subject !== "number") ||
      !String(subject)
    )
      throw new Error("Invalid identity");
    const current = await sessionToken();
    if (saved.binding && (!current || createHash("sha256").update(current).digest("hex") !== saved.binding))
      throw new Error("Session changed");
    const session = await fetch(
      new URL(saved.binding ? "/api/web/identities" : "/api/web/sessions", process.env.CAIRN_API_URL!),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(saved.binding ? {"X-Cairn-Session": current} : {}),
          "X-Cairn-API-Key": process.env.CAIRN_API_KEY!,
        },
        body: JSON.stringify({ provider, subject: String(subject) }),
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      },
    );
    if (session.status === 403) throw new Error("Invited only");
    if (session.status === 409) throw new Error("Already linked");
    if (!session.ok) throw new Error("Account unavailable");
    const token = saved.binding ? current : (await session.json()).token;
    const destination = saved.binding
      ? `/operator/settings?connected=${encodeURIComponent(provider)}`
      : sanitizeReturnTo(saved.returnTo);
    const response = NextResponse.redirect(new URL(destination, appOrigin()));
    if (!saved.binding) response.cookies.set(SESSION_COOKIE, token, cookieOptions());
    if (provider === "github") response.cookies.set(connectionCookie, sealToken(tokens.accessToken(), token), cookieOptions());
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    const reason = existingSession
      ? message === "Already linked"
        ? "identity_conflict"
        : "connection"
      : message === "Expired state"
        ? "expired"
        : message === "Invited only"
          ? "invited"
          : message === "Session changed"
            ? "session_expired"
            : "signin";
    return NextResponse.redirect(
      new URL(
        existingSession
          ? `/operator/settings?error=${reason}`
          : `/operator/sign-in?error=${reason}`,
        appOrigin(),
      ),
    );
  }
}
