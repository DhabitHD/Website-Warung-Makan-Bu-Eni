# Backend — Warung Makan Bu Eni

REST API `/api/v1/` untuk aplikasi pemesanan Warung Makan Bu Eni.
**Node.js + Express 5 + TypeScript** — menyimpan menu, pesanan, pembayaran, pengeluaran, dan riwayat rekomendasi.

## Menjalankan

```bash
npm install
cp .env.example .env      # lalu isi nilai yang sesuai
npm run dev               # http://localhost:3000/api/v1
```

| Perintah | Fungsi |
|---|---|
| `npm run dev` | server pengembangan (tsx watch) |
| `npm run build` | kompilasi ke `dist/` |
| `npm start` | jalankan hasil build |
| `npm run typecheck` | cek tipe tanpa output |

## Struktur

```text
src/
├── config/env.ts        # validasi variabel lingkungan (Zod)
├── middleware/error.ts  # penanggal 404 & 500 — format galat seragam
├── routes/
│   ├── index.ts         # router utama /api/v1/
│   └── health.ts        # GET /api/v1/health
├── app.ts               # susunan aplikasi Express
└── server.ts            # titik masuk server
```

## Deployment

Backend berjalan sebagai fungsi serverless Vercel:

- Perekat: `api/index.ts` mengekspos `buatAplikasi()` dari `src/app.ts`; `vercel.json` mengarahkan `/api/(.*)` ke fungsi tersebut dan menetapkan `outputDirectory: public` (Build Engine Vercel menuntut direktori statis).
- Produksi: `https://wmbe-backend.vercel.app` (health: `/api/v1/health`).
- Database produksi: Supabase — koneksi memakai *transaction pooler* (port 6543). `src/db/pool.ts` melepas `sslmode` dari URL dan menetapkan TLS lewat objek `ssl` (rantai sertifikat pooler tidak terverifikasi CA Node).
- Deploy ulang: `npx vercel --prod` (manual, tanpa auto-deploy).

## Dokumen

- [`docs/SKEMA-POSTGRESQL.md`](docs/SKEMA-POSTGRESQL.md) — rancangan tabel (menu, pesanan, item, pengeluaran, riwayat rekomendasi)
- [`docs/KONTRAK-API.md`](docs/KONTRAK-API.md) — daftar endpoint & bentuk respons (draft, disepakati bersama tim)

## Endpoint Inti (sudah berjalan)

| Metode | Path | Akses |
|---|---|---|
| GET | `/api/v1/health` | publik. 200 bila database terhubung, 503 bila gagal |
| GET | `/api/v1/menu`, `/menu/:id` | publik. `?kategori=`, `?q=` |
| POST | `/api/v1/pesanan` | publik. Idempotensi `idPermintaan`, cek menu habis dan harga |
| GET | `/api/v1/pesanan`, `/pesanan/:id` | pemilik |
| PATCH | `/api/v1/pesanan/:id/status`, `/pesanan/:id/pembayaran` | pemilik |
| POST | `/api/v1/menu`, PATCH `/menu/:id`, DELETE `/menu/:id` | pemilik. Kategori tidak bisa diubah |
| POST, GET | `/api/v1/pengeluaran` | pemilik |
| PATCH, DELETE | `/api/v1/pengeluaran/:id` | pemilik |
| GET | `/api/v1/rekap?dari=&sampai=` | pemilik |
| GET | `/api/v1/rekap/menu-terlaris?dari=&sampai=&limit=` | pemilik (limit 1–20, default 5) |
| GET | `/api/v1/rekap/pola-jam?dari=&sampai=` | pemilik (Pelengkap) |
| POST | `/api/v1/auth/login` | publik. Mengembalikan JWT (masa berlaku 12 jam) |
| POST | `/api/v1/rekomendasi` | publik. `data:null` + `kodeAlasan` selama `mood` final belum aktif (K9) |
| GET | `/api/v1/pesanan/:id` | publik (bentuk ringkas — tanpa `nama` & `catatan`) atau pemilik dengan token |

Endpoint pemilik memakai `Authorization: Bearer <JWT>` dari `POST /auth/login` (K1-Lanjutan). `PEMILIK_TOKEN` statis hanya untuk demo lokal; di produksi **jangan diset** dan `VITE_PEMILIK_TOKEN` di frontend wajib kosong.

## Database

```bash
cp .env.example .env              # isi DATABASE_URL dan PEMILIK_TOKEN
npm run db:migrasi -- --seed      # skema + data contoh (6 menu, 5 pesanan) untuk uji
npm run db:migrasi -- --katalog   # skema + katalog lengkap 18 menu untuk pengembangan
```

## Pengujian

```bash
npm run typecheck
npm run uji:api                   # API terhadap PostgreSQL 16 di Docker (container bersih)
PG_NETWORK=host npm run uji:api   # bila jaringan bridge Docker gagal (port 5432 harus kosong)
./db/test.sh                      # skema saja, 47 kasus (lihat db/README.md)
```

`uji:api` menjalankan 49 uji API + unit (termasuk login JWT dan peta pelanggaran `CHECK` → `409 KONFLIK`). `./db/test.sh` menjalankan 47 kasus skema. Hasil dan batas ujinya ada di `docs/SKEMA-POSTGRESQL.md` Lampiran A.4.

## Keputusan yang diambil di kode

- **Kategori menu tidak bisa diubah** lewat `PATCH /menu/:id`, karena awalan id (L/S) mengikuti kategori. Dibalas `400`.
- **Id menu baru** dibuat server: awalan kategori dan nomor berikutnya (`L11`, `S08`).
- **Seed contoh hanya 6 menu.** Katalog lengkap 18 menu belum dimuat ke database pengembangan (tugas B7).

## Status

- Tahap 2 (Inti): selesai dan diuji terhadap PostgreSQL.
- Lanjutan: selesai `DELETE /menu`, `PATCH`/`DELETE /pengeluaran`, `GET /rekap/menu-terlaris`, dan `GET /rekap/pola-jam` (Pelengkap).
- Lanjutan: katalog resmi 18 menu, login JWT (`POST /auth/login`), pengeluaran lengkap (ubah/hapus), rekap menu terlaris & pola jam.
- Rekomendasi AI: endpoint **sudah berjalan** (validasi, cek ulang harga/ketersediaan, riwayat, fallback `AI_TIDAK_TERSEDIA`); aktivasi menunggu daftar final `mood` (K9) di `src/lib/rekomendasi.ts`.
- Deployment (M3): **live tes deploy** di Vercel + Supabase — lihat bagian Deployment.
