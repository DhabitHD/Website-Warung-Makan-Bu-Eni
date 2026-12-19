# Kontrak API `/api/v1/` — Versi 3

> **Status:** DRAFT siap disepakati — target persetujuan **26 Nov 2026** (akhir Minggu 1).
> **Pemilik kontrak:** Dhabit · **Pemakai:** Arya (pembeli & pemilik di frontend), Galih & Mohammad Thalib (dasbor), Rifki & Wildan (rekomendasi).
> **Basis data:** `SKEMA-POSTGRESQL.md` (versi 3). Pemetaan nama JSON ↔ kolom ada di bagian 1.4.
> **Baseline:** `http://localhost:3000/api/v1` (lokal). Produksi mengikuti URL hosting (Render/Railway).
> **Contoh harga** memakai katalog resmi di `Frontend/src/features/menu/services/menu.mock.ts`. Contoh Rp14.500 (Ayam Goreng + Sop Bening) sama dengan skenario uji "Pengiriman pesanan dan perubahan stok" di Project Plan, bagian F, halaman 15 (nomor cetak; berkas PDF-nya halaman ke-16).

---

## 0. Tier pengerjaan

| Tier | Isi | Target |
|---|---|---|
| **Inti** (target M2) | menu, pesanan (buat, daftar, status, bayar), pengeluaran (catat, lihat), rekap ringkas, token pemilik statis | Minggu 2, selesai **3 Des** (M2 di Project Plan internal) |
| **Lanjutan** | rekomendasi AI, `hargaDiharapkan`, `GET /pesanan/:id` publik, koreksi & hapus pengeluaran, hapus menu, menu terlaris, login sungguhan | Minggu 3, selesai **10 Des** |
| **Pelengkap** | pola jam pesanan masuk, rekap harian | Bila waktu tersisa. Tidak menghalangi demo |

> **Lanjutan bukan berarti boleh dilewati.** Semua indikator wajib plan (termasuk menu terlaris dan rekomendasi) tetap harus jalan sebelum demo. Tier hanya mengatur urutan kerja.

---

## 1. Konvensi umum

### 1.1 Format
- Body berformat **JSON**, karakter **UTF-8**.
- Sukses satu data: `{ "data": { ... } }`. Sukses daftar: `{ "data": [ ... ] }`.
- Tanpa pagination di MVP (volume satu warung kecil). Ditinjau bila data melebihi 1.000 pesanan.

### 1.2 Format galat

```json
{
  "galat": {
    "kode": "MASUKAN_TIDAK_SAH",
    "pesan": "Ada isian yang belum benar.",
    "rincian": [
      { "field": "items.0.jumlah", "pesan": "Jumlah minimal 1." }
    ]
  }
}
```

`rincian` hadir pada galat validasi (`MASUKAN_TIDAK_SAH`), `MENU_HABIS`, dan `HARGA_BERUBAH`.

| Kode | HTTP | Dipakai saat |
|---|---|---|
| `MASUKAN_TIDAK_SAH` | 400 | Zod menolak masukan (kosong, negatif, format salah, tanggal tidak valid), **atau `menuId` di body tidak dikenal**. `rincian` menunjuk field-nya, mis. `items.0.menuId` |
| `MENU_HABIS` | 400 | Ada item dengan `tersedia = false`. `rincian` berisi `menuId` yang habis |
| `TANPA_HAK` | 401 | Token tidak ada, salah, atau kedaluwarsa |
| `TIDAK_DITEMUKAN` | 404 | **Resource di URL** tidak ada (`GET /menu/:id`, `PATCH /pesanan/:id/...`), atau rutenya salah. Ini satu-satunya pemakaian 404 |
| `KONFLIK` | 409 | Transisi status atau pembayaran tidak diizinkan (lihat bagian 2) |
| `HARGA_BERUBAH` | 409 | Harga server berbeda dengan `hargaDiharapkan`. `rincian` berisi harga terbaru |
| `SERVER` | 500 | Galat tak terduga. Detail hanya di log server |

### 1.3 Aturan wajib
- **Harga dan total dihitung server** dari tabel `menu`. Field `totalHarga` dari klien selalu diabaikan.
- **Uang** berupa integer Rupiah tanpa simbol (`14500`).
- **Waktu** dikirim dalam ISO 8601 UTC (`2026-11-20T07:30:00.000Z`).
- **Periode** (`dari`, `sampai`) format `YYYY-MM-DD`, dihitung dalam zona **Asia/Jakarta**. Tanggal bayar dan tanggal pesan dikonversi ke WIB sebelum dibandingkan.
- Masukan divalidasi **Zod** di Express. Frontend juga memvalidasi, tetapi server yang berwenang.
- `data_uji` **tidak pernah diterima dari klien**. Hanya skrip seed yang mengisinya.

### 1.4 Pemetaan JSON ↔ kolom

Express mengubah `snake_case` (DB) menjadi `camelCase` (JSON). Frontend hanya melihat camelCase.

| JSON | Kolom DB | Catatan |
|---|---|---|
| `id` (menu) | `menu.id` | contoh `L05` |
| `keteranganRasa` | `menu.keterangan_rasa` | frontend sekarang memakai `deskripsi`, harus diganti |
| `porsi` | `menu.porsi` | wajib dalam plan, nullable |
| `tersedia` | `menu.tersedia` | `false` = habis |
| `id` (pesanan) | `pesanan.id` | `BE-0001`, dibuat server |
| `idPermintaan` | `pesanan.id_permintaan` | UUID dari klien |
| `nama` (pesanan) | `pesanan.nama_pelanggan` | dari form checkout |
| `nomorMeja` | `pesanan.nomor_meja` | **wajib** (keputusan K4, 3 Des) |
| `dibuatPada` | `pesanan.dibuat_pada` | |
| `dibayarPada` | `pesanan.dibayar_pada` | `null` bila belum dibayar |
| `menuId` (item) | `item_pesanan.menu_id` | frontend sekarang memakai `itemId`, harus diganti |
| `subtotal` | `item_pesanan.subtotal` | kolom terhitung `harga × jumlah` |

**ID menu mengikuti `menu_id` di dataset** (disetujui tim, lihat lembar persetujuan K16):
- Lauk: `L01`–`L11`. Sayur: `S01`–`S07`. Huruf pertama menunjukkan kategori.
- Format dijaga di database (`CHECK`) dan diuji. Id lama seperti `lauk-05` ditolak.
- Id menu baru yang dibuat admin mengikuti pola yang sama (`L12`, `S08`, …). Penomoran final dibuat server.

---

## 2. Enum, status, dan aturan transisi

### 2.1 Nilai tetap

| Field | Nilai yang valid |
|---|---|
| `kategori` | `lauk`, `sayur` |
| `status` pesanan | `masuk`, `diproses`, `selesai`, `batal` |
| `pembayaran` | `belum`, `dibayar` |
| `tingkatPedas` | `0`, `1`, `2` |
| `mood` | **menunggu daftar final dari AI** (bagian 11) — penamaan `mood` disetujui Rifqi, 6 Des 2026 |
| `sumberModel` | `fine-tune`, `llm`, `gagal` |
| `kodeAlasan` | `AI_TIDAK_TERSEDIA`, `ANGGARAN_TERLALU_RENDAH`, `MENU_TIDAK_CUKUP` |

### 2.2 Transisi status pesanan

| Dari | Ke | Diizinkan |
|---|---|---|
| `masuk` | `diproses` | ya |
| `diproses` | `selesai` | ya |
| `masuk` atau `diproses` | `batal` | ya, **kecuali pesanan sudah dibayar** (lihat 2.3) |
| `selesai` atau `batal` | apa pun | **tidak**, `409 KONFLIK` |
| sama dengan status sekarang | — | ya, `200` tanpa perubahan (idempoten) |

### 2.3 Aturan pembayaran

- `belum` → `dibayar`: `dibayarPada` diisi waktu server.
- `dibayar` → `belum`: `dibayarPada` dikosongkan. Dipakai bila pembayaran salah dicatat.
- Pesanan `batal` **tidak boleh** dibayar, `409 KONFLIK`.
- Pesanan `dibayar` **tidak boleh** langsung dibatalkan. Ubah dulu ke `belum`, baru batalkan, `409 KONFLIK`.
- Status `selesai` **tidak** mengubah pemasukan. Pemasukan hanya dihitung dari `pembayaran = dibayar`.

---

## 3. Matriks akses dan tier

| Endpoint | Publik | Pemilik | Tier |
|---|:-:|:-:|---|
| `GET /health` | ✓ | ✓ | Inti |
| `GET /menu`, `GET /menu/:id` | ✓ | ✓ | Inti |
| `POST /pesanan` | ✓ | ✓ | Inti (`hargaDiharapkan` ikut Lanjutan) |
| `GET /pesanan` (daftar) | — | ✓ | Inti |
| `GET /pesanan/:id` (publik, ringkas) | ✓ | — | Lanjutan |
| `GET /pesanan/:id` (pemilik, lengkap) | — | ✓ | Inti (dipakai `AdminOrderDetailPage` pada M2) |
| `PATCH /pesanan/:id/status` | — | ✓ | Inti |
| `PATCH /pesanan/:id/pembayaran` | — | ✓ | Inti |
| `POST /menu`, `PATCH /menu/:id` | — | ✓ | Inti |
| `DELETE /menu/:id` | — | ✓ | Lanjutan |
| `POST /pengeluaran`, `GET /pengeluaran` | — | ✓ | Inti |
| `PATCH /pengeluaran/:id`, `DELETE /pengeluaran/:id` | — | ✓ | Lanjutan |
| `GET /rekap` | — | ✓ | Inti |
| `GET /rekap/menu-terlaris` | — | ✓ | Lanjutan |
| `GET /rekap/pola-jam` | — | ✓ | Pelengkap |
| `POST /rekomendasi` | ✓ | ✓ | Lanjutan (wajib, selesai 10 Des) |
| `POST /chat` | ✓ | ✓ | Lanjutan (asisten percakapan menu) |
| `POST /auth/login` | ✓ | — | Lanjutan (Inti memakai token statis, bagian 7) |

Pengguna tanpa token yang mengakses endpoint pemilik menerima `401 TANPA_HAK` dan tidak mendapat data apa pun.

---

## 4. Katalog dan pesanan (publik)

### 4.1 `GET /menu`

Query opsional: `kategori=lauk|sayur`, `q=kata` (cari nama, tidak peka huruf besar-kecil).

**Penting:** semua menu dikembalikan, termasuk yang habis. Halaman pelanggan menampilkan badge "Habis" dengan tombol nonaktif.

```jsonc
// 200
{
  "data": [
    {
      "id": "L05",
      "nama": "Ayam Goreng",
      "kategori": "lauk",
      "harga": 9500,
      "porsi": null,                  // diisi dari data UMKM
      "foto": "ayamgoreng.jpg",
      "keteranganRasa": null,         // diisi dari data UMKM
      "tersedia": true
    }
  ]
}
```

### 4.2 `GET /menu/:id`
Satu item seperti di atas. `404 TIDAK_DITEMUKAN` bila tidak ada.

### 4.3 `POST /pesanan`

**Permintaan:**

```jsonc
{
  "idPermintaan": "3f6b8e2a-6d1f-4c7e-9a10-2b5f0c9d1e77", // UUID, dibuat frontend saat checkout dibuka
  "nama": "Toni",                                       // 2–60 karakter
  "nomorMeja": "A01",                                   // WAJIB. A–Z, a–z, 0–9, '-'; maks 10 karakter
  "catatan": "tanpa sambal",                            // opsional, maks 200 karakter
  "items": [
    { "menuId": "L05", "jumlah": 1 },
    { "menuId": "S07", "jumlah": 1 }
  ]
}
```

**Aturan:**
- `items` minimal satu baris. `jumlah` bilangan bulat **1–50** (usulan).
- `menuId` yang tidak ada di tabel `menu` → `400 MASUKAN_TIDAK_SAH` dengan `rincian` (mis. `{ "field": "items.0.menuId", "pesan": "Menu tidak dikenal." }`).
  - **Mengapa bukan 404:** 404 berarti resource di URL tidak ada. Di sini URL-nya benar, dan yang salah adalah isi body, sehingga 400 dengan `rincian` lebih tepat dan menunjuk baris yang salah.
- Item dengan `tersedia = false` → `400 MENU_HABIS`.
- `nomorMeja` **wajib** (keputusan K4, 3 Des 2026). Tidak dikirim atau kosong → `400 MASUKAN_TIDAK_SAH` dengan `rincian` menunjuk field `nomorMeja`.
- Nama dan harga dari keranjang frontend **tidak dipakai**. Server mengambil dari tabel `menu`.
- *(Lanjutan)* `hargaDiharapkan` per item (opsional). Bila berbeda dengan harga server → `409 HARGA_BERUBAH`.

**Respons sukses (`201`):**

```jsonc
{
  "data": {
    "id": "BE-0001",
    "nama": "Toni",
    "nomorMeja": "A01",
    "catatan": "tanpa sambal",
    "status": "masuk",
    "pembayaran": "belum",
    "totalHarga": 14500,
    "dibuatPada": "2026-11-20T07:30:00.000Z",
    "dibayarPada": null,
    "items": [
      { "menuId": "L05", "nama": "Ayam Goreng", "harga": 9500, "jumlah": 1, "subtotal": 9500 },
      { "menuId": "S07", "nama": "Sop Bening", "harga": 5000, "jumlah": 1, "subtotal": 5000 }
    ]
  }
}
```

**Idempotensi.** Bila `idPermintaan` yang sama dikirim lagi (retry jaringan, refresh, atau tombol ditekan dua kali), server mengembalikan pesanan yang sudah ada dengan **`200`**, tanpa membuat pesanan baru dan tanpa memvalidasi ulang isi permintaan.

**Dua permintaan identik bersamaan.** Keduanya bisa lolos pemeriksaan awal. Yang kalah dilewati oleh `ON CONFLICT`, lalu server membaca pesanan yang menang dan membalas dengan `200`. Server **tidak** membalas galat. Rinciannya di `SKEMA-POSTGRESQL.md` bagian 4.1.

**Nomor pesanan bisa melompat.** Bila ada permintaan yang kalah dalam balapan atau insert yang gagal, nomor `id` ikut terpakai dan tidak dikembalikan. Akibatnya nomor bisa lompat, misalnya `BE-0002` lalu `BE-0004`. Ini bukan pesanan yang hilang. Rekap dihitung dari data, bukan dari nomor (lihat `SKEMA-POSTGRESQL.md` bagian 3.3).

**Galat `HARGA_BERUBAH` (`409`, Lanjutan):**

```jsonc
{
  "galat": {
    "kode": "HARGA_BERUBAH",
    "pesan": "Ada harga yang berubah. Periksa pesanan Anda sebelum mengirim.",
    "rincian": [
      { "menuId": "L05", "hargaDiharapkan": 9500, "hargaTerkini": 10000 }
    ]
  }
}
```

Frontend menampilkan harga baru dan memperbarui keranjang. Pembeli menekan kirim lagi setelah melihatnya. Ini memenuhi skenario uji plan "pembeli menerima pemberitahuan sebelum melanjutkan pesanan".

### 4.4 `GET /pesanan/:id` (publik, ringkas, Lanjutan)

Dipakai halaman konfirmasi. Respons publik **tidak** memuat `nama` dan `catatan` agar data pelanggan terlindungi.

```jsonc
{
  "data": {
    "id": "BE-0001",
    "nomorMeja": "A01",
    "status": "masuk",
    "pembayaran": "belum",
    "totalHarga": 14500,
    "dibuatPada": "2026-11-20T07:30:00.000Z",
    "items": [ { "nama": "Ayam Goreng", "jumlah": 1, "subtotal": 9500 } ]
  }
}
```

---

## 5. Pengelolaan pemilik (butuh token)

### 5.1 `GET /pesanan` (Inti)
Query opsional: `status`, `pembayaran`, `dari`, `sampai` (filter `dibuatPada`, dihitung dalam WIB). Urutan terbaru dulu. Memuat field lengkap termasuk `nama` dan `catatan`.

### 5.2 `GET /pesanan/:id` (pemilik, Inti)
Versi lengkap dari 4.4, dengan field `nama`, `catatan`, dan `items` lengkap.

### 5.3 `PATCH /pesanan/:id/status` (Inti)

```jsonc
// permintaan
{ "status": "diproses" }
// 200 — status baru. Aturan di bagian 2.2.
// 409 KONFLIK — transisi tidak diizinkan.
```

Pembaruan memakai **kunci optimistik**, dan untuk status `batal` ditambah cek pembayaran: `UPDATE … WHERE id = $1 AND status = $statusLama AND NOT ($baru = 'batal' AND pembayaran = 'dibayar')`. Bila tidak ada baris yang berubah, server membaca ulang pesanan:
- status sudah sama dengan yang diminta → `200` (idempoten);
- diminta `batal`, tetapi pesanan sudah `dibayar` → `409 KONFLIK` dengan pesan di bawah;
- status berbeda dan transisi tidak sah → `409 KONFLIK`.

```jsonc
// 409 KONFLIK — pesanan sudah dibayar
{
  "galat": {
    "kode": "KONFLIK",
    "pesan": "Pesanan sudah dibayar. Ubah pembayaran ke 'belum' dulu, lalu batalkan."
  }
}
```

Constraint `pesanan_batal_tidak_dibayar` di database tetap menjadi penjaga terakhir. Bila dua permintaan bersamaan lolos pemeriksaan, constraint itu menolaknya. Galat database `23514` (CHECK violation) dipetakan ke `409 KONFLIK`.

### 5.4 `PATCH /pesanan/:id/pembayaran` (Inti)

```jsonc
// permintaan
{ "pembayaran": "dibayar" }
// 200 — dibayarPada terisi waktu server.
// Mengirim "dibayar" lagi → 200, dibayarPada tidak berubah.
// 409 KONFLIK — pesanan batal, atau pesanan dibayar akan dibatalkan (bagian 2.3).
```

Pembaruan juga memakai **kunci optimistik**: `UPDATE … WHERE id = $1 AND pembayaran = $pembayaranLama AND status <> 'batal'`. Logika balasan sama dengan 5.3. Constraint di database (`pesanan_batal_tidak_dibayar`) tetap menjadi penjaga terakhir.

### 5.5 Menu (Inti: `POST`, `PATCH`; Lanjutan: `DELETE`)

| Metode | Path | Fungsi |
|---|---|---|
| `POST` | `/menu` | Tambah menu. Body seperti 4.1 tanpa `id` (server membuat `id`) |
| `PATCH` | `/menu/:id` | Ubah sebagian field, termasuk `tersedia` untuk menandai habis. **Kategori tidak bisa diubah** (awalan id L/S mengikuti kategori); mencoba mengubahnya dibalas `400` |
| `DELETE` | `/menu/:id` | Hapus menu. Riwayat pesanan tetap utuh karena nama dan harga sudah disalin. Balasan `200` dengan `{ "data": { "id": "L05", "dihapus": true } }`; id tidak ada → `404` |

Validasi (sesuai form admin): `nama` 2–60 karakter, `harga` bilangan bulat 0–10.000.000, `kategori` salah satu dari dua nilai, `foto` wajib, `keteranganRasa` maks 200 karakter.

### 5.6 Pengeluaran

| Metode | Path | Tier | Fungsi |
|---|---|---|---|
| `POST` | `/pengeluaran` | Inti | Catat pengeluaran |
| `GET` | `/pengeluaran` | Inti | Daftar, query `dari`, `sampai` |
| `PATCH` | `/pengeluaran/:id` | Lanjutan | Koreksi nominal, tanggal, atau keterangan |
| `DELETE` | `/pengeluaran/:id` | Lanjutan | Hapus catatan yang salah |

```jsonc
// POST /pengeluaran — permintaan
{ "keterangan": "Beli bahan baku", "nominal": 150000, "tanggal": "2026-12-03" }
// 201 — tersimpan. Nominal ≤ 0, bukan angka, atau tanggal tidak valid → 400 dengan rincian.
```

Batas pengeluaran: `nominal` bilangan bulat **1 – 100.000.000** (Rp100 juta). Batas ini sama dengan `CHECK` di database (skema 3.5). Tanggal tidak boleh di masa depan. Pemeriksaan tanggal dilakukan di Zod, bukan di database (lihat skema 3.5).

### 5.7 Rekap dan dasbor

Semua rekap memakai aturan yang sama: **hanya** `pembayaran = dibayar` dan `data_uji = false` yang masuk pemasukan. Periode memakai tanggal **pembayaran** (`dibayarPada`, WIB), bukan tanggal pesanan dibuat.

#### `GET /rekap?dari=2026-12-01&sampai=2026-12-31` (Inti)

```jsonc
{
  "data": {
    "periode": { "dari": "2026-12-01", "sampai": "2026-12-31" },
    "pemasukan": 22000,          // total pesanan dibayar dalam periode (14500 + 7500)
    "pengeluaran": 5000,         // total nominal pengeluaran dalam periode
    "saldoArusKas": 17000,       // pemasukan − pengeluaran. BUKAN laba bersih
    "jumlahPesananDibayar": 2,   // basis pemasukan
    "jumlahPesananMasuk": 3      // pesanan dibuat dalam periode, status ≠ batal
  }
}
```

- `dari` dan `sampai` **wajib**, format `YYYY-MM-DD`, dan `dari ≤ sampai`. Pelanggaran → `400 MASUKAN_TIDAK_SAH`.
- Periode tanpa transaksi → angka **nol** dengan `200`, bukan galat.

#### `GET /rekap/menu-terlaris?dari=&sampai=&limit=5` (Lanjutan)

```jsonc
{
  "data": [
    { "nama": "Tempe Garit", "jumlahTerjual": 9, "omzet": 18000 },
    { "nama": "Ayam Goreng", "jumlahTerjual": 3, "omzet": 28500 }
  ]
}
```
Hanya pesanan dibayar dalam periode. Dikelompokkan per **nama salinan** agar menu yang sudah dihapus tetap muncul. Diurutkan `jumlahTerjual` menurun. `limit` default 5, maksimum 20.

#### `GET /rekap/pola-jam?dari=&sampai=` (Pelengkap)

```jsonc
{
  "data": [
    { "jam": 11, "jumlahPesanan": 4 },
    { "jam": 12, "jumlahPesanan": 9 }
  ]
}
```
Basis `dibuatPada` (WIB), status ≠ `batal`, `data_uji = false`. Jam tanpa pesanan tidak dikirim.

---

## 6. Rekomendasi kombinasi (integrasi AI, Lanjutan)

> **Status:** endpoint **sudah diterapkan dan aktif** — daftar final 5 `mood` (`K9`: `biasa`, `senang`, `capek`, `sedih`, `stres`) sudah terisi di `Backend/src/lib/rekomendasi.ts`, lengkap dengan validasi, pemeriksaan ulang harga/ketersediaan/anggaran, riwayat, timeout, dan fallback `kodeAlasan`.

### 6.1 `POST /rekomendasi`

```jsonc
// permintaan
{
  "nomorMeja": "A01",         // opsional di sini (keputusan wajib berlaku untuk POST /pesanan)
  "mood": "capek",            // biasa | senang | capek | sedih | stres (K9)
  "tingkatPedas": 1,          // 0 | 1 | 2
  "anggaran": 15000           // bilangan bulat Rupiah
}
```

**Validasi (`400 MASUKAN_TIDAK_SAH`):** `mood` di luar daftar, `tingkatPedas` di luar 0–2, `anggaran` ≤ 0 atau bukan bilangan bulat. Semua galat dikembalikan dalam `rincian`.

**Berhasil (`200`):**

```jsonc
{
  "data": {
    "riwayatId": 42,
    "items": [
      { "menuId": "L02", "nama": "Tempe Garit", "harga": 2000, "kategori": "lauk" },
      { "menuId": "S07", "nama": "Sop Bening", "harga": 5000, "kategori": "sayur" }
    ],
    "totalHarga": 7000,       // dihitung ulang server dari harga PostgreSQL
    "alasan": "Cocok untuk suasana biasa dengan pedas tingkat 1 dan anggaran Rp15.000.",
    "sumberModel": "fine-tune",
    "pilihan": [              // hingga 3 kombinasi sah (paket pertama sama dengan items/totalHarga di atas)
      {
        "items": [
          { "menuId": "L02", "nama": "Tempe Garit", "harga": 2000, "kategori": "lauk" },
          { "menuId": "S07", "nama": "Sop Bening", "harga": 5000, "kategori": "sayur" }
        ],
        "totalHarga": 7000,
        "alasan": "Cocok untuk suasana biasa dengan pedas tingkat 1 dan anggaran Rp15.000.",
        "sumberModel": "fine-tune"
      }
    ]
  }
}
```

**Gagal (`200`, bukan galat).** Katalog dan pemesanan manual tetap berjalan.

```jsonc
{
  "data": null,
  "kodeAlasan": "AI_TIDAK_TERSEDIA",
  "alasan": "Rekomendasi sedang tidak tersedia. Silakan pilih menu sendiri."
}
```

| `kodeAlasan` | Kapan | Pesan usulan untuk pembeli |
|---|---|---|
| `AI_TIDAK_TERSEDIA` | layanan AI mati, lambat (> `AI_TIMEOUT_MS`), atau hasil tidak lolos pemeriksaan | "Rekomendasi sedang tidak tersedia. Silakan pilih menu sendiri." |
| `ANGGARAN_TERLALU_RENDAH` | anggaran lebih kecil dari harga menu termurah yang tersedia | "Anggaran Anda terlalu kecil untuk satu porsi. Coba naikkan anggaran." |
| `MENU_TIDAK_CUKUP` | menu tersedia tidak cukup untuk membentuk kombinasi lauk dan sayur | "Menu yang tersedia sedang terbatas. Silakan pilih menu sendiri." |

### 6.2 Aturan server (wajib)
1. Express meneruskan `mood`, `tingkat_pedas`, `anggaran_rp` (penamaan dataset), dan daftar menu **yang tersedia** ke FastAPI.
2. Hasil FastAPI **diperiksa ulang** di Express: harga dari PostgreSQL, menu `tersedia = false` dibuang, total ≤ anggaran, dan tingkat pedas sesuai. Hasil yang gagal pemeriksaan diperlakukan sebagai `AI_TIDAK_TERSEDIA`.
3. **Setiap percobaan** dicatat ke `riwayat_rekomendasi`, termasuk yang gagal (`sumberModel = gagal` dengan `kodeAlasan`). Ini yang membuat uji "periksa riwayatnya di PostgreSQL" bisa dibuktikan.
4. Timeout diatur lewat env `AI_TIMEOUT_MS` (usulan 8000). Galat jaringan dan timeout diperlakukan sama.
5. Kunci API dan URL FastAPI hanya di variabel lingkungan server.

### 6.3 `POST /chat`

Asisten percakapan pembeli ("Tanya Menu") yang meneruskan pesan bebas ke layanan FastAPI (`/chat`), mendeteksi preferensi (`mood`, `tingkatPedas`, `anggaran`), lalu memverifikasi ulang paket rekomendasi terhadap PostgreSQL (`tersedia = true`, harga dari DB, dan `totalHarga <= preferensi.anggaran`).

```jsonc
// permintaan
{
  "pesan": "Lagi capek banget, tidak pedas, budget 15rb" // wajib, 1–500 karakter
}
```

**Validasi (`400 MASUKAN_TIDAK_SAH`):** `pesan` kosong atau lebih dari 500 karakter.

**Berhasil atau Fallback (`200`):**

```jsonc
{
  "data": {
    "balasan": "Untuk suasana capek tanpa pedas dengan anggaran Rp15.000, ini beberapa pilihan paket hangatnya.",
    "sumberModel": "llm",       // "fine-tune" | "llm" | "gagal"
    "preferensi": {             // null saat fallback / gagal
      "mood": "capek",
      "tingkatPedas": 0,
      "anggaran": 15000
    },
    "pilihan": [                // hingga 3 paket sah; [] saat fallback
      {
        "items": [
          { "menuId": "L05", "nama": "Ayam Goreng", "harga": 9500, "kategori": "lauk" },
          { "menuId": "S07", "nama": "Sop Bening", "harga": 5000, "kategori": "sayur" }
        ],
        "totalHarga": 14500,
        "alasan": "Ayam Goreng dan Sop Bening cocok untuk makan hangat setelah lelah.",
        "sumberModel": "llm"
      }
    ]
  }
}
```

---

## 7. Autentikasi pemilik

Plan tidak menjadwalkan login, tetapi plan mewajibkan halaman pemilik tidak bisa diakses pihak tak berwenang (Risiko E). Keputusan bertahap:

| Tahap | Mekanisme | Keterangan |
|---|---|---|
| **Inti** (M2) | **Token statis** di env `PEMILIK_TOKEN`, dikirim sebagai `Authorization: Bearer <token>` | Satu pemilik, satu token. Token tidak disimpan di repositori. Diganti bila pernah bocor |
| **Lanjutan** (minggu 3) | `POST /auth/login` dengan username dan password (hash bcrypt), balasan token JWT kedaluwarsa 12 jam | Frontend mengganti halaman login mock dengan login ini |

**Mengapa Bearer, bukan cookie:** frontend (Vercel) dan backend (Render) berada di domain berbeda, sehingga cookie lintas-situs rumit.

Respons login di tahap Lanjutan:

```jsonc
// POST /auth/login — permintaan
{ "username": "bu-eni", "password": "••••••" }
// 200
{ "data": { "token": "eyJ...", "kedaluwarsaPada": "2026-12-04T12:00:00.000Z" } }
// 401 TANPA_HAK — kredensial salah
```

---

## 8. Penunjang

| Metode | Path | Akses | Fungsi |
|---|---|---|---|
| `GET` | `/health` | publik | Kesiapan server dan database. 200 dengan `{ "status": "ok", "database": "ok" }` bila database terhubung. 503 dengan `{ "status": "gagal", "database": "gagal" }` bila tidak. Dicek sebelum demo |

---

## 9. Contoh masukan rekomendasi (bahan tim AI)

| mood | tingkatPedas | anggaran | Yang diuji |
|---|---|---|---|
| senang | 0 | 10000 | anggaran standar |
| sedang | 1 | 15000 | anggaran standar |
| capek | 2 | 20000 | pedas maksimum |
| sedih | 0 | 6000 | anggaran terbatas (skenario plan) |
| senang | 2 | 2000 | anggaran sangat kecil → `ANGGARAN_TERLALU_RENDAH` (skenario plan) |
| (kosong) | 1 | 15000 | masukan kosong → `400` |
| sedih | 5 | 15000 | pedas di luar rentang → `400` |
| sedih | 1 | -1000 | anggaran negatif → `400` |
| sedang | 1 | 15000 | seluruh menu habis → `AI_TIDAK_TERSEDIA` atau `MENU_TIDAK_CUKUP` |
| sedang | 1 | 15000 | AI dimatikan → `AI_TIDAK_TERSEDIA`, pemesanan manual tetap jalan |

Nilai `mood` di atas mengikuti dataset v4 — final ditetapkan tim AI.

---

## 10. Kebutuhan dasbor (bahan tim DS)

| Kebutuhan dasbor (plan) | Endpoint | Field | Tier |
|---|---|---|---|
| Pemasukan per periode | `GET /rekap` | `pemasukan` | Inti |
| Pengeluaran per periode | `GET /rekap` | `pengeluaran` | Inti |
| Saldo arus kas | `GET /rekap` | `saldoArusKas` | Inti |
| Jumlah pesanan | `GET /rekap` | `jumlahPesananDibayar`, `jumlahPesananMasuk` | Inti |
| Menu terlaris | `GET /rekap/menu-terlaris` | `nama`, `jumlahTerjual`, `omzet` | Lanjutan |
| Waktu pesanan masuk | `GET /rekap/pola-jam` | `jam`, `jumlahPesanan` | Pelengkap |

Pertanyaan DS yang belum dijawab:
- Apakah grafik harian diperlukan? Bila ya, tambahkan `GET /rekap/harian` sebagai Pelengkap.
- Apakah rata-rata nilai pesanan (`pemasukan / jumlahPesananDibayar`) perlu ditampilkan?

---

## 11. Keputusan terbuka

| # | Keputusan | Rekomendasi saya | PIC |
|---|---|---|---|
| 1 | Autentikasi | **Token statis di Inti**, login sungguhan di Lanjutan (bagian 7) | Dhabit + Arya |
| 2 | Nama field JSON | **camelCase** | Dhabit + Arya |
| 3 | Daftar `mood` | Kandidat dataset v4: biasa/senang/capek/sedih/stres; final dari AI | Rifki + Wildan |
| 4 | Format id pesanan | **`BE-0001`** dari sekuens server | Dhabit + Arya |
| 5 | Batas jumlah per item | **1–50** | Arya |
| 6 | Pagination | Tidak perlu di MVP | Dhabit + Galih |
| 7 | Basis tanggal pemasukan | **tanggal bayar** (`dibayarPada`) | Galih + Mohammad Thalib |
| 8 | Nama field deskripsi menu | **`keteranganRasa`** | Dhabit + Arya |
| 9 | Field `porsi` | **Ikut**, nullable. Isi dari UMKM | Dhabit + UMKM |
| 10 | Akses publik `GET /pesanan/:id` | **Ringkas**, tanpa nama dan catatan | Dhabit + Arya |
| 11 | `nomorMeja` wajib atau opsional | **Wajib** — disetujui 3 Des 2026 (lembar persetujuan K4). Diterapkan: skema `NOT NULL`, validasi API, dan uji | Dhabit |

---

## 12. Perubahan wajib di frontend (untuk Arya)

| Di frontend sekarang | Ganti menjadi | Berkas |
|---|---|---|
| `status: 'diterima'` | `status: 'masuk'` | `features/checkout/types.ts`, `services/order.service.ts` |
| id `BE-${tanggal}-${acak}` dibuat klien | id dari respons server (`BE-0001`) | `services/order.service.ts` |
| `CartItem.itemId` | kirim sebagai `menuId` | `features/checkout/types.ts` |
| `OrderPayload.totalHarga` | hapus dari permintaan (server menghitung) | `features/checkout/types.ts` |
| belum ada `idPermintaan` | `crypto.randomUUID()` saat checkout dibuka, disimpan sampai pesanan sukses | `CheckoutForm` |
| `MenuItem.deskripsi` | `keteranganRasa` (field sudah ada di tipe) | `types/menu.ts`, kartu menu |
| belum ada `porsi` | field `porsi` & `keteranganRasa` sudah di tipe; tampilkan bila ada | `types/menu.ts` |
| `checkoutSchema.nomorMeja` wajib | tetap wajib — sudah sesuai keputusan #11 | `features/checkout/schemas/checkout.ts` |
