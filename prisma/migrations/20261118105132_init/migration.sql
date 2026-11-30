-- CreateTable
CREATE TABLE `Bidang` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `namaBidang` VARCHAR(100) NOT NULL,
    `deskripsi` TEXT NULL,
    `kuotaTotal` INTEGER NOT NULL DEFAULT 0,
    `kuotaTerisi` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Pendaftaran` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `noPendaftaran` VARCHAR(30) NOT NULL,
    `namaLengkap` VARCHAR(100) NOT NULL,
    `nik` VARCHAR(16) NOT NULL,
    `npm` VARCHAR(30) NOT NULL,
    `email` VARCHAR(100) NOT NULL,
    `noHp` VARCHAR(15) NOT NULL,
    `kampus` VARCHAR(150) NOT NULL,
    `jurusan` VARCHAR(100) NOT NULL,
    `semester` INTEGER NOT NULL,
    `bidangId` INTEGER NOT NULL,
    `tanggalMulai` DATETIME(3) NOT NULL,
    `tanggalSelesai` DATETIME(3) NOT NULL,
    `fileCv` VARCHAR(255) NOT NULL,
    `fileSuratPengantar` VARCHAR(255) NOT NULL,
    `fileTranskrip` VARCHAR(255) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'pending',
    `catatanAdmin` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Pendaftaran_noPendaftaran_key`(`noPendaftaran`),
    UNIQUE INDEX `Pendaftaran_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `User` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `pendaftaranId` INTEGER NULL,
    `name` VARCHAR(100) NOT NULL,
    `email` VARCHAR(100) NOT NULL,
    `password` VARCHAR(255) NOT NULL,
    `role` VARCHAR(20) NOT NULL DEFAULT 'peserta',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `User_pendaftaranId_key`(`pendaftaranId`),
    UNIQUE INDEX `User_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Pendaftaran` ADD CONSTRAINT `Pendaftaran_bidangId_fkey` FOREIGN KEY (`bidangId`) REFERENCES `Bidang`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `User` ADD CONSTRAINT `User_pendaftaranId_fkey` FOREIGN KEY (`pendaftaranId`) REFERENCES `Pendaftaran`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
