const prisma = require('../config/db');
const bcrypt = require('bcryptjs');

exports.loginForm = (req, res) => {
  res.render('auth/login', { title: 'Login SIMAGANG' });
};

exports.login = async (req, res, next) => {
  try {
    const rawEmail = req.body?.email;
    const rawPassword = req.body?.password;

    if (typeof rawEmail !== 'string' || typeof rawPassword !== 'string' || !rawEmail.trim() || !rawPassword) {
      req.flash('error', 'Email dan password wajib diisi');
      return res.redirect('/login');
    }

    const email = rawEmail.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user || typeof user.password !== 'string' || !(await bcrypt.compare(rawPassword, user.password))) {
      req.flash('error', 'Email atau password salah');
      return res.redirect('/login');
    }

    const userSessionData = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      bidangId: user.bidangId,
      fotoProfil: user.fotoProfil
    };

    req.session.regenerate((err) => {
      if (err) {
        return next(err);
      }

      req.session.user = userSessionData;
      return res.redirect(user.role === 'peserta' ? '/peserta' : '/admin');
    });
  } catch (err) {
    return next(err);
  }
};

exports.logout = (req, res, next) => {
  req.session.destroy((err) => {
    if (err) {
      return next(err);
    }
    res.clearCookie('connect.sid');
    return res.redirect('/');
  });
};