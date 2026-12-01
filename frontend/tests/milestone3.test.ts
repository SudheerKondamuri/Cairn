import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeEmailInput,
  validateEmailInput,
  validateMfaOrRecoveryCode,
  validateOpaqueTokenFormat,
  validatePasswordConfirmation,
  validatePasswordStrength,
  validateTotpCode,
} from "../src/lib/auth-validation";

test("normalizeEmailInput trims and lowercases addresses", () => {
  assert.equal(normalizeEmailInput("  Alex.Rivera@Org.DEV  "), "alex.rivera@org.dev");
});

test("validateEmailInput accepts valid emails and rejects malformed ones", () => {
  assert.equal(validateEmailInput("security@cairn.dev"), null);
  assert.ok(validateEmailInput(""));
  assert.ok(validateEmailInput("not-an-email"));
  assert.ok(validateEmailInput("user@localhost"));
  assert.ok(validateEmailInput("has space@example.com"));
});

test("validatePasswordStrength enforces minimum length, complexity, or 14+ char passphrase", () => {
  assert.ok(validatePasswordStrength("short1!"));
  assert.ok(validatePasswordStrength("          "));
  assert.ok(validatePasswordStrength("password123"));
  assert.ok(validatePasswordStrength("lettersonly"));
  assert.equal(validatePasswordStrength("cairn2026!"), null);
  assert.equal(validatePasswordStrength("correct horse battery staple"), null);
});

test("validatePasswordConfirmation checks strength and equality", () => {
  assert.ok(validatePasswordConfirmation("short", "short"));
  assert.equal(
    validatePasswordConfirmation("cairn-secure-99", "cairn-secure-98"),
    "Passwords do not match.",
  );
  assert.equal(
    validatePasswordConfirmation("cairn-secure-99", "cairn-secure-99"),
    null,
  );
});

test("validateTotpCode accepts 6-digit codes with optional whitespace/dash", () => {
  assert.equal(validateTotpCode("123456"), null);
  assert.equal(validateTotpCode("123 456"), null);
  assert.equal(validateTotpCode("123-456"), null);
  assert.ok(validateTotpCode("12345"));
  assert.ok(validateTotpCode("abcdef"));
});

test("validateMfaOrRecoveryCode accepts both 6-digit TOTP and XXXX-XXXX recovery codes", () => {
  assert.equal(validateMfaOrRecoveryCode("654321"), null);
  assert.equal(validateMfaOrRecoveryCode("ABCD-2345"), null);
  assert.equal(validateMfaOrRecoveryCode("abcd2345"), null);
  assert.ok(validateMfaOrRecoveryCode("123"));
  assert.ok(validateMfaOrRecoveryCode("INVALID-CODE-TOO-LONG"));
});

test("validateOpaqueTokenFormat accepts URL-safe tokens and rejects empty or unsafe input", () => {
  assert.equal(validateOpaqueTokenFormat("abcDEF123456_7890-xyz"), true);
  assert.equal(validateOpaqueTokenFormat(""), false);
  assert.equal(validateOpaqueTokenFormat("short"), false);
  assert.equal(validateOpaqueTokenFormat("token with spaces 12345"), false);
  assert.equal(validateOpaqueTokenFormat("<script>alert(1)</script>"), false);
});
