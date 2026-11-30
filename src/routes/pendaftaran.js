const router = require('express').Router();
const ctrl = require('../controllers/pendaftaranController');
const upload = require('../middlewares/upload');

const WINDOW_MS = 15 * 60 * 1000; // 15 menit
const MAX_SUBMISSIONS = 15; // Maksimal 15 submit per IP dalam 15 menit
const submitAttempts = new Map();

function pendaftaranRateLimiter(req, res, next) {
  const key = req.ip || req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  const record = submitAttempts.get(key);

  if (!record || now > record.resetAt) {
    submitAttempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return next();
  }

  if (record.count >= MAX_SUBMISSIONS) {
    req.flash('error', 'Terlalu banyak pengajuan dari jaringan ini. Silakan coba lagi beberapa menit lagi.');
    return res.redirect('/pendaftaran');
  }

  record.count += 1;
  return next();
}

const uploadBerkas = upload.pdfOnly.fields([
  { name: 'fileCv', maxCount: 1 },
  { name: 'fileSuratPengantar', maxCount: 1 },
  { name: 'fileTranskrip', maxCount: 1 },
]);

router.get('/', ctrl.form);

router.post('/', pendaftaranRateLimiter, (req, res, next) => {
  uploadBerkas(req, res, (err) => {
    if (err) {
      return next(err);
    }
    return ctrl.store(req, res, next);
  });
});

module.exports = router;