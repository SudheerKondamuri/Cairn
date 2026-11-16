import { NextResponse } from "next/server";
import { boundedBody, sameOrigin, signedIn } from "@/lib/auth";
import {
  githubToken,
  GitHubError,
  repositories,
  revisionEvidence,
} from "@/lib/github-connection";
import { upstream, UpstreamError } from "@/lib/upstream";

export const dynamic = "force-dynamic";
function failure(error: unknown) {
  const known = error instanceof GitHubError || error instanceof UpstreamError;
  return NextResponse.json(
    { error: known ? error.message : "Repository service is unavailable." },
    { status: known ? error.status : 503 },
  );
}
export async function GET() {
  if (!(await signedIn()))
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const token = await githubToken();
  const slug = process.env.GITHUB_APP_SLUG;
  const install =
    slug && /^[a-z0-9-]+$/.test(slug)
      ? `https://github.com/apps/${slug}/installations/new`
      : null;
  try {
    return NextResponse.json(
      {
        connected: !!token,
        install,
        repositories: token ? await repositories(token) : [],
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
export async function POST(request: Request) {
  if (!(await signedIn()))
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!sameOrigin(request))
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  const token = await githubToken();
  if (!token)
    return NextResponse.json(
      { error: "Connect GitHub first." },
      { status: 403 },
    );
  try {
    let data;
    try {
      data = JSON.parse(
        new TextDecoder().decode(await boundedBody(request, 32000)),
      );
    } catch {
      return NextResponse.json(
        { error: "Invalid submission." },
        { status: 400 },
      );
    }
    if (
      !Number.isSafeInteger(data?.repo) ||
      typeof data.ref !== "string" ||
      data.ref.length > 200 ||
      typeof data.claim !== "string" ||
      !data.claim.trim() ||
      data.claim.length > 20000
    )
      return NextResponse.json(
        { error: "Select a repository and enter a claim." },
        { status: 400 },
      );
    const key = request.headers.get("Idempotency-Key") || "";
    if (key.length < 16 || key.length > 128)
      return NextResponse.json(
        { error: "Invalid submission identifier." },
        { status: 400 },
      );
    const evidence = await revisionEvidence(token, data.repo, data.ref);
    const response = await upstream("/api/web/revision-reviews", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": request.headers.get("Idempotency-Key") || "",
      },
      body: JSON.stringify({
        claim: data.claim,
        requested_ref: data.ref,
        repository_id: data.repo,
        ...evidence,
      }),
    });
    return NextResponse.json(await response.json(), {
      status: response.status,
    });
  } catch (error) {
    return failure(error);
  }
}
