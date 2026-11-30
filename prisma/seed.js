const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding data...');

  // === Bidang ===
  const bidangData = [
    {
      namaBidang: 'Pengelolaan Aplikasi Informatika',
      deskripsi: 'Koordinator: Budi',
      kuotaTotal: 5,
    },
    {
      namaBidang: 'Informasi dan Komunikasi Publik',
      deskripsi: 'Koordinator: Eka',
      kuotaTotal: 5,
    },
    {
      namaBidang: 'Penyelenggaraan Persandian untuk Keamanan Informasi',
      deskripsi: 'Koordinator: Allyna',
      kuotaTotal: 3,
    },
    {
      namaBidang: 'Statistik Sektoral',
      deskripsi: 'Koordinator: Mellisa',
      kuotaTotal: 3,
    },
    {
      namaBidang: 'Sekretariat',
      deskripsi: 'Koordinator: Shinta',
      kuotaTotal: 2,
    },
  ];

  for (const b of bidangData) {
    await prisma.bidang.create({
      data: b,
    });
  }
  console.log('✅ Bidang seeded');

  // === Super Admin default ===
  const adminEmail = 'admin@diskominfo.id';
  const adminPassword = 'admin123';
  const hashed = await bcrypt.hash(adminPassword, 10);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      name: 'Super Admin Diskominfo',
      email: adminEmail,
      password: hashed,
      role: 'superadmin',
    },
  });
  console.log('✅ Super Admin created');
  console.log(`   📧 Email: ${adminEmail}`);
  console.log(`   🔑 Password: ${adminPassword}`);

  // === Admin Per Bidang ===
  const adminBidangData = [
    { name: 'Budi (Admin Aptika)', email: 'budi.aptika@diskominfo.id', bidangId: 1 },
    { name: 'Eka (Admin Infokom)', email: 'eka.infokom@diskominfo.id', bidangId: 2 },
    { name: 'Allyna (Admin Persandian)', email: 'allyna.persandian@diskominfo.id', bidangId: 3 },
    { name: 'Mellisa (Admin Statistik)', email: 'mellisa.statistik@diskominfo.id', bidangId: 4 },
    { name: 'Shinta (Admin Sekretariat)', email: 'shinta.sekretariat@diskominfo.id', bidangId: 5 },
  ];

  const passAdminBidang = await bcrypt.hash('adminbidang123', 10);

  for (const admin of adminBidangData) {
    await prisma.user.upsert({
      where: { email: admin.email },
      update: {},
      create: {
        name: admin.name,
        email: admin.email,
        password: passAdminBidang,
        role: 'admin',
        bidangId: admin.bidangId,
      },
    });
  }
  console.log('✅ Admin Bidang created (Password: adminbidang123)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());