# Website Warung Makan Bu Eni

Website pemesanan makanan untuk warung rumahan dengan sistem QR Code.
Pelanggan cukup memindai QR di meja, melihat menu, memilih lauk/sayur, memasukkan ke keranjang, lalu checkout. Pemilik mengelola pesanan lewat dasbor admin — status, pembayaran, menu, rekap keuangan, dan pengeluaran.

## Aplikasi live (tes deploy)

| Bagian | URL |
|---|---|
| Frontend | https://wmbe-frontend.vercel.app |
| Backend API | https://wmbe-backend.vercel.app/api/v1 |
| Health | https://wmbe-backend.vercel.app/api/v1/health |
| Lembar cetak QR meja | https://wmbe-frontend.vercel.app/qr-meja/index.html |

> **Status: tes deploy.** Produksi menyajikan cabang `develop`; deploy resmi menunggu promosi `main` (sesi persetujuan tim). Stack: Vercel (2 proyek, deploy manual via CLI — tanpa auto-deploy) + Supabase.

## Struktur repository

```text
├── Frontend/    # React + Vite + TypeScript (lihat Frontend/README.md)
├── Backend/     # REST API Express + PostgreSQL (lihat Backend/README.md)
└── Dokumen/     # dokumen internal tim (lokal, tidak ikut repo)
```

## Menjalankan di lokal

Prasyarat: Node.js 20+, npm, dan Docker.

```bash
# 1. Database PostgreSQL (container pengembangan)
docker start warung-pg-dev        # rincian pembuatan ada di Backend/db/README.md

# 2. Backend — http://localhost:3000/api/v1
cd Backend
npm install
cp .env.example .env              # isi DATABASE_URL, PEMILIK_USERNAME, PEMILIK_PASSWORD_HASH, JWT_RAHASIA
npm run db:migrasi -- --katalog   # skema + katalog resmi 18 menu
npm run dev

# 3. Frontend — http://localhost:5173
cd Frontend
npm install
npm run dev
```

## Pengujian

```bash
cd Backend
./db/test.sh          # 47 kasus uji skema database
npm run uji:api       # 49 kasus uji API + unit

cd ../Frontend
npx tsc -b && npm run build   # typecheck + build produksi
```

> Uji otomatis **selalu** memakai database lokal — jangan pernah diarahkan ke database produksi.

## Deployment

Frontend dan backend di-deploy ke **Vercel** (dua proyek terpisah, deploy **manual** via CLI), database di **Supabase** (Singapore).

```bash
cd Backend  && npx vercel --prod
cd Frontend && npx vercel --prod
```

Konfigurasi env per proyek, langkah lengkap, dan arsip masalah produksi ada di `Dokumen/PANDUAN DEPLOYMENT.md` (lokal).

## Dokumentasi

- [`Backend/docs/KONTRAK-API.md`](Backend/docs/KONTRAK-API.md) — kontrak API v3 (endpoint, payload, format galat)
- [`Backend/docs/SKEMA-POSTGRESQL.md`](Backend/docs/SKEMA-POSTGRESQL.md) — skema database v3
- [`Frontend/docs/STANDARDS.md`](Frontend/docs/STANDARDS.md) — standar & rute frontend
- Panduan pengujian (4 lapis) dan deployment — `Dokumen/` (lokal)

## Tim

| Peran | Nama | Fokus |
|---|---|---|
| Frontend Lead | Dhabit | Arsitektur, design system, halaman menu, integrasi |
| Frontend Developer | Arya | Keranjang, checkout, alur pesanan |
