import { createHmac, timingSafeEqual } from "node:crypto";

function sign(value: string) {
  const key = process.env.CAIRN_API_KEY;
  if (!key || key === "replace-me") throw Error("Configure the service key.");
  return createHmac("sha256", key)
    .update("cairn/oauth/v1\0" + value)
    .digest();
}

export function saveState(
  provider: string,
  state: string,
  verifier: string,
  binding: string | null,
  returnTo = "/workspace",
) {
  const payload = Buffer.from(
    JSON.stringify({
      provider,
      state,
      verifier,
      binding,
      returnTo,
      expires: Date.now() + 600000,
    }),
  ).toString("base64url");
  return payload + "." + sign(payload).toString("base64url");
}

export function readState(cookie: string) {
  const parts = cookie.split(".");
  if (parts.length !== 2) throw Error("Invalid state");
  const signature = Buffer.from(parts[1], "base64url");
  const expected = sign(parts[0]);
  if (
    signature.length !== expected.length ||
    !timingSafeEqual(signature, expected)
  )
    throw Error("Invalid state");
  const value = JSON.parse(Buffer.from(parts[0], "base64url").toString());
  if (typeof value.expires !== "number" || value.expires < Date.now())
    throw Error("Expired state");
  return value;
}
