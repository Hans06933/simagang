-- AlterTable
ALTER TABLE `user` ADD COLUMN `bidangId` INTEGER NULL;

-- AddForeignKey
ALTER TABLE `User` ADD CONSTRAINT `User_bidangId_fkey` FOREIGN KEY (`bidangId`) REFERENCES `Bidang`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
