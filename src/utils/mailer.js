// Karena email belum disetting, kita buat console.log dulu
async function kirimKredensial(email, nama, noPendaftaran, password) {
  console.log(`\n📧 [SIMULASI EMAIL] Ke: ${email}`);
  console.log(`Halo ${nama}, akun Anda dibuat. No: ${noPendaftaran}, Password: ${password}\n`);
}

module.exports = { kirimKredensial };