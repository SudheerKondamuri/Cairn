import { cookies } from "next/headers";
import { cache } from "react";
export const SESSION_COOKIE = "cairn_session";
export const SESSION_SECONDS = 8 * 60 * 60;
export type CapabilityState =
  | "available"
  | "unavailable"
  | "disabled_by_policy"
  | "unknown";

export type Capabilities = {
  mode: "local" | "hosted";
  features: {
    application_audit: boolean;
    claim_review: boolean;
    legacy_verification: boolean;
    password_auth?: boolean;
    mfa_totp?: boolean;
  };
  dependencies: {
    local_scanner: CapabilityState;
    cloud_isolation: CapabilityState;
    configured_model: CapabilityState;
    github_app: CapabilityState;
    email_delivery?: CapabilityState;
    local_lookup: CapabilityState;
  };
};

export type Account = {
  account_id: string;
  admin: boolean;
  local?: boolean;
  display_name?: string;
  email?: string;
  email_verified?: boolean;
  has_password?: boolean;
  mfa_enabled?: boolean;
  recovery_codes_remaining?: number;
  identities: string[];
  allowance: {
    limit: number | null;
    used: number;
    remaining: number | null;
    trial_remaining: number | null;
    paused: boolean;
    request_pending: boolean;
    unlimited?: boolean;
  };
  capabilities?: Capabilities;
};

export function passwordAuthEnabled(): boolean {
  return (process.env.CAIRN_PASSWORD_AUTH || "true").toLowerCase() !== "false";
}

export function emailDeliveryEnabled(): boolean {
  const provider = (process.env.CAIRN_EMAIL_PROVIDER || "none").trim().toLowerCase();
  if (provider === "console") return true;
  if (provider === "smtp") {
    return Boolean(
      (process.env.CAIRN_SMTP_HOST || "").trim() &&
        (process.env.CAIRN_EMAIL_FROM || "").trim(),
    );
  }
  return false;
}

export function defaultCapabilitiesFromEnv(): Capabilities {
  const local = process.env.CAIRN_ACCESS_MODE === "local";
  return {
    mode: local ? "local" : "hosted",
    features: {
      application_audit: ["1", "true", "yes"].includes(
        (process.env.CAIRN_FEATURE_APPLICATION_AUDIT || "").toLowerCase(),
      ),
      claim_review: ["1", "true", "yes"].includes(
        (process.env.CAIRN_FEATURE_CLAIM_REVIEW || "").toLowerCase(),
      ),
      legacy_verification: true,
      password_auth: passwordAuthEnabled(),
      mfa_totp: !local,
    },
    dependencies: {
      local_scanner: ["1", "true", "yes"].includes(
        (process.env.CAIRN_LOCAL_SCANNER_ENABLED || "").toLowerCase(),
      )
        ? "available"
        : local
          ? "unavailable"
          : "disabled_by_policy",
      cloud_isolation:
        process.env.CELESTO_API_KEY || process.env.CELESTO_API_TOKEN
          ? "available"
          : "unavailable",
      configured_model:
        process.env.CAIRN_CHAT_BASE_URL && process.env.CAIRN_CHAT_MODEL
          ? "available"
          : "unavailable",
      github_app:
        process.env.GITHUB_APP_SLUG || process.env.GITHUB_APP_ID
          ? "available"
          : "unavailable",
      email_delivery: emailDeliveryEnabled() ? "available" : "unavailable",
      local_lookup: "available",
    },
  };
}

export function sanitizeReturnTo(value: unknown): string {
  if (typeof value !== "string") return "/workspace";
  const trimmed = value.trim();
  if (
    trimmed.length > 512 ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    trimmed.includes("@")
  ) {
    return "/workspace";
  }
  try {
    const parsed = new URL(trimmed, "https://cairn.invalid");
    if (parsed.origin !== "https://cairn.invalid") {
      return "/workspace";
    }
    const pathname = parsed.pathname
      .replace(/^\/operator\/investigations(?=\/|$)/, "/workspace/verifications")
      .replace(/^\/operator(?=\/|$)/, "/workspace");
    if (
      (pathname !== "/workspace" && !pathname.startsWith("/workspace/")) ||
      pathname === "/workspace/sign-in" ||
      pathname === "/workspace/sign-in/"
    ) {
      return "/workspace";
    }
    return pathname + parsed.search;
  } catch {
    return "/workspace";
  }
}
export function configuredProviders() {
  return {
    google:
      !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET,
    github:
      !!process.env.GITHUB_CLIENT_ID && !!process.env.GITHUB_CLIENT_SECRET,
  };
}
export function authConfigured() {
  const p = configuredProviders();
  return p.google || p.github;
}
export async function localAccessEnabled() {
  return process.env.CAIRN_ACCESS_MODE === "local";
}
export async function accountHeaders(): Promise<Record<string,string>> {
  const token = await sessionToken();
  const isLocal = await localAccessEnabled();
  return {
    ...(token ? { "X-Cairn-Session": token } : {}),
    ...(isLocal ? { "X-Cairn-Local": "true" } : {}),
  };
}
export async function sessionToken() {
  return (await cookies()).get(SESSION_COOKIE)?.value || "";
}
export const currentAccount = cache(async (): Promise<Account | null> => {
  const isLocal = await localAccessEnabled();
  const token = await sessionToken();
  if (!token && !isLocal) return null;

  if (
    !process.env.CAIRN_API_URL ||
    !process.env.CAIRN_API_KEY || process.env.CAIRN_API_KEY === "replace-me"
  ) {
    return null;
  }

  try {
    const headers: Record<string, string> = {
      ...(await accountHeaders()),
    };
    if (process.env.CAIRN_API_KEY) {
      headers["X-Cairn-API-Key"] = process.env.CAIRN_API_KEY;
    }
    const response = await fetch(
      new URL("/api/web/account", process.env.CAIRN_API_URL),
      {
        headers,
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      },
    );
    if (response.ok) {
      return await response.json();
    }
  } catch {
    // API server may be offline or booting
  }

  return null;
});
export async function signedIn() {
  return !!(await currentAccount());
}
export function appOrigin() {
  const url = new URL(process.env.CAIRN_APP_ORIGIN || "http://localhost:3000");
  if (
    process.env.CAIRN_ACCESS_MODE === "local" ||
    url.protocol === "https:" ||
    (
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname)
    )
  )
    return url.origin;
  throw new Error("Public origin requires HTTPS");
}
export function sameOrigin(request: Request) {
  try {
    const origin = request.headers.get("origin");
    return origin === appOrigin();
  } catch {
    return false;
  }
}
export function cookieOptions() {
  return {
    httpOnly: true,
    secure: appOrigin().startsWith("https:"),
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_SECONDS,
  };
}
export async function boundedBody(request: Request, max: number) {
  if (Number(request.headers.get("content-length")) > max)
    throw new Error("BODY_LIMIT");
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > max) {
        await reader.cancel();
        throw new Error("BODY_LIMIT");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const out = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}
