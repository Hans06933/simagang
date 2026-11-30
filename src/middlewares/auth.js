function isLogin(req, res, next) {
  if (!req.session || !req.session.user) {
    req.flash('error', 'Silakan login terlebih dahulu');
    return res.redirect('/login');
  }
  return next();
}

function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.session || !req.session.user) {
      req.flash('error', 'Silakan login terlebih dahulu');
      return res.redirect('/login');
    }

    if (!allowedRoles.includes(req.session.user.role)) {
      return res.status(403).send('Akses ditolak');
    }

    return next();
  };
}

const isAdmin = authorizeRoles('admin', 'superadmin');
const isPeserta = authorizeRoles('peserta');

module.exports = {
  isLogin,
  isAdmin,
  isPeserta,
  authorizeRoles
};