# Product Requirements Document (PRD) — SIMAGANG
> **Sistem Informasi Manajemen Magang dan PKL (Diskominfo Kabupaten Tangerang)**  
> **Directive for AI Agents & Developers**: Dokumen ini merupakan sumber kebenaran tunggal (*single source of truth*) mengenai arsitektur, domain bisnis, skema basis data, kontrak API lengkap, struktur frontend, dan aturan koding untuk agen AI dan pengembang yang bekerja pada repositori ini.

---

## 1. Project Overview & Business Context

**SIMAGANG** adalah sistem informasi berbasis web yang memfasilitasi seluruh siklus hidup program magang mahasiswa dan Praktik Kerja Lapangan (PKL) siswa di lingkungan **Dinas Komunikasi dan Informatika (Diskominfo) Kabupaten Tangerang**.

### Siklus Layanan (Alur 6 Langkah End-to-End):
1. **Pengajuan Permohonan (`submitted`)**: Pemohon mengisi data diri, periode magang, asal instansi, dan mengunggah surat permohonan resmi berformat PDF (maks 5 MB). Sistem membuat akun peserta dan nomor registrasi unik `MAG-YYYY-XXXXXXXX`.
2. **Verifikasi Umpeg (`verified_umpeg`)**: Subbag Umum dan Kepegawaian (Umpeg) memvalidasi dokumen PDF dan kesesuaian jurusan, lalu mendisposisikan/menempatkan pemohon ke salah satu dari 5 bidang tujuan.
3. **Konfirmasi Bidang (`accepted` / `rejected`)**: Admin Bidang tujuan memeriksa relevansi pekerjaan dan sisa kuota yang tersedia untuk menyetujui atau menolak pengajuan.
4. **Surat Balasan (`response_letter`)**: Umpeg menerbitkan dan mengunggah file PDF surat balasan resmi (Penerimaan/Penolakan) serta mencatat nomor suratnya.
5. **Mulai Magang (`active`)**: Peserta mendapatkan nomor ID Card digital/fisik dari Umpeg dan aktif mengisi catatan jurnal kegiatan harian yang divalidasi oleh pembimbing bidang.
6. **Nilai & Sertifikat (`completed`)**: Admin Bidang menginput penilaian akhir pada 4 indikator (Disiplin, Tanggung Jawab, Jujur, Rajin), kemudian Umpeg menerbitkan dan mengunggah file sertifikat resmi ber-nomor unik.

---

## 2. Tech Stack & Architecture

Repositori ini menggunakan arsitektur **Client-Server terpisah** dalam satu monorepo pnpm workspace (`packages: ["client", "server"]`):

SIMAGANG/
├── package.json              # Root orchestrator scripts (dev, build, migrate)
├── pnpm-workspace.yaml       # Workspace pnpm
├── PRD.md                    # Single source of truth (dokumen ini)
├── client/                   # Frontend SPA (React 19 + Vite 6 + Tailwind CSS)
│   ├── src/
│   │   ├── components/
│   │   │   ├── ui/           # Primitif UI (Button, Input, Card, Badge, Tabs, Progress)
│   │   │   └── shared/       # Komponen bersama (Navbar, Footer, StatusBadge, FileViewer)
│   │   ├── features/
│   │   │   ├── landing/      # Hero section, alur 6 langkah, tabel kuota publik
│   │   │   ├── registration/ # Formulir pendaftaran & bukti nomor registrasi
│   │   │   ├── participant/  # Login peserta, timeline status, ID card, jurnal harian, sertifikat
│   │   │   ├── umpeg/        # Dashboard Umpeg, verifikasi berkas, surat balasan, ID card, sertifikat
│   │   │   └── department/   # Dashboard Bidang, editor kuota, validasi jurnal, form penilaian
│   │   ├── lib/              # API client fetch wrapper, formatter tanggal, helper
│   │   └── App.tsx           # Routing utama aplikasi
└── server/                   # Backend API (Express.js + TypeScript + pg.Pool)
    ├── migrations/           # File migrasi node-pg-migrate
    ├── uploads/              # Penyimpanan file PDF lokal (<year>/<filename>.pdf)
    └── src/
        ├── db.ts             # Koneksi pg.Pool & fungsi helper query<T>()
        ├── middleware/       # Auth session middleware, Multer PDF upload, Error handler
        └── routes/           # Endpoint API Express