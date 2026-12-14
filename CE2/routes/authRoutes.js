const express = require("express");
const { signup, login, me } = require("../controllers/authController");
const { requireAuth } = require("../middleware/authMiddleware");
const { loginLimiter, signupLimiter } = require("../middleware/rateLimitMiddleware");

const router = express.Router();

// Credential endpoints are rate limited; /me is not (it is cheap and needs a valid token)
router.post("/signup", signupLimiter, signup);
router.post("/login", loginLimiter, login);
router.get("/me", requireAuth, me);

module.exports = router;
