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
| Metode | Panggilan API (`curl`), unit/API test backend, `lint`/`tsc`/`build` frontend, serta uji tampilan dan alur lewat Chrome headless (emulasi 320/360/414/1280 px) |

Pengujian di perangkat fisik belum dilakukan.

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

## 6. Uji tampilan & alur di browser (Chrome headless)

Metode: Chrome 158 headless + DevTools Protocol, emulasi lebar **360, 414, dan 1280 px**.
Pada setiap halaman dibandingkan `scrollWidth` dengan `innerWidth` (gulir mendatar) dan
tangkapan layar diperiksa apakah teks/tombol terpotong.

| Halaman | 360 px | 414 px | 1280 px |
|---|---|---|---|
| `/menu?table=A01` | ✅ | ✅ | ✅ |
| `/cart` (2 item) | ✅ | ✅ | ✅ |
| `/checkout` | ✅ | ✅ | ✅ |
| `/order-success` | ✅ | — | ✅ |
| `/admin` | ✅ | ✅ | ✅ |
| `/admin/pesanan` | ✅ | ✅ | ✅ |
| `/admin/pesanan/:id` | ✅ | — | ✅ |
| `/admin/riwayat` | ✅ | ✅ | ✅ |
| `/admin/menu` | ✅ | ✅ | ✅ |
| `/admin/menu/baru` | ✅ | ✅ | ✅ |

Tidak ada halaman yang bergulir mendatar. Satu lingkaran dekoratif pada kartu statistik
menonjol keluar kotak 360 px, tetapi terpotong oleh `overflow-hidden` induknya sehingga
tidak memengaruhi halaman.

### Alur pembeli → pemilik lewat UI

| # | Langkah | Hasil |
|---|---|---|
| 1 | Buka `/menu?table=A01`, klik **Tambah** pada dua menu | ✅ nomor meja A01 terbaca dari URL |
| 2 | Buka keranjang lewat tautan | ✅ 2 item, total Rp3.500 |
| 3 | Lanjut ke checkout, isi nama, **Kirim pesanan** | ✅ diarahkan ke `/order-success`, pesanan `BE-0005` tercatat |
| 4 | Buka detail di admin → **Proses pesanan** | ✅ status menjadi `diproses` |
| 5 | **Tandai sudah dibayar** | ✅ `dibayarPada` terisi, tombol berubah |
| 6 | **Selesaikan pesanan** | ✅ status `selesai`, tidak bisa diubah lagi |
| 7 | `GET /rekap` | ✅ pemasukan Rp27.500 (BE-0001 Rp24.000 + BE-0005 Rp3.500), 2 pesanan dibayar |

### Validasi klien & kegagalan rekomendasi

| Kasus | Hasil |
|---|---|
| Rekomendasi dengan anggaran Rp1 | ✅ pesan “Anggaran Anda terlalu kecil untuk satu porsi…” + tautan katalog; **keranjang tetap berisi** sehingga pembeli bisa lanjut manual |
| Kirim checkout dengan nama kosong | ✅ tetap di `/checkout`, muncul pesan “Nama minimal 2 karakter.”, pesanan tidak terkirim |

## 7. Setelah merge `origin/develop` (6 Des 2026)

`origin/develop` (`aefa6af`) digabungkan ke branch integrasi: perbaikan 320 px, foto asli, `porsi`/`keteranganRasa`, `menuId` null-safe, kategori terkunci, serta `POST /auth/login` dan `POST /rekomendasi`.

| # | Pemeriksaan | Hasil |
|---|---|---|
| 1 | Login lewat UI `/admin/login` | ✅ masuk ke `/admin`; sesi `warung.sesiAdmin` berisi JWT |
| 2 | `GET /pesanan` dengan JWT sesi | ✅ data tampil; tanpa token `401` |
| 3 | `/menu?table=A01` | ✅ 18 menu; 18 foto `/foto-menu/*.jpg` tersedia (pemuatan `lazy`); `porsi` & `keteranganRasa` tampil |
| 4 | Form ubah menu `/admin/menu/L05/edit` | ✅ kategori terkunci; `porsi`, `keteranganRasa`, `foto` terisi dari API |
| 5 | Tampilan 320/360/414/1280 px | ✅ `scrollWidth` = `innerWidth` di menu, keranjang, checkout, order-success, dasbor, pesanan, kelola menu |
| 6 | Alur beli lewat UI setelah merge | ✅ keranjang → checkout → `/order-success` |
| 7 | Backend `npm run uji:api` | ✅ 49/49 lulus |

## Yang belum diuji

| Item | Alasan |
|---|---|
| Kasus AI gagal karena layanan mati/timeout | `POST /api/v1/rekomendasi` sudah ada di backend, tetapi layar rekomendasi frontend masih memakai simulasi |
| Pindai QR dari ponsel fisik | QR contoh memakai `http://localhost:5173` (hanya dari komputer yang sama) |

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
