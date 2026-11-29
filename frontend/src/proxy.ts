import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  const path = request.nextUrl.pathname + request.nextUrl.search;
  headers.set("x-cairn-return-to", path);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/workspace/:path*"],
};

