const multer = require('multer');
const path = require('path');
const fs = require('fs');

const publicUploadDir = path.join(__dirname, '../../public/uploads');
if (!fs.existsSync(publicUploadDir)) {
  fs.mkdirSync(publicUploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, publicUploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeField = String(file.fieldname || 'file').replace(/[^a-zA-Z0-9_-]/g, '');
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    cb(null, `${safeField}-${unique}${ext}`);
  }
});

const allowedExtensions = new Set(['.pdf', '.jpg', '.jpeg', '.png']);
const allowedMimeTypes = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png'
]);

function fileFilter(req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  const mime = file.mimetype;

  if (allowedExtensions.has(ext) && allowedMimeTypes.has(mime)) {
    return cb(null, true);
  }

  return cb(new Error('Format file tidak diizinkan. Gunakan PDF, JPG, JPEG, atau PNG.'));
}

const baseUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 2 * 1024 * 1024
  }
});

// Kompatibel untuk pemakaian langsung upload.single(...) atau upload.fields(...)
baseUpload.pdfOnly = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext === '.pdf' && file.mimetype === 'application/pdf') {
      return cb(null, true);
    }
    return cb(new Error('Hanya file PDF yang diizinkan'));
  },
  limits: { fileSize: 2 * 1024 * 1024 }
});

baseUpload.imageOnly = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const imageExt = new Set(['.jpg', '.jpeg', '.png']);
    const imageMime = new Set(['image/jpeg', 'image/png']);
    if (imageExt.has(ext) && imageMime.has(file.mimetype)) {
      return cb(null, true);
    }
    return cb(new Error('Hanya file gambar JPG, JPEG, atau PNG yang diizinkan'));
  },
  limits: { fileSize: 2 * 1024 * 1024 }
});

module.exports = baseUpload;