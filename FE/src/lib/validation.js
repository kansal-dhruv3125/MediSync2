/**
 * Client-side validation mirroring the CE2 API rules.
 * The server remains authoritative; this only gives fast, readable feedback.
 */

export const PASSWORD_MIN_LENGTH = 8; // characters
export const PASSWORD_MAX_BYTES = 72; // UTF-8 bytes (bcrypt input limit)

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[a-z0-9_]+$/;

/** UTF-8 byte length — multi-byte characters count more than one byte. */
export function utf8ByteLength(value) {
  return new TextEncoder().encode(String(value ?? "")).length;
}

export function validatePassword(password) {
  const value = String(password ?? "");
  if (!value) return "Password is required.";
  if (value.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  }
  if (utf8ByteLength(value) > PASSWORD_MAX_BYTES) {
    return `Password must be at most ${PASSWORD_MAX_BYTES} bytes (UTF-8). Shorten it or avoid accented/emoji characters.`;
  }
  return null;
}

export function validateUsername(username) {
  const value = String(username ?? "").trim().toLowerCase();
  if (!value) return "Username is required.";
  if (value.length < 3) return "Username must be at least 3 characters.";
  if (value.length > 30) return "Username must be at most 30 characters.";
  if (!USERNAME_PATTERN.test(value)) {
    return "Username may only contain letters, numbers and underscores.";
  }
  return null;
}

export function validateEmail(email) {
  const value = String(email ?? "").trim();
  if (!value) return "Email is required.";
  if (!EMAIL_PATTERN.test(value)) return "Please enter a valid email address.";
  return null;
}

/** Returns a field -> message map; empty object means valid. */
export function validateSignup({ username, email, password, confirmPassword }) {
  const errors = {};

  const usernameError = validateUsername(username);
  if (usernameError) errors.username = usernameError;

  const emailError = validateEmail(email);
  if (emailError) errors.email = emailError;

  const passwordError = validatePassword(password);
  if (passwordError) errors.password = passwordError;

  if (!confirmPassword) {
    errors.confirmPassword = "Please confirm your password.";
  } else if (confirmPassword !== password) {
    errors.confirmPassword = "Passwords do not match.";
  }

  return errors;
}

export function validateLogin({ identifier, password }) {
  const errors = {};

  if (!String(identifier ?? "").trim()) {
    errors.identifier = "Username or email is required.";
  }

  if (!password) {
    errors.password = "Password is required.";
  } else if (utf8ByteLength(password) > PASSWORD_MAX_BYTES) {
    errors.password = `Password must be at most ${PASSWORD_MAX_BYTES} bytes (UTF-8).`;
  }

  return errors;
}
