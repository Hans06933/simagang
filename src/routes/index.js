const prisma = require('../config/db');
const router = require('express').Router();
const { landing } = require('../controllers/landingController');

router.get('/', landing);

router.get('/sertifikat/:noPendaftaran', async (req, res, next) => {
  try {
    const rawNo = req.params.noPendaftaran;
    if (typeof rawNo !== 'string' || !rawNo.trim() || rawNo.length > 60) {
      return res.status(400).send('<h1>Nomor pendaftaran tidak valid.</h1>');
    }

    const noPendaftaran = rawNo.trim();
    const p = await prisma.pendaftaran.findUnique({
      where: { noPendaftaran },
      include: { bidang: true },
    });

    if (!p || p.status !== 'selesai') {
      return res
        .status(404)
        .send('<h1>Sertifikat tidak ditemukan atau peserta belum menyelesaikan magang.</h1>');
    }

    return res.render('sertifikat', {
      p,
      title: 'Sertifikat Magang',
      layout: false,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;