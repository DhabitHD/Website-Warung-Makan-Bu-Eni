# Hasil Uji — Integrasi API & Alur Pesanan

Catatan pengujian bagian Arya (halaman pembeli, halaman admin pesanan, integrasi menu).
Diperbarui: **6 Desember 2026**.

## Lingkup & lingkungan

| Item | Nilai |
|---|---|
| Frontend | React 19.3.1 · Vite 8.3.6 · TypeScript 7.0.2 |
| Backend | Express 5.3.0 · `tsx` · Node.js 22.23.1 |
| Database | PostgreSQL 16 (`postgres:16-alpine`, Docker) |
| Data | Katalog 18 menu (`npm run db:migrasi -- --katalog`) |
| Metode | Panggilan API langsung (`curl`), unit test backend, serta `lint`/`tsc`/`build` frontend |

Verifikasi visual di browser (klik-per-klik dan uji responsif) **belum** dilakukan pada catatan ini —
lihat bagian [Yang belum diuji](#yang-belum-diuji).

## 1. Pemeriksaan kode frontend

| Perintah | Hasil |
|---|---|
| `npm run lint` | ✅ 0 error; 3 warning lama (Fast Refresh `button.tsx`/`badge.tsx`, purity `PageShell.tsx`) |
| `npx tsc -b` | ✅ lulus |
| `npm run build` | ✅ lulus; warning ukuran chunk >500 kB (sudah diketahui) |

## 2. Alur transaksi end-to-end (level API)

Alur yang diuji: katalog → kirim pesanan → daftar pesanan pemilik → ubah status → tandai dibayar → rekap.

| # | Langkah | Hasil |
|---|---|---|
| 1 | `GET /menu` | ✅ 18 menu beserta `harga`, `porsi`, `keteranganRasa`, `tersedia` |
| 2 | `POST /pesanan` — 2× Ayam Goreng (9.500) + 1× Oseng Tahu Toge (5.000) | ✅ total `24.000` dihitung server, bukan klien |
| 3 | `GET /pesanan` tanpa token | ✅ `401` |
| 4 | `GET /pesanan` dengan `Authorization: Bearer <PEMILIK_TOKEN>` | ✅ pesanan tampil, terbaru dulu |
| 5 | `PATCH /pesanan/:id/status` → `diproses` | ✅ status berubah |
| 6 | `PATCH /pesanan/:id/pembayaran` → `dibayar` | ✅ `dibayarPada` terisi otomatis |
| 7 | `PATCH /pesanan/:id/status` → `batal` setelah dibayar | ✅ ditolak `409` dengan pesan yang bisa dibaca |
| 8 | Kirim ulang `POST /pesanan` dengan `idPermintaan` yang sama | ✅ idempoten — id pesanan sama, tidak ada duplikat |
| 9 | `GET /rekap?dari=…&sampai=…` | ✅ pemasukan `24.000`, pengeluaran `0`, saldo `24.000`, 1 pesanan dibayar |
| 10 | `GET /rekap/menu-terlaris` | ✅ Ayam Goreng 2 porsi / omzet 19.000; Oseng Tahu Toge 1 / 5.000 |
| 11 | `GET /rekap/pola-jam` | ✅ 1 pesanan pada jam transaksi |

## 3. Masukan salah / kosong

| Kasus | Hasil |
|---|---|
| `items: []` | ✅ `400`, pesan keranjang kosong |
| `jumlah: 0` | ✅ `400`, “Jumlah minimal 1.” |
| Status tidak dikenal (`"hilang"`) | ✅ `400` |
| `menuId` tidak ada di katalog | ✅ `400`, “Menu tidak dikenal.” |
| `foto` bernilai `null` saat tambah menu | ✅ `400`; form frontend memang mewajibkan nama file |
| Tanpa token pemilik pada endpoint admin | ✅ `401` |

## 4. CRUD menu (halaman Kelola Menu)

| Langkah | Hasil |
|---|---|
| Tambah menu (`POST /menu`) dengan `porsi`, `keteranganRasa`, `foto` | ✅ tersimpan, id baru dibuat server |
| Ubah harga & ketersediaan (`PATCH /menu/:id`) | ✅ berubah, kategori tidak diubah |
| Hapus menu (`DELETE /menu/:id`) | ✅ `200`, menu hilang dari katalog |

## 5. Unit & API test backend

| Perintah | Hasil |
|---|---|
| `npm run uji:unit` | ✅ **7/7 lulus** (tanpa database) |
| `npm run uji:api` | ✅ **37/37 lulus** (Docker `postgres:16-alpine`, migrasi + seed + endpoint API) |

## Yang belum diuji

| Item | Alasan |
|---|---|
| Klik-per-klik UI pembeli & admin di browser | Belum ada otomasi browser; perlu uji manual |
| Tampilan 360–414 px dan ≥1280 px | Perlu uji manual/DevTools |
| Kasus AI gagal (pembeli tetap bisa pesan manual) | `POST /api/v1/rekomendasi` belum tersedia |
| Login asli | `POST /api/v1/auth/login` belum tersedia; masih login demo |
| Pindai QR dari ponsel | QR contoh memakai `http://localhost:5173` (hanya bisa dari komputer yang sama) |

## Cara mengulang pengujian

### Backend

```bash
# dari Backend/
npm install
cp .env.example .env          # isi DATABASE_URL dan PEMILIK_TOKEN
npm run db:migrasi -- --katalog
npm run dev                   # http://localhost:3000/api/v1
```

Database cepat lewat Docker:

```bash
docker run -d --name warung-dev \
  -e POSTGRES_PASSWORD=uji -e POSTGRES_DB=warung -p 5433:5432 postgres:16-alpine
# DATABASE_URL=postgresql://postgres:uji@localhost:5433/warung
```

### Frontend

```bash
# dari Frontend/
cp .env.example .env          # samakan VITE_PEMILIK_TOKEN dengan PEMILIK_TOKEN
npm run dev                   # http://localhost:5173
```

### QR meja

```bash
./scripts/buat-qr-meja.sh                       # localhost, meja A01–A10
./scripts/buat-qr-meja.sh https://domain-demo   # setelah deploy
```

Hasil ada di `public/qr-meja/` (`index.html` siap dicetak). Untuk demo dari ponsel,
gunakan alamat LAN komputer (`npm run dev -- --host`) atau URL hasil deploy, lalu
buat ulang QR dengan alamat tersebut.

### Perintah API contoh

```bash
TOKEN=...   # samakan dengan PEMILIK_TOKEN
curl -s localhost:3000/api/v1/menu
curl -s -X POST localhost:3000/api/v1/pesanan \
  -H 'Content-Type: application/json' \
  -d '{"idPermintaan":"<uuid>","nama":"Uji","nomorMeja":"A01","items":[{"menuId":"L05","jumlah":2}]}'
curl -s localhost:3000/api/v1/pesanan -H "Authorization: Bearer $TOKEN"
curl -s "localhost:3000/api/v1/rekap?dari=2026-12-01&sampai=2026-12-31" \
  -H "Authorization: Bearer $TOKEN"
```
