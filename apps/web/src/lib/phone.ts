const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

/**
 * Strips all non-numeric characters and enforces a maximum of 10 digits.
 */
export function sanitizeIndianMobileInput(value: string): string {
  return value.replace(/\D/g, "").slice(0, 10);
}

/**
 * Validates an optional 10-digit Indian mobile number (first digit 6-9).
 * Returns null when valid (including empty), or a user-facing error message.
 */
export function validateOptionalIndianMobile(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  if (!/^\d+$/.test(trimmed)) {
    return "Enter numeric digits only (0-9), without spaces, symbols, or +91.";
  }
  if (trimmed.length < 10) {
    return `Enter all 10 digits of your mobile number (${trimmed.length}/10 entered).`;
  }
  if (trimmed.length > 10) {
    return "Mobile number cannot exceed 10 digits.";
  }
  if (!INDIAN_MOBILE_REGEX.test(trimmed)) {
    return "Indian mobile numbers must start with 6, 7, 8, or 9.";
  }
  return null;
}
