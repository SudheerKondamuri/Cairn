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

type EnvRecord = Record<string, string | undefined>;

const PLACEHOLDER_PATTERNS = [
  /^replace[-_]?me$/i,
  /^changeme$/i,
  /^placeholder$/i,
  /^your[-_].+$/i,
  /^(https?:\/\/)?example-llm-host\b/i,
  /^example\.invalid$/i,
];

export function isConfiguredValue(value: string | undefined): boolean {
  const trimmed = (value || "").trim();
  if (!trimmed) return false;
  return !PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(trimmed));
}

function truthyFlag(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined) return defaultValue;
  return ["1", "true", "yes"].includes(value.trim().toLowerCase());
}

export function passwordAuthEnabledFromEnv(env: EnvRecord = process.env): boolean {
  return (env.CAIRN_PASSWORD_AUTH || "true").trim().toLowerCase() !== "false";
}

export function emailDeliveryEnabledFromEnv(env: EnvRecord = process.env): boolean {
  const provider = (env.CAIRN_EMAIL_PROVIDER || "none").trim().toLowerCase();
  if (provider === "console") return true;
  if (provider === "smtp") {
    return (
      isConfiguredValue(env.CAIRN_SMTP_HOST) &&
      isConfiguredValue(env.CAIRN_EMAIL_FROM)
    );
  }
  return false;
}

export function configuredProvidersFromEnv(env: EnvRecord = process.env): {
  google: boolean;
  github: boolean;
} {
  return {
    google:
      isConfiguredValue(env.GOOGLE_CLIENT_ID) &&
      isConfiguredValue(env.GOOGLE_CLIENT_SECRET),
    github:
      isConfiguredValue(env.GITHUB_CLIENT_ID) &&
      isConfiguredValue(env.GITHUB_CLIENT_SECRET),
  };
}

export function defaultCapabilitiesFromEnv(
  env: EnvRecord = process.env,
): Capabilities {
  const local = env.CAIRN_ACCESS_MODE === "local";
  return {
    mode: local ? "local" : "hosted",
    features: {
      application_audit: truthyFlag(env.CAIRN_FEATURE_APPLICATION_AUDIT, false),
      claim_review: truthyFlag(env.CAIRN_FEATURE_CLAIM_REVIEW, true),
      legacy_verification: true,
      password_auth: passwordAuthEnabledFromEnv(env),
      mfa_totp: !local,
    },
    dependencies: {
      local_scanner: truthyFlag(env.CAIRN_LOCAL_SCANNER_ENABLED, false)
        ? "available"
        : local
          ? "unavailable"
          : "disabled_by_policy",
      cloud_isolation:
        isConfiguredValue(env.CELESTO_API_KEY) ||
        isConfiguredValue(env.CELESTO_API_TOKEN)
          ? "available"
          : "unavailable",
      configured_model:
        isConfiguredValue(env.CAIRN_CHAT_BASE_URL) &&
        isConfiguredValue(env.CAIRN_CHAT_MODEL)
          ? "available"
          : "unavailable",
      github_app:
        isConfiguredValue(env.GITHUB_APP_SLUG) ||
        isConfiguredValue(env.GITHUB_APP_ID)
          ? "available"
          : "unavailable",
      email_delivery: emailDeliveryEnabledFromEnv(env)
        ? "available"
        : "unavailable",
      local_lookup: "available",
    },
  };
}
