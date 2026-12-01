/**
 * Pure client/shared authentication validation helpers aligned with core/auth_security.py.
 */

const EMAIL_RE = /^[^@\s]{1,64}@[^@\s]{1,180}\.[^@\s]{2,24}$/;

const COMMON_WEAK_PASSWORDS = new Set([
  "password",
  "password1",
  "password123",
  "12345678",
  "123456789",
  "1234567890",
  "qwerty123",
  "letmein123",
  "admin123",
  "welcome123",
  "changeme123",
  "cairn12345",
]);

export function normalizeEmailInput(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateEmailInput(raw: string): string | null {
  const email = normalizeEmailInput(raw);
  if (!email) return "Enter your email address.";
  if (email.length > 254 || !EMAIL_RE.test(email)) {
    return "Enter a valid email address.";
  }
  return null;
}

export function validatePasswordStrength(password: string): string | null {
  if (password.length < 10 || password.length > 128) {
    return "Choose a password between 10 and 128 characters.";
  }
  if (!password.trim()) {
    return "Password cannot be blank spaces.";
  }
  if (COMMON_WEAK_PASSWORDS.has(password.trim().toLowerCase())) {
    return "Choose a less predictable password.";
  }
  if (password.length < 14) {
    const hasLetter = /[A-Za-z]/.test(password);
    const hasNonLetter = /[^A-Za-z]/.test(password);
    if (!hasLetter || !hasNonLetter) {
      return "Include letters plus at least one number or symbol, or use a passphrase of 14+ characters.";
    }
  }
  return null;
}

export function validatePasswordConfirmation(
  password: string,
  confirmation: string,
): string | null {
  const strength = validatePasswordStrength(password);
  if (strength) return strength;
  if (password !== confirmation) {
    return "Passwords do not match.";
  }
  return null;
}

export function validateTotpCode(raw: string): string | null {
  const cleaned = raw.replace(/[\s-]+/g, "");
  if (!/^\d{6}$/.test(cleaned)) {
    return "Enter the 6-digit code from your authenticator app.";
  }
  return null;
}

export function validateMfaOrRecoveryCode(raw: string): string | null {
  const cleaned = raw.replace(/[\s-]+/g, "").toUpperCase();
  if (/^\d{6}$/.test(cleaned)) return null;
  if (/^[A-Z2-9]{8}$/.test(cleaned)) return null;
  return "Enter a 6-digit authenticator code or an 8-character recovery code (XXXX-XXXX).";
}

export function validateOpaqueTokenFormat(raw: string): boolean {
  const trimmed = raw.trim();
  return trimmed.length >= 12 && trimmed.length <= 256 && /^[A-Za-z0-9._~-]+$/.test(trimmed);
}
