const ExcelJS = require('exceljs');
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');
const { isAdmin, authorizeRoles } = require('../middlewares/auth');
const upload = require('../middlewares/upload');
const prisma = require('../config/db');

const isSuperAdmin = authorizeRoles('superadmin');
const VALID_STATUS = new Set(['pending', 'verifikasi', 'diterima', 'ditolak']);

function parseValidId(rawId) {
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function sanitizeExcelCell(val) {
  if (typeof val !== 'string') return val ?? '';
  return /^[=+\-@]/.test(val) ? `'${val}` : val;
}

// ==========================================
// 1. DASHBOARD & PENDAFTAR
// ==========================================
router.get('/', isAdmin, async (req, res, next) => {
  try {
    const user = req.session.user;
    const whereClause = user.role === 'superadmin' ? {} : { bidangId: user.bidangId };

    const pendaftaran = await prisma.pendaftaran.findMany({
      where: whereClause,
      include: { bidang: true },
      orderBy: { createdAt: 'desc' },
    });

    res.render('admin/dashboard', {
      title: 'Dashboard Admin',
      pendaftaran,
      layout: 'layouts/admin',
    });
  } catch (err) {
    next(err);
  }
});

router.get('/detail/:id', isAdmin, async (req, res, next) => {
  try {
    const id = parseValidId(req.params.id);
    if (!id) {
      req.flash('error', 'ID pendaftaran tidak valid.');
      return res.redirect('/admin');
    }

    const user = req.session.user;
    // Ambil data pendaftaran beserta User (peserta) dan Laporan Hariannya
    const p = await prisma.pendaftaran.findUnique({
      where: { id },
      include: { 
        bidang: true,
        user: {
          include: {
            laporan: { orderBy: { tanggal: 'desc' } } // Ambil laporan terbaru
          }
        }
      },
    });

    if (!p) {
      req.flash('error', 'Data pendaftaran tidak ditemukan.');
      return res.redirect('/admin');
    }

    if (user.role !== 'superadmin' && p.bidangId !== user.bidangId) {
      req.flash('error', 'Anda tidak memiliki akses ke data ini.');
      return res.redirect('/admin');
    }

    res.render('admin/detail', {
      title: 'Detail Pendaftaran',
      p,
      layout: 'layouts/admin',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/update/:id', isAdmin, async (req, res, next) => {
  try {
    const id = parseValidId(req.params.id);
    if (!id) {
      req.flash('error', 'ID pendaftaran tidak valid.');
      return res.redirect('/admin');
    }

    const user = req.session.user;
    const { status, catatanAdmin } = req.body;

    if (!VALID_STATUS.has(status)) {
      req.flash('error', 'Status pendaftaran tidak valid.');
      return res.redirect(`/admin/detail/${id}`);
    }

    const old = await prisma.pendaftaran.findUnique({ where: { id } });

    if (!old) {
      req.flash('error', 'Data pendaftaran tidak ditemukan.');
      return res.redirect('/admin');
    }

    if (user.role !== 'superadmin' && old.bidangId !== user.bidangId) {
      req.flash('error', 'Anda tidak memiliki akses untuk mengubah data ini.');
      return res.redirect('/admin');
    }

    await prisma.$transaction(async (tx) => {
      await tx.pendaftaran.update({
        where: { id },
        data: {
          status,
          catatanAdmin: typeof catatanAdmin === 'string' ? catatanAdmin.trim() : null,
        },
      });

      if (old.status !== 'diterima' && status === 'diterima') {
        await tx.bidang.update({
          where: { id: old.bidangId },
          data: { kuotaTerisi: { increment: 1 } },
        });
      } else if (old.status === 'diterima' && status !== 'diterima') {
        await tx.bidang.update({
          where: { id: old.bidangId },
          data: { kuotaTerisi: { decrement: 1 } },
        });
      }
    });

    req.flash('success', 'Status berhasil diperbarui');
    res.redirect('/admin');
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 2. MENU SIDEBAR LAINNYA
// ==========================================
router.get('/magang', isAdmin, async (req, res, next) => {
  try {
    const user = req.session.user;
    const whereClause = user.role === 'superadmin' ? {} : { bidangId: user.bidangId };

    const pendaftaran = await prisma.pendaftaran.findMany({
      where: whereClause,
      include: { bidang: true },
      orderBy: { createdAt: 'desc' },
    });

    res.render('admin/magang', { title: 'Daftar Magang', pendaftaran, layout: 'layouts/admin' });
  } catch (err) {
    next(err);
  }
});

// === RUTE LAPORAN YANG SUDAH DIPERBARUI ===
router.get('/laporan', isAdmin, async (req, res, next) => {
  try {
    const user = req.session.user;
    const whereClause = user.role === 'superadmin' ? {} : { bidangId: user.bidangId };

    const pendaftaran = await prisma.pendaftaran.findMany({ 
      where: whereClause,
      include: { bidang: true }
    });

    // Hitung statistik total
    const stats = {
      total: pendaftaran.length,
      diterima: pendaftaran.filter((p) => p.status === 'diterima').length,
      ditolak: pendaftaran.filter((p) => p.status === 'ditolak').length,
      pending: pendaftaran.filter((p) => p.status === 'pending' || p.status === 'verifikasi').length,
    };

    // Hitung statistik per bidang (HANYA UNTUK SUPERADMIN)
    let bidangStats = [];
    if (user.role === 'superadmin') {
      const semuaBidang = await prisma.bidang.findMany();
      bidangStats = semuaBidang.map(b => {
        const pendaftarBidang = pendaftaran.filter(p => p.bidangId === b.id);
        return {
          nama: b.namaBidang,
          total: pendaftarBidang.length,
          diterima: pendaftarBidang.filter(p => p.status === 'diterima').length,
          pending: pendaftarBidang.filter(p => p.status === 'pending' || p.status === 'verifikasi').length,
          ditolak: pendaftarBidang.filter(p => p.status === 'ditolak').length,
          kuota: b.kuotaTotal,
          terisi: b.kuotaTerisi
        };
      });
    }

    // === TAMBAHAN BARU: HITUNG TREN PENDAFTARAN 6 BULAN TERAKHIR ===
    const trendData = [];
    const trendLabels = [];
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const month = d.getMonth();
      const year = d.getFullYear();
      
      // Label (Contoh: "Nov 2026")
      trendLabels.push(`${monthNames[month]} ${year}`);
      
      // Hitung pendaftar di bulan tersebut
      const count = await prisma.pendaftaran.count({
        where: {
          ...whereClause, // Tetap gunakan filter bidang jika admin bidang
          createdAt: {
            gte: new Date(year, month, 1),
            lt: new Date(year, month + 1, 1)
          }
        }
      });
      trendData.push(count);
    }
    // ==============================================================

    res.render('admin/laporan', { 
      title: 'Laporan Pengumuman', 
      stats, 
      bidangStats, 
      trendLabels, // <-- Kirim label bulan ke view
      trendData,   // <-- Kirim jumlah pendaftar ke view
      layout: 'layouts/admin' 
    });
  } catch (err) {
    next(err);
  }
});

router.get('/profil', isAdmin, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.session.user.id } });
    res.render('admin/profil', { title: 'Profil Admin', userData: user, layout: 'layouts/admin' });
  } catch (err) {
    next(err);
  }
});

router.post('/profil', isAdmin, upload.imageOnly.single('fotoProfil'), async (req, res, next) => {
  try {
    const { name, password } = req.body;
    if (typeof name !== 'string' || !name.trim()) {
      req.flash('error', 'Nama wajib diisi.');
      return res.redirect('/admin/profil');
    }

    const dataToUpdate = { name: name.trim() };

    if (req.file) {
      dataToUpdate.fotoProfil = req.file.filename;

      const oldUser = await prisma.user.findUnique({ where: { id: req.session.user.id } });
      if (oldUser && oldUser.fotoProfil) {
        const safeOldFilename = path.basename(oldUser.fotoProfil);
        const oldPath = path.join(__dirname, '../../public/uploads', safeOldFilename);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }
    }

    if (typeof password === 'string' && password.trim() !== '') {
      if (password.trim().length < 6) {
        req.flash('error', 'Password baru minimal 6 karakter.');
        return res.redirect('/admin/profil');
      }
      dataToUpdate.password = await bcrypt.hash(password.trim(), 10);
    }

    await prisma.user.update({
      where: { id: req.session.user.id },
      data: dataToUpdate,
    });

    req.session.user.name = dataToUpdate.name;
    if (dataToUpdate.fotoProfil) req.session.user.fotoProfil = dataToUpdate.fotoProfil;

    req.flash('success', 'Profil berhasil diperbarui');
    res.redirect('/admin/profil');
  } catch (err) {
    next(err);
  }
});

router.get('/riwayat', isAdmin, async (req, res, next) => {
  try {
    const user = req.session.user;

    const whereClause =
      user.role === 'superadmin'
        ? { status: { in: ['diterima', 'selesai'] } }
        : { bidangId: user.bidangId, status: { in: ['diterima', 'selesai'] } };

    const pendaftaran = await prisma.pendaftaran.findMany({
      where: whereClause,
      include: { bidang: true },
      orderBy: { createdAt: 'desc' },
    });

    res.render('admin/riwayat', { title: 'Riwayat Magang', pendaftaran, layout: 'layouts/admin' });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 3. PROFIL BIDANG (KHUSUS ADMIN BIDANG)
// ==========================================
router.get('/profil-bidang', isAdmin, async (req, res, next) => {
  try {
    const user = req.session.user;
    if (user.role === 'superadmin') return res.redirect('/admin/bidang');

    const bidang = await prisma.bidang.findUnique({ where: { id: user.bidangId } });
    res.render('admin/profil-bidang', { title: 'Profil Bidang', bidang, layout: 'layouts/admin' });
  } catch (err) {
    next(err);
  }
});

router.post('/profil-bidang', isAdmin, async (req, res, next) => {
  try {
    const user = req.session.user;
    if (user.role === 'superadmin') return res.redirect('/admin/bidang');

    const { koordinator, deskripsi, kuotaTotal } = req.body;
    const currentBidang = await prisma.bidang.findUnique({ where: { id: user.bidangId } });
    const newKuota = Number(kuotaTotal);

    if (!Number.isInteger(newKuota) || newKuota < 0) {
      req.flash('error', 'Kuota harus berupa angka bulat positif.');
      return res.redirect('/admin/profil-bidang');
    }

    if (newKuota < currentBidang.kuotaTerisi) {
      req.flash('error', `Kuota tidak boleh kurang dari jumlah terisi (${currentBidang.kuotaTerisi}).`);
      return res.redirect('/admin/profil-bidang');
    }

    await prisma.bidang.update({
      where: { id: user.bidangId },
      data: { koordinator, deskripsi, kuotaTotal: newKuota },
    });

    req.flash('success', 'Profil dan kuota bidang berhasil diperbarui');
    res.redirect('/admin/profil-bidang');
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 4. KELOLA BIDANG (KHUSUS SUPERADMIN)
// ==========================================
router.get('/bidang', isSuperAdmin, async (req, res, next) => {
  try {
    const bidang = await prisma.bidang.findMany({ orderBy: { id: 'asc' } });
    res.render('admin/bidang', { title: 'Kelola Bidang', bidang, layout: 'layouts/admin' });
  } catch (err) {
    next(err);
  }
});

router.post('/bidang', isSuperAdmin, async (req, res, next) => {
  try {
    const { namaBidang, deskripsi, koordinator, kuotaTotal } = req.body;
    const parsedKuota = Number(kuotaTotal);

    if (!namaBidang || !Number.isInteger(parsedKuota) || parsedKuota < 0) {
      req.flash('error', 'Nama bidang wajib diisi dan kuota harus angka valid.');
      return res.redirect('/admin/bidang');
    }

    await prisma.bidang.create({
      data: { namaBidang: namaBidang.trim(), deskripsi, koordinator, kuotaTotal: parsedKuota },
    });
    req.flash('success', 'Bidang berhasil ditambahkan');
    res.redirect('/admin/bidang');
  } catch (err) {
    next(err);
  }
});

router.post('/bidang/update/:id', isSuperAdmin, async (req, res, next) => {
  try {
    const id = parseValidId(req.params.id);
    if (!id) {
      req.flash('error', 'ID bidang tidak valid.');
      return res.redirect('/admin/bidang');
    }

    const { namaBidang, deskripsi, koordinator, kuotaTotal, isActive } = req.body;
    const parsedKuota = Number(kuotaTotal);

    if (!namaBidang || !Number.isInteger(parsedKuota) || parsedKuota < 0) {
      req.flash('error', 'Nama bidang wajib diisi dan kuota harus angka valid.');
      return res.redirect('/admin/bidang');
    }

    await prisma.bidang.update({
      where: { id },
      data: {
        namaBidang: namaBidang.trim(),
        deskripsi,
        koordinator,
        kuotaTotal: parsedKuota,
        isActive: isActive === 'on',
      },
    });
    req.flash('success', 'Bidang berhasil diperbarui');
    res.redirect('/admin/bidang');
  } catch (err) {
    next(err);
  }
});

// === RUTE SELESAIKAN MAGANG ===
router.post('/selesaikan/:id', isAdmin, async (req, res, next) => {
  try {
    const id = parseValidId(req.params.id);
    if (!id) {
      req.flash('error', 'ID pendaftaran tidak valid.');
      return res.redirect('/admin/riwayat');
    }

    const user = req.session.user;
    const p = await prisma.pendaftaran.findUnique({ where: { id } });

    if (!p) {
      req.flash('error', 'Data tidak ditemukan');
      return res.redirect('/admin/riwayat');
    }

    if (user.role !== 'superadmin' && p.bidangId !== user.bidangId) {
      req.flash('error', 'Anda tidak memiliki akses.');
      return res.redirect('/admin/riwayat');
    }

    if (p.status !== 'diterima') {
      req.flash('error', 'Hanya peserta dengan status DITERIMA yang bisa diselesaikan.');
      return res.redirect('/admin/riwayat');
    }

    await prisma.$transaction(async (tx) => {
      await tx.pendaftaran.update({
        where: { id },
        data: { status: 'selesai' },
      });

      await tx.bidang.update({
        where: { id: p.bidangId },
        data: { kuotaTerisi: { decrement: 1 } },
      });
    });

    req.flash('success', 'Magang berhasil diselesaikan. Kuota telah dikembalikan.');
    res.redirect('/admin/riwayat');
  } catch (err) {
    next(err);
  }
});

// === RUTE EXPORT EXCEL ===
router.get('/export-excel', isAdmin, async (req, res, next) => {
  try {
    const user = req.session.user;
    const whereClause = user.role === 'superadmin' ? {} : { bidangId: user.bidangId };

    const pendaftaran = await prisma.pendaftaran.findMany({
      where: whereClause,
      include: { bidang: true },
      orderBy: { createdAt: 'desc' },
    });

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Data Pendaftar Magang');

    worksheet.columns = [
      { header: 'No. Pendaftaran', key: 'no', width: 20 },
      { header: 'Nama Lengkap', key: 'nama', width: 25 },
      { header: 'NPM', key: 'npm', width: 15 },
      { header: 'Email', key: 'email', width: 30 },
      { header: 'No. HP', key: 'noHp', width: 15 },
      { header: 'Kampus', key: 'kampus', width: 30 },
      { header: 'Jurusan', key: 'jurusan', width: 20 },
      { header: 'Bidang', key: 'bidang', width: 30 },
      { header: 'Tgl Mulai', key: 'mulai', width: 15 },
      { header: 'Tgl Selesai', key: 'selesai', width: 15 },
      { header: 'Status', key: 'status', width: 15 },
    ];

    worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E40AF' },
    };
    worksheet.getRow(1).alignment = { vertical: 'middle', horizontal: 'center' };

    pendaftaran.forEach((p) => {
      worksheet.addRow({
        no: sanitizeExcelCell(p.noPendaftaran),
        nama: sanitizeExcelCell(p.namaLengkap),
        npm: sanitizeExcelCell(p.npm),
        email: sanitizeExcelCell(p.email),
        noHp: sanitizeExcelCell(p.noHp),
        kampus: sanitizeExcelCell(p.kampus),
        jurusan: sanitizeExcelCell(p.jurusan),
        bidang: sanitizeExcelCell(p.bidang?.namaBidang),
        mulai: new Date(p.tanggalMulai).toLocaleDateString('id-ID'),
        selesai: new Date(p.tanggalSelesai).toLocaleDateString('id-ID'),
        status: sanitizeExcelCell(p.status?.toUpperCase()),
      });
    });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename=Data-Magang-SIMAGANG.xlsx'
    );

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 5. BERI NILAI & PARAF LAPORAN HARIAN PER BIDANG
// ==========================================
router.post('/laporan/:laporanId/nilai-paraf', isAdmin, async (req, res, next) => {
  try {
    const laporanId = parseValidId(req.params.laporanId);
    if (!laporanId) {
      req.flash('error', 'ID laporan harian tidak valid.');
      return res.redirect('/admin');
    }

    const user = req.session.user;
    const { nilai, paraf, pendaftaranId } = req.body;
    const redirectBackId = parseValidId(pendaftaranId);

    const laporan = await prisma.laporanHarian.findUnique({
      where: { id: laporanId },
      include: {
        user: {
          include: {
            pendaftaran: true,
          },
        },
      },
    });

    if (!laporan) {
      req.flash('error', 'Laporan harian tidak ditemukan.');
      return res.redirect(
        redirectBackId ? `/admin/detail/${redirectBackId}` : '/admin'
      );
    }

    const targetPendaftaranId =
      redirectBackId || laporan.user?.pendaftaran?.id;

    const bidangPesertaId = laporan.user?.pendaftaran?.bidangId;

    if (user.role !== 'superadmin' && bidangPesertaId !== user.bidangId) {
      req.flash(
        'error',
        'Anda tidak memiliki akses untuk menilai atau memaraf laporan bidang lain.'
      );
      return res.redirect(
        targetPendaftaranId ? `/admin/detail/${targetPendaftaranId}` : '/admin'
      );
    }

    let parsedNilai = null;

    if (nilai !== undefined && String(nilai).trim() !== '') {
      const numNilai = Number(nilai);

      if (
        !Number.isInteger(numNilai) ||
        numNilai < 0 ||
        numNilai > 100
      ) {
        req.flash(
          'error',
          'Nilai harus berupa bilangan bulat antara 0 sampai 100.'
        );
        return res.redirect(
          targetPendaftaranId ? `/admin/detail/${targetPendaftaranId}` : '/admin'
        );
      }

      parsedNilai = numNilai;
    }

    const isDiparaf =
      paraf === 'on' || paraf === 'true' || paraf === '1';

    await prisma.laporanHarian.update({
      where: { id: laporanId },
      data: {
        nilai: parsedNilai,
        paraf: isDiparaf,
        diparafOleh: isDiparaf ? user.name : null,
        tanggalParaf: isDiparaf
          ? laporan.tanggalParaf || new Date()
          : null,
      },
    });

    req.flash(
      'success',
      'Nilai dan paraf laporan harian berhasil disimpan.'
    );

    return res.redirect(
      targetPendaftaranId ? `/admin/detail/${targetPendaftaranId}` : '/admin'
    );
  } catch (err) {
    next(err);
  }
});

// === RUTE CETAK LAPORAN (KERTAS RESMI) ===
router.get('/cetak-laporan', isAdmin, async (req, res, next) => {
  try {
    const user = req.session.user;
    const whereClause = user.role === 'superadmin' ? {} : { bidangId: user.bidangId };

    const pendaftaran = await prisma.pendaftaran.findMany({ 
      where: whereClause,
      include: { bidang: true }
    });

    const stats = {
      total: pendaftaran.length,
      diterima: pendaftaran.filter((p) => p.status === 'diterima').length,
      ditolak: pendaftaran.filter((p) => p.status === 'ditolak').length,
      pending: pendaftaran.filter((p) => p.status === 'pending' || p.status === 'verifikasi').length,
    };

    let bidangStats = [];
    if (user.role === 'superadmin') {
      const semuaBidang = await prisma.bidang.findMany();
      bidangStats = semuaBidang.map(b => {
        const pendaftarBidang = pendaftaran.filter(p => p.bidangId === b.id);
        return {
          nama: b.namaBidang,
          total: pendaftarBidang.length,
          diterima: pendaftarBidang.filter(p => p.status === 'diterima').length,
          pending: pendaftarBidang.filter(p => p.status === 'pending' || p.status === 'verifikasi').length,
          ditolak: pendaftarBidang.filter(p => p.status === 'ditolak').length,
          kuota: b.kuotaTotal,
          terisi: b.kuotaTerisi
        };
      });
    }

    // Render ke file 'cetak-laporan.ejs' TANPA layout admin
    res.render('admin/cetak-laporan', { 
      title: 'Cetak Laporan', 
      stats, 
      bidangStats, 
      user: req.session.user,
      layout: false // <-- PENTING: Tidak pakai sidebar admin
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;