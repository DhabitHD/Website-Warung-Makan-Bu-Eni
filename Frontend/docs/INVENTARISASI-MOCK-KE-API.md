# Inventarisasi Mock → API — Warung Makan Bu Eni

Dokumen ini mencatat **semua titik yang harus diubah** saat data simulasi diganti API `/api/v1/`.
Disusun untuk memenuhi checklist Minggu 1 dan catatan §6 `PEMBAGIAN TUGAS TIM FS.md`.
Sumber kontrak: `Backend/docs/KONTRAK-API.md` versi 3 (cabang `feature/backend-setup`).

## 1. Prinsip

1. **Tanda tangan service tidak berubah.** Pemanggil (komponen/halaman) tidak berubah saat swap.
   Fungsi di `features/checkout/services/order.service.ts` kini memanggil API `/api/v1/pesanan`
   lewat klien `src/services/api.ts`; mock dan `setTimeout` sudah dihapus.
2. **Server yang berwenang.** Harga dan total dihitung server dari tabel `menu`; klien hanya
   mengirim `menuId` + `jumlah`. Validasi Zod klien hanya mempercepat umpan balik, bukan otoritas.
3. **Satu lapisan data per fitur.** Komponen tidak boleh fetch langsung — data lewat hook (`use*`)
   atau service, sesuai `STANDARDS.md` §6.2.

## 2. Peta titik swap

| No | Fungsi / data sekarang | Lokasi | Pengganti API | Status |
|---|---|---|---|---|
| 1 | `MOCK_MENU` → `useMenuStore` | `features/menu/store/menu-store.ts`, `services/menu.mock.ts` | `GET /api/v1/menu` (publik), `GET /menu/:id` | ✅ selesai (TanStack Query) |
| 2 | Cari/filter menu di klien | `components/shared/SearchInput`, `CategoryChip` | `GET /menu?q=&kategori=` | 🟡 masih di klien; datanya dari `GET /menu` |
| 3 | `kirimPesanan(payload)` | `features/checkout/services/order.service.ts` | `POST /api/v1/pesanan` | ✅ selesai |
| 4 | `ubahStatusPesanan(id, status)` | sama | `PATCH /api/v1/pesanan/:id/status` | ✅ selesai |
| 5 | `ubahPembayaranPesanan(id, bayar)` | sama | `PATCH /api/v1/pesanan/:id/pembayaran` | ✅ selesai |
| 6 | `useDaftarPesanan()` | `features/checkout/hooks/usePesanan.ts` | `GET /api/v1/pesanan` (pemilik) | ✅ selesai (TanStack Query, polling 10 dtk) |
| 7 | `usePesanan(id)` | sama | `GET /api/v1/pesanan/:id` (pemilik) | ✅ selesai |
| 8 | `useOrderStore` + `MOCK_PESANAN` | `features/checkout/store/order-store.ts`, `services/order.mock.ts` | API sebagai sumber data tunggal | ✅ dihapus |
| 9 | `simpanPesananTerakhir` / `bacaPesananTerakhir` | `order.service.ts` (sessionStorage `warung.pesananTerakhir`) | `GET /api/v1/pesanan/:id` publik (Lanjutan) | 🟡 tetap dipakai dari respons `POST /pesanan` |
| 10 | Validasi `checkoutSchema`, `orderPayloadSchema` | `features/checkout/schemas/` | Tetap di klien + Zod di server | 🟡 galat `GalatApi` sudah dipetakan ke UI |
| 11 | Sesi `useAuthStore` (mock, kredensial dari env) | `features/auth/store/auth-store.ts` | `POST /api/v1/auth/login` | ⏳ belum; sementara token statis `VITE_PEMILIK_TOKEN` |
| 12 | Statistik dihitung lokal | `pages/admin/AdminOverviewPage.tsx`, `AdminHistoryPage.tsx` | `GET /api/v1/rekap`, `/rekap/menu-terlaris` | 🟡 masih dihitung dari daftar API |
| 13 | `RekomendasiForm` di halaman keranjang | `features/checkout/components/RekomendasiForm.tsx`, `services/rekomendasi.service.ts` | `POST /api/v1/rekomendasi` | ⏳ menunggu endpoint backend |
| 14 | Pengeluaran belum ada | — | `POST/GET /api/v1/pengeluaran` | ⏳ milik Dhabit |

## 3. Perubahan kontrak data yang perlu disepakati

Berdasarkan kontrak §1.4, field yang **berbeda** dengan kode frontend sekarang:

| Frontend sekarang | API | Dampak |
|---|---|---|
| `MenuItem.deskripsi` | `keteranganRasa` | Kartu menu dan form admin perlu dibaca ulang. |
| tidak ada | `MenuItem.porsi` | Wajib ada di plan; tambahkan ke tipe bersama setelah disepakati Arya + DS/AI. |
| `CartItem.itemId` | `menuId` | Sudah dipetakan di `kirimPesanan` menjadi `ItemPermintaan.menuId`. |
| `nomorMeja` wajib | `nomorMeja` opsional (`null`) | Tampilan sudah mendukung "Tanpa meja"; tipe payload bisa dilonggarkan saat swap. |

> `src/types/menu.ts` dan `src/types/cart.ts` adalah kontrak bersama — **jangan diubah tanpa koordinasi Lead**.

## 4. Format galat API

```jsonc
{
  "galat": {
    "kode": "MASUKAN_TIDAK_SAH",
    "pesan": "Ada isian yang belum benar.",
    "rincian": [{ "field": "items.0.jumlah", "pesan": "Jumlah minimal 1." }]
  }
}
```

Kode yang perlu ditangani UI: `MASUKAN_TIDAK_SAH`, `MENU_HABIS`, `HARGA_BERUBAH`,
`TANPA_HAK`, `TIDAK_DITEMUKAN`, `KONFLIK`, `SERVER`.
`HARGA_BERUBAH` perlu pesan khusus: harga di keranjang boleh diperbarui dari `rincian` sebelum kirim ulang.

## 5. Urutan swap yang disarankan

1. ✅ Pasang API client (base URL dari env, bukan hardcode) + pembacaan `galat` (`src/services/api.ts`).
2. ✅ Swap `kirimPesanan`, `ubahStatusPesanan`, `ubahPembayaranPesanan` — tanda tangan tetap.
3. ✅ Swap `useDaftarPesanan` / `usePesanan` ke `GET /pesanan` + TanStack Query, hapus store persist.
4. ✅ Swap katalog menu ke `GET /menu` + CRUD pemilik (`POST/PATCH/DELETE /menu`).
5. ⏳ Swap auth ke `POST /auth/login` + token (sementara `VITE_PEMILIK_TOKEN`).
6. ⏳ Rekap & pengeluaran, lalu rekomendasi.

## 6. Yang sudah siap di frontend

- `OrderPayload` memakai `idPermintaan` dan `items: { menuId, jumlah }` sesuai kontrak §4.3.
- `POST /pesanan` dipanggil lewat `src/services/api.ts`; galat `{ galat }` dipetakan ke `GalatApi`.
- Katalog pembeli dan halaman Kelola Menu memakai `GET /menu`; CRUD memakai `POST/PATCH/DELETE /menu`.
- Daftar & detail pesanan admin memakai TanStack Query (`GET /pesanan`, `GET /pesanan/:id`).
- `orderPayloadSchema` (Zod) menolak keranjang kosong, `jumlah` bukan bulat, serta di luar 1–50.
- Aturan transisi status dan pembayaran divalidasi server (409 KONFLIK ditampilkan di UI).
- Semua pemanggilan data lewat hook/service, bukan fetch di komponen.

## 7. Masih perlu koordinasi

- `src/services/` dan `.env.example` milik Lead — koordinasikan sebelum mengubah lebih lanjut.
- Login masih mock (`useAuthStore`); swap ke `POST /auth/login` butuh persetujuan Lead.
- Daftar final `mood` dari tim AI sebelum form rekomendasi dibuat (penamaan disetujui Rifqi, 6 Des).
- Bila rekomendasi ingin dipindah ke halaman tersendiri, rute baru di `src/routes/` perlu koordinasi dengan Lead.
- URL backend produksi dan mekanisme token untuk endpoint pemilik (sekarang token statis `VITE_PEMILIK_TOKEN`).
