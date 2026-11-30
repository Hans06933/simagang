const crypto = require('crypto');

function generateNoPendaftaran() {
  const d = new Date();
  const date = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `MGG-${date}-${rand}`;
}

function generatePassword(len = 10) {
  return crypto.randomBytes(16).toString('base64')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, len);
}

module.exports = { generateNoPendaftaran, generatePassword };