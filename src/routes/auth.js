const router = require('express').Router();
const auth = require('../controllers/authController');

const WINDOW_MS = 15 * 60 * 1000; // 15 menit
const MAX_ATTEMPTS = 10; // Maksimal 10 percobaan per IP dalam window
const loginAttempts = new Map();

function loginRateLimiter(req, res, next) {
  const key = req.ip || req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  const record = loginAttempts.get(key);

  if (!record || now > record.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return next();
  }

  if (record.count >= MAX_ATTEMPTS) {
    req.flash('error', 'Terlalu banyak percobaan login. Silakan coba lagi beberapa menit lagi.');
    return res.redirect('/login');
  }

  record.count += 1;
  return next();
}

router.get('/login', auth.loginForm);
router.post('/login', loginRateLimiter, auth.login);
router.post('/logout', auth.logout);

module.exports = router;