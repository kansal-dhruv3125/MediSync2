const rateLimit = require("express-rate-limit");

/**
 * Strict rate limiting for the credential endpoints.
 *
 * Motivation: /api/auth/login and /api/auth/signup had no brute-force protection,
 * so an attacker could try unlimited passwords. Ten attempts per IP per 15 minutes
 * makes guessing impractical while staying comfortable for a real user.
 *
 * Separate instances are used per route so a burst of logins cannot lock a user
 * out of creating an account (each endpoint has its own 10/15min budget).
 */

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;

// Same error envelope as the rest of the API (success/message) so clients that
// only understand the documented shape can still handle a 429.
function tooManyRequests(_req, res) {
  res.status(429).json({
    success: false,
    message: "Too many authentication attempts. Please try again in 15 minutes.",
  });
}

function createAuthLimiter() {
  return rateLimit({
    windowMs: WINDOW_MS,
    limit: MAX_ATTEMPTS,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: tooManyRequests,
  });
}

const loginLimiter = createAuthLimiter();
const signupLimiter = createAuthLimiter();

module.exports = { loginLimiter, signupLimiter };
