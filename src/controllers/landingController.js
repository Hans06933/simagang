const prisma = require('../config/db');

exports.landing = async (req, res, next) => {
  try {
    const bidang = await prisma.bidang.findMany({
      where: { isActive: true },
      orderBy: { id: 'asc' },
    });
    return res.render('landing', {
      title: 'SIMAGANG - Diskominfo Kab. Tangerang',
      bidang,
    });
  } catch (err) {
    return next(err);
  }
};