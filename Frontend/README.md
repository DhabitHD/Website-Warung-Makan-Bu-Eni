# Website Warung Makan Bu Eni

Website pemesanan makanan untuk warung rumahan dengan sistem QR Code. Pelanggan cukup **scan QR**, melihat menu, memilih lauk/sayur, memasukkan ke keranjang, dan melakukan checkout.

Bagian ini berisi **frontend** (React + Vite + TypeScript).

## Cara instalasi & penyiapan

Prasyarat: **Node.js 20+** dan **npm**.

```bash
# 1. Masuk ke folder frontend
cd Frontend

# 2. Instal dependensi
npm install

# 3. Jalankan server development
npm run dev
```

Buka alamat yang muncul di terminal (biasanya `http://localhost:5173`).

### Perintah lain

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server development dengan hot reload |
| `npm run build` | Build produksi ke folder `dist/` |
| `npm run preview` | Menjalankan hasil build produksi |
| `npx tsc -b` | Pengecekan tipe data (typecheck) |

## Cara penggunaan (alur pelanggan)

1. Pelanggan **scan QR** di meja (URL: `/menu?table=A01` — nomor meja dibaca otomatis dari query string).
2. Halaman **Daftar menu** terbuka: pilih filter `Semua / Lauk / Sayur` atau gunakan kolom pencarian.
3. Klik **+ Tambah** pada makanan yang diinginkan.
4. Ringkasan **Pesananmu** di samping menampilkan item dan total sementara.
5. Klik **Lihat keranjang** → checkout → kirim pesanan → konfirmasi.

QR meja untuk simulasi tersedia di [`public/qr-meja/index.html`](public/qr-meja/index.html).
Buat ulang dengan alamat tujuan yang diinginkan:

```bash
./scripts/buat-qr-meja.sh                         # http://localhost:5173, meja A01–A10
./scripts/buat-qr-meja.sh https://domain-demo     # setelah deploy
```

## Teknologi

React · Vite · TypeScript · Tailwind CSS · shadcn/ui · React Router DOM · Zustand · TanStack Query · React Hook Form · Zod · Lucide React

## Struktur proyek

Feature-based architecture — rincian lengkap ada di [`docs/STANDARDS.md`](docs/STANDARDS.md).

```text
src/
├── components/   # ui (shadcn), layout, shared
├── features/     # menu, cart, checkout
├── pages/        # MenuPage, CartPage, CheckoutPage, OrderSuccessPage
├── routes/       # routing React Router
├── services/     # API client (Tahap 4)
├── types/        # kontrak tipe data
└── lib/          # utilitas (cn, format rupiah)
```

## Status pengembangan

| Tahap | Isi | Status |
|---|---|---|
| 1 | Project setup | ✅ |
| 2 | Design system & fondasi | ✅ |
| 3 | Fitur halaman menu | ✅ |
| 4 | Integrasi API | 🔶 menu, pesanan, dan login sudah; rekomendasi menyusul |
| 5 | Testing & deployment | 🔶 uji API & tampilan tercatat di [`docs/HASIL-UJI.md`](docs/HASIL-UJI.md); deploy menyusul |

### Fase 2 — Admin Dashboard

| Bagian | Isi | Status |
|---|---|---|
| Dhabit (Lead) | Login admin (JWT), layout & routing `/admin/*`, CRUD menu + harga + ketersediaan | ✅ |
| Arya | Dashboard pesanan, detail & status pesanan, riwayat, ringkasan transaksi | ✅ |

Buka `http://localhost:5173/admin/login` — login memakai `POST /api/v1/auth/login` (JWT). Kredensial diatur di `Backend/.env` (`PEMILIK_USERNAME`, `PEMILIK_PASSWORD_HASH`, `JWT_RAHASIA`). Bila backend tidak berjalan dan `VITE_DEMO_USERNAME`/`VITE_DEMO_PASSWORD` diisi, login demo lokal tetap tersedia sebagai cadangan.

> **Data menu & pesanan** berasal dari API `/api/v1/` (butuh `VITE_API_URL` di `.env`; backend harus berjalan). Token admin diambil dari sesi JWT hasil login. `VITE_PEMILIK_TOKEN` hanya cadangan demo lokal dan harus dikosongkan saat deployment publik.
