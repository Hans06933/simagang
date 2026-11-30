const router = require('express').Router();
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const prisma = require('../config/db');

// ======================================================
// MIDDLEWARE: PASTIKAN HANYA PESERTA YANG LOGIN
// ======================================================

const isPeserta = (req, res, next) => {
  if (!req.session || !req.session.user) {
    return res.redirect('/login');
  }

  if (req.session.user.role !== 'peserta') {
    return res.redirect('/admin');
  }

  next();
};

// ======================================================
// KONFIGURASI UPLOAD FOTO PROFIL (MAX 5 MB)
// ======================================================

const uploadFolder = path.join(__dirname, '../../public/uploads');

// Pastikan folder upload tersedia
if (!fs.existsSync(uploadFolder)) {
  fs.mkdirSync(uploadFolder, { recursive: true });
}

// Konfigurasi penyimpanan Multer
const storageProfile = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadFolder);
  },

  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
    const userId = req.session && req.session.user ? req.session.user.id : 'unknown';
    const filename = `peserta-${userId}-${Date.now()}${ext}`;
    cb(null, filename);
  }
});

// Validasi tipe file (mendukung JPG, JPEG, PNG, WEBP, serta HEIC/HEIF dari HP)
const fileFilterProfile = (req, file, cb) => {
  const allowedMimeTypes = [
    'image/jpeg',
    'image/jpg',
    'image/pjpeg',
    'image/png',
    'image/webp',
    'image/heic',
    'image/heif',
    'image/heic-sequence',
    'image/heif-sequence'
  ];

  const allowedExtensions = [
    '.jpg',
    '.jpeg',
    '.png',
    '.webp',
    '.heic',
    '.heif'
  ];

  const mime = (file.mimetype || '').toLowerCase();
  const ext = path.extname(file.originalname || '').toLowerCase();

  if (allowedMimeTypes.includes(mime) || allowedExtensions.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error(`Format foto (${mime || ext || 'tidak dikenal'}) tidak didukung. Gunakan JPG, JPEG, PNG, WEBP, atau HEIC.`));
  }
};

// Upload foto maksimal 5 MB
const uploadProfile = multer({
  storage: storageProfile,
  fileFilter: fileFilterProfile,
  limits: {
    fileSize: 5 * 1024 * 1024
  }
});

const handleUploadProfile = (req, res, next) => {
  const contentLength = Number(req.headers['content-length'] || 0);
  console.log('[POST /peserta/profil] Mulai request | Content-Type:', req.headers['content-type'], '| Content-Length:', contentLength);

  let isHandled = false;

  const safeRedirect = (msg) => {
    if (isHandled || res.headersSent) return;
    isHandled = true;
    req.flash('error', msg);
    return res.redirect('/peserta/profil');
  };

  const cleanupFile = () => {
    if (req.file && req.file.path && fs.existsSync(req.file.path)) {
      fs.unlink(req.file.path, () => {});
    }
  };

  req.on('aborted', () => {
    console.error('[POST /peserta/profil] EVENT: req aborted sebelum selesai');
    cleanupFile();
  });

  req.on('close', () => {
    console.log('[POST /peserta/profil] EVENT: req close | req.complete:', req.complete);
  });

  uploadProfile.single('fotoProfil')(req, res, (err) => {
    if (!err) {
      isHandled = true;
      console.log('[POST /peserta/profil] Upload selesai | file:', req.file ? req.file.filename : 'tidak ada file');
      return next();
    }

    console.error('[POST /peserta/profil] Error saat upload:', {
      name: err.name,
      code: err.code,
      type: err.type,
      message: err.message,
      contentLength
    });

    cleanupFile();

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return safeRedirect('Ukuran foto maksimal 5 MB.');
      }

      if (err.message && err.message.includes('Unexpected end of form')) {
        return safeRedirect('Data upload tidak terkirim lengkap dari perangkat. Coba pilih ulang foto dari galeri/penyimpanan lokal HP.');
      }

      return safeRedirect(`Gagal mengunggah foto (${err.code || err.message}). Silakan coba lagi.`);
    }

    if (err.message && err.message.includes('Unexpected end of form')) {
      if (contentLength === 0 && (req.headers['content-type'] || '').includes('multipart/form-data')) {
        return safeRedirect('Data unggahan kosong (0 byte). Silakan pilih ulang foto dari perangkat Anda.');
      }
      return safeRedirect('Proses pengiriman form terputus sebelum selesai. Silakan coba lagi.');
    }

    if (err.code === 'ECONNRESET' || err.type === 'request.aborted') {
      return safeRedirect('Koneksi terputus saat mengunggah file. Silakan coba lagi.');
    }

    if (err.message && (err.message.includes('Format foto') || err.message.includes('tidak didukung'))) {
      return safeRedirect(err.message);
    }

    return safeRedirect('Terjadi gangguan saat mengirim data profil. Silakan coba lagi.');
  });
};

// ======================================================
// 1. HALAMAN DASHBOARD PESERTA
// ======================================================

router.get('/', isPeserta, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: {
        id: req.session.user.id
      },
      include: {
        pendaftaran: {
          include: {
            bidang: true
          }
        }
      }
    });

    if (!user) {
      req.session.user = null;
      return res.redirect('/login');
    }

    res.render('peserta/dashboard', {
      title: 'Dashboard Peserta',
      pendaftaran: user.pendaftaran,
      layout: 'layouts/peserta'
    });
  } catch (err) {
    next(err);
  }
});

// ======================================================
// 2. HALAMAN PROFIL PESERTA
// ======================================================

router.get('/profil', isPeserta, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: {
        id: req.session.user.id
      }
    });

    if (!user) {
      req.session.user = null;
      return res.redirect('/login');
    }

    res.render('peserta/profil', {
      title: 'Profil Saya',
      userData: user,
      layout: 'layouts/peserta'
    });
  } catch (err) {
    next(err);
  }
});

// ======================================================
// 3. UPDATE PROFIL PESERTA
//    Nama, Password, dan Foto Profil
// ======================================================

router.post(
  '/profil',
  isPeserta,
  handleUploadProfile,
  async (req, res, next) => {
    try {
      const { name, password } = req.body || {};

      // Ambil data user lama
      const oldUser = await prisma.user.findUnique({
        where: {
          id: req.session.user.id
        }
      });

      if (!oldUser) {
        if (req.file && req.file.path && fs.existsSync(req.file.path)) {
          fs.unlinkSync(req.file.path);
        }
        req.flash('error', 'Data pengguna tidak ditemukan.');
        return res.redirect('/peserta/profil');
      }

      const trimmedName = typeof name === 'string' && name.trim() !== ''
        ? name.trim()
        : oldUser.name;

      const dataToUpdate = {
        name: trimmedName
      };

      // ==================================================
      // UPDATE FOTO PROFIL
      // ==================================================

      if (req.file) {
        dataToUpdate.fotoProfil = req.file.filename;

        // Hapus foto lama jika tersedia
        if (oldUser.fotoProfil) {
          const oldPath = path.join(uploadFolder, oldUser.fotoProfil);
          const resolvedPath = path.resolve(oldPath);
          const resolvedFolder = path.resolve(uploadFolder);

          if (
            resolvedPath.startsWith(resolvedFolder + path.sep) &&
            fs.existsSync(resolvedPath)
          ) {
            fs.unlinkSync(resolvedPath);
          }
        }
      }

      // ==================================================
      // UPDATE PASSWORD
      // ==================================================

      if (typeof password === 'string' && password.trim() !== '') {
        dataToUpdate.password = await bcrypt.hash(password, 10);
      }

      // ==================================================
      // UPDATE DATABASE
      // ==================================================

      await prisma.user.update({
        where: {
          id: req.session.user.id
        },
        data: dataToUpdate
      });

      // ==================================================
      // UPDATE SESSION
      // ==================================================

      req.session.user.name = trimmedName;

      if (dataToUpdate.fotoProfil) {
        req.session.user.fotoProfil = dataToUpdate.fotoProfil;
      }

      // ==================================================
      // NOTIFIKASI
      // ==================================================

      req.flash('success', 'Profil berhasil diperbarui.');
      res.redirect('/peserta/profil');
    } catch (err) {
      if (req.file && req.file.path && fs.existsSync(req.file.path)) {
        fs.unlink(req.file.path, () => {});
      }
      next(err);
    }
  }
);

// ======================================================
// 4. HALAMAN REPORT HARIAN
// ======================================================

router.get('/report', isPeserta, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: {
        id: req.session.user.id
      },
      include: {
        pendaftaran: true
      }
    });

    if (!user) {
      req.session.user = null;
      return res.redirect('/login');
    }

    // Validasi status peserta
    if (
      !user.pendaftaran ||
      user.pendaftaran.status !== 'diterima'
    ) {
      req.flash(
        'error',
        'Anda belum bisa mengakses report harian. Pastikan status Anda sudah DITERIMA.'
      );
      return res.redirect('/peserta');
    }

    // Ambil laporan harian
    const laporan = await prisma.laporanHarian.findMany({
      where: {
        userId: user.id
      },
      orderBy: {
        tanggal: 'desc'
      }
    });

    res.render('peserta/report', {
      title: 'Report Harian',
      laporan,
      layout: 'layouts/peserta'
    });
  } catch (err) {
    next(err);
  }
});

// ======================================================
// 5. SUBMIT REPORT HARIAN
// ======================================================

router.post('/report', isPeserta, async (req, res, next) => {
  try {
    const {
      kegiatan,
      hasil,
      kendala,
      tanggal
    } = req.body || {};

    const user = await prisma.user.findUnique({
      where: {
        id: req.session.user.id
      },
      include: {
        pendaftaran: true
      }
    });

    if (!user) {
      req.session.user = null;
      return res.redirect('/login');
    }

    // Validasi peserta diterima
    if (
      !user.pendaftaran ||
      user.pendaftaran.status !== 'diterima'
    ) {
      req.flash(
        'error',
        'Anda tidak memiliki akses untuk mengirim report.'
      );
      return res.redirect('/peserta');
    }

    // Validasi data laporan
    if (
      !kegiatan ||
      !hasil ||
      !tanggal
    ) {
      req.flash(
        'error',
        'Kegiatan, hasil, dan tanggal wajib diisi.'
      );
      return res.redirect('/peserta/report');
    }

    // Simpan laporan harian
    await prisma.laporanHarian.create({
      data: {
        userId: user.id,
        tanggal: new Date(tanggal),
        kegiatan,
        hasil,
        kendala: kendala || ''
      }
    });

    req.flash('success', 'Report harian berhasil dikirim.');
    res.redirect('/peserta/report');
  } catch (err) {
    next(err);
  }
});

// ======================================================
// ERROR HANDLER ROUTER
// ======================================================

router.use((err, req, res, next) => {
  if (
    err.code === 'ECONNRESET' ||
    err.type === 'request.aborted' ||
    (err.message && err.message.includes('Unexpected end of form'))
  ) {
    req.flash('error', 'Pengiriman form terputus. Silakan coba ulang.');
    return res.redirect('/peserta/profil');
  }

  next(err);
});

// ======================================================
// EXPORT ROUTER
// ======================================================

module.exports = router;