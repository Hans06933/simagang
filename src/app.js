const express = require('express');
const session = require('express-session');
const flash = require('connect-flash');
const expressLayouts = require('express-ejs-layouts');
const path = require('path');
const prisma = require('./config/db');
require('dotenv').config();

const app = express();
const isProd = process.env.NODE_ENV === 'production';
const sessionSecret = process.env.SESSION_SECRET;

if (!sessionSecret && isProd) {
  throw new Error('SESSION_SECRET wajib diatur di environment saat production.');
}

if (isProd) {
  app.set('trust proxy', 1);
}

app.disable('x-powered-by');
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));
app.use('/uploads', express.static(path.join(__dirname, '../public/uploads')));

// Setup View Engine (EJS)
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '../views'));
app.use(expressLayouts);
app.set('layout', 'layouts/main');

// Setup Session & Flash Message
app.use(session({
  secret: sessionSecret || 'dev_only_fallback_secret_change_in_env',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 1000 * 60 * 60 * 24,
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd
  }
}));

app.use(flash());

// Middleware untuk mengirim data user, flash, & notifikasi admin ke semua halaman EJS
app.use(async (req, res, next) => {
  res.locals.success = req.flash('success');
  res.locals.error = req.flash('error');
  res.locals.notifCount = 0;
  res.locals.notifList = [];

  try {
    if (req.session.user && req.session.user.id) {
      // --- BAGIAN INI YANG DIUBAH ---
      const userDb = await prisma.user.findUnique({
        where: { id: req.session.user.id },
        include: { pendaftaran: true } // <-- [TAMBAHKAN INI] untuk mengambil data pendaftaran
      });

      if (userDb) {
        // Perbarui data dalam sesi dengan data terbaru dari DB termasuk pendaftarannya
        req.session.user = {
          id: userDb.id,
          name: userDb.name,
          email: userDb.email,
          role: userDb.role,
          bidangId: userDb.bidangId,
          fotoProfil: userDb.fotoProfil,
          pendaftaran: userDb.pendaftaran // <-- [TAMBAHKAN INI] untuk menyimpan ke session
        };
        // ----------------------------------

        res.locals.user = req.session.user;

        if (userDb.role !== 'peserta') {
          const whereClause = userDb.role === 'superadmin'
            ? { status: 'pending' }
            : { bidangId: userDb.bidangId, status: 'pending' };

          const [pendingCount, pendingList] = await Promise.all([
            prisma.pendaftaran.count({ where: whereClause }),
            prisma.pendaftaran.findMany({
              where: whereClause,
              take: 3,
              orderBy: { createdAt: 'desc' },
              include: { bidang: true }
            })
          ]);

          res.locals.notifCount = pendingCount;
          res.locals.notifList = pendingList;
        }
      } else {
        req.session.user = null;
        res.locals.user = null;
      }
    } else {
      res.locals.user = null;
    }
  } catch (err) {
    console.error('Gagal memuat data user/notifikasi:', err);
    res.locals.user = null;
  }

  next();
});

// === PANGGIL SEMUA ROUTES ===
app.use('/', require('./routes/index'));
app.use('/', require('./routes/auth'));
app.use('/pendaftaran', require('./routes/pendaftaran'));
app.use('/peserta', require('./routes/peserta'));
app.use('/admin', require('./routes/admin'));

// Handler 404 (Jika halaman tidak ditemukan)
app.use((req, res) => {
  res.status(404).send('Halaman Tidak Ditemukan (404)');
});

// Error Handler (hindari redirect langsung ke Referer eksternal)
app.use((err, req, res, next) => {
  console.error(err.stack);
  req.flash('error', isProd ? 'Terjadi kesalahan pada server' : (err.message || 'Terjadi kesalahan pada server'));

  const referer = req.header('Referer');
  let safeRedirect = '/';

  if (referer) {
    try {
      const parsedUrl = new URL(referer);
      if (parsedUrl.origin === `${req.protocol}://${req.get('host')}`) {
        safeRedirect = `${parsedUrl.pathname}${parsedUrl.search}`;
      }
    } catch (_) {
      safeRedirect = '/';
    }
  }

  res.redirect(safeRedirect);
});

module.exports = app;