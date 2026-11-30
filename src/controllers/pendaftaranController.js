const prisma = require('../config/db');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const { generateNoPendaftaran, generatePassword } = require('../utils/generator');
const { kirimKredensial } = require('../utils/mailer');

function cleanupUploadedFiles(files = {}) {
  Object.values(files)
    .flat()
    .forEach((f) => {
      if (f && f.path) {
        fs.unlink(f.path, () => {});
      }
    });
}

function isValidDate(value) {
  const d = new Date(value);
  return !Number.isNaN(d.getTime());
}

exports.form = async (req, res, next) => {
  try {
    const bidang = await prisma.bidang.findMany({
      where: { isActive: true },
      orderBy: { id: 'asc' },
    });
    return res.render('pendaftaran/form', {
      title: 'Formulir Pendaftaran',
      bidang,
      old: {},
      errors: [],
    });
  } catch (err) {
    return next(err);
  }
};

exports.store = async (req, res, next) => {
  const files = req.files || {};
  const body = req.body || {};
  const errors = [];

  try {
    const requiredFields = [
      'namaLengkap',
      'nik',
      'npm',
      'email',
      'noHp',
      'kampus',
      'jurusan',
      'semester',
      'bidangId',
      'tanggalMulai',
      'tanggalSelesai',
    ];

    requiredFields.forEach((field) => {
      if (typeof body[field] !== 'string' || !body[field].trim()) {
        errors.push(`${field} wajib diisi`);
      }
    });

    const nik = typeof body.nik === 'string' ? body.nik.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const semester = Number(body.semester);
    const bidangId = Number(body.bidangId);
    const tglMulai = new Date(body.tanggalMulai);
    const tglSelesai = new Date(body.tanggalSelesai);

    if (nik && !/^\d{16}$/.test(nik)) {
      errors.push('NIK harus terdiri dari 16 digit angka');
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.push('Format email tidak valid');
    }

    if (!Number.isInteger(semester) || semester < 1 || semester > 14) {
      errors.push('Semester tidak valid');
    }

    if (!Number.isInteger(bidangId) || bidangId <= 0) {
      errors.push('Bidang magang tidak valid');
    }

    if (!isValidDate(body.tanggalMulai) || !isValidDate(body.tanggalSelesai)) {
      errors.push('Format tanggal mulai atau tanggal selesai tidak valid');
    } else if (tglSelesai < tglMulai) {
      errors.push('Tanggal selesai tidak boleh lebih awal dari tanggal mulai');
    }

    if (!files.fileCv || !files.fileCv[0]) {
      errors.push('CV wajib diunggah');
    }
    if (!files.fileSuratPengantar || !files.fileSuratPengantar[0]) {
      errors.push('Surat pengantar wajib diunggah');
    }

    if (errors.length > 0) {
      cleanupUploadedFiles(files);
      const bidang = await prisma.bidang.findMany({
        where: { isActive: true },
        orderBy: { id: 'asc' },
      });
      return res.render('pendaftaran/form', {
        title: 'Formulir Pendaftaran',
        bidang,
        old: body,
        errors,
      });
    }

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      cleanupUploadedFiles(files);
      const bidang = await prisma.bidang.findMany({
        where: { isActive: true },
        orderBy: { id: 'asc' },
      });
      return res.render('pendaftaran/form', {
        title: 'Formulir Pendaftaran',
        bidang,
        old: body,
        errors: ['Email sudah terdaftar. Gunakan email lain atau silakan login.'],
      });
    }

    const bidang = await prisma.bidang.findUnique({ where: { id: bidangId } });
    if (!bidang || !bidang.isActive) {
      throw new Error('Bidang yang dipilih tidak tersedia.');
    }
    if (bidang.kuotaTerisi >= bidang.kuotaTotal) {
      throw new Error('Kuota bidang ini sudah penuh.');
    }

    const password = generatePassword(10);
    const hashed = await bcrypt.hash(password, 10);
    const noPendaftaran = generateNoPendaftaran();

    const result = await prisma.$transaction(async (tx) => {
      const pendaftaran = await tx.pendaftaran.create({
        data: {
          noPendaftaran,
          namaLengkap: body.namaLengkap.trim(),
          nik,
          npm: body.npm.trim(),
          email,
          noHp: body.noHp.trim(),
          kampus: body.kampus.trim(),
          jurusan: body.jurusan.trim(),
          semester,
          bidangId,
          tanggalMulai: tglMulai,
          tanggalSelesai: tglSelesai,
          fileCv: files.fileCv[0].filename,
          fileSuratPengantar: files.fileSuratPengantar[0].filename,
          fileTranskrip: files.fileTranskrip?.[0]?.filename || null,
        },
      });

      await tx.user.create({
        data: {
          pendaftaranId: pendaftaran.id,
          name: pendaftaran.namaLengkap,
          email: pendaftaran.email,
          password: hashed,
          role: 'peserta',
        },
      });

      return pendaftaran;
    });

    kirimKredensial(result.email, result.namaLengkap, result.noPendaftaran, password).catch(
      console.error
    );

    return res.render('pendaftaran/sukses', {
      title: 'Pendaftaran Berhasil',
      pendaftaran: result,
      passwordAwal: password,
    });
  } catch (err) {
    cleanupUploadedFiles(files);
    try {
      const bidang = await prisma.bidang.findMany({
        where: { isActive: true },
        orderBy: { id: 'asc' },
      });
      return res.render('pendaftaran/form', {
        title: 'Formulir Pendaftaran',
        bidang,
        old: body,
        errors: [err.message || 'Terjadi kesalahan saat memproses pendaftaran.'],
      });
    } catch (innerErr) {
      return next(innerErr);
    }
  }
};