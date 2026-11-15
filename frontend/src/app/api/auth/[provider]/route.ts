import { saveState } from "@/lib/oauth-state";
import { createHash } from "node:crypto";
import { Google, GitHub, generateState, generateCodeVerifier } from "antarctic";
import { NextResponse } from "next/server";
import { appOrigin, configuredProviders, currentAccount, sanitizeReturnTo, sessionToken } from "@/lib/auth";
export const runtime = "nodejs";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ provider: string }> },
) {
  const { provider } = await params;
  const configured = configuredProviders();
  if ((provider !== "google" && provider !== "github") || !configured[provider]) {
    if (request.headers.get("accept")?.includes("text/html")) {
      return NextResponse.redirect(
        new URL("/operator/sign-in?error=provider_unavailable", appOrigin()),
      );
    }
    return NextResponse.json(
      { error: "This sign-in method is not configured." },
      { status: 503 },
    );
  }
  const reqUrl = new URL(request.url);
  const linking = reqUrl.searchParams.get("link") === "1";
  const returnTo = sanitizeReturnTo(reqUrl.searchParams.get("returnTo"));
  const session = await sessionToken();
  if (linking && (!session || !(await currentAccount())))
    return NextResponse.redirect(new URL("/operator/sign-in?error=session_expired", appOrigin()));
  const binding = linking ? createHash("sha256").update(session).digest("hex") : null;
  const state = generateState(),
    verifier = generateCodeVerifier(),
    redirect = `${appOrigin()}/api/auth/${provider}/callback`;
  const url =
    provider === "google"
      ? await new Google(
          process.env.GOOGLE_CLIENT_ID!,
          process.env.GOOGLE_CLIENT_SECRET!,
          redirect,
        ).createAuthorizationURL(state, verifier, ["openid", "profile"])
      : new GitHub(
          process.env.GITHUB_CLIENT_ID!,
          process.env.GITHUB_CLIENT_SECRET!,
          redirect,
        ).createAuthorizationURL(state, []);
  const response = NextResponse.redirect(url);
  response.cookies.set(
    "cairn_oauth",
    saveState(provider, state, verifier, binding, returnTo),
    {
      httpOnly: true,
      secure: appOrigin().startsWith("https:"),
      sameSite: "lax",
      path: "/api/auth",
      maxAge: 600,
    },
  );
  response.headers.set("Cache-Control", "no-store");
  return response;
}
