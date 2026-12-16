# Layanan Rekomendasi AI (Warung Makan Bu Eni)

Layanan HTTP berbasis FastAPI untuk memilih kombinasi paket makan (1 lauk dan 1 sayur) berdasarkan suasana hati (`mood`), batas tingkat pedas (`tingkat_pedas`), anggaran (`anggaran`), serta daftar menu yang sedang tersedia dari Backend.

## Status Fase Saat Ini

Fase ini hanya menjalankan mesin berbasis aturan (tanpa model ML dan tanpa LLM). Model ML untuk peringkat kombinasi dan LLM untuk menyusun kalimat alasan menyusul pada fase berikutnya.

## Cara Menjalankan dan Menguji

Prasyarat: Python 3.10 atau lebih baru. Jalankan seluruh perintah dari folder `AI/`.

```bash
cd AI
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
```

Untuk pemasangan runtime saja (tanpa pengujian):

```bash
pip install -r requirements.txt
```

Menjalankan server lokal:

```bash
uvicorn app.main:app --port 8000
```

Menjalankan server dengan pemilihan acak bebas (tanpa seed tetap):

```bash
AI_ACAK_TETAP=0 uvicorn app.main:app --port 8000
```

Menjalankan pengujian:

```bash
pytest
```

## Variabel Lingkungan

Lihat contoh pada `.env.example`.

| Variabel | Bawaan | Keterangan |
|---|---|---|
| `AI_API_KEY` | kosong | Jika terisi, `POST /rekomendasi` mewajibkan header `Authorization: Bearer <kunci>` (perbandingan aman dengan `secrets.compare_digest`). Jika kosong, endpoint berjalan tanpa autentikasi untuk penggunaan lokal. Kunci tidak pernah dicatat ke log. |
| `AI_ACAK_TETAP` | `1` | Bernilai `1` untuk seed acak deterministik dari input (`mood\|tingkat_pedas\|anggaran`). Bernilai `0` untuk pemilihan acak tanpa seed tetap. |

## Kontrak API

### `GET /health`

Balasan `200`:

```json
{
  "status": "ok"
}
```

### `POST /rekomendasi`

Header opsional (wajib bila `AI_API_KEY` terisi):

```text
Authorization: Bearer <AI_API_KEY>
```

Contoh badan permintaan:

```json
{
  "mood": "capek",
  "tingkat_pedas": 1,
  "anggaran": 15000,
  "menu_tersedia": [
    {"id": "L05", "nama": "Ayam Goreng", "kategori": "lauk", "harga": 9500},
    {"id": "S06", "nama": "Kuah Bobor", "kategori": "sayur", "harga": 5000}
  ]
}
```

Aturan validasi masukan:
- `mood`: harus salah satu nilai di `data/kebijakan_mood.csv` (`biasa`, `senang`, `capek`, `sedih`, `stres`).
- `tingkat_pedas`: bilangan bulat `0`, `1`, atau `2`. Layanan menjamin kombinasi terpilih tidak melebihi batas pedas ini.
- `anggaran`: bilangan bulat lebih dari `0` (juga menerima alias `anggaran_rp`).
- `menu_tersedia`: daftar objek berisi `id`, `nama`, `kategori` (`lauk` atau `sayur`), dan `harga`. Harga, `id`, dan `nama` diambil dari permintaan, sedangkan menu dengan `id` yang tidak terdaftar di `data/atribut_menu.csv` diabaikan.
- Field tambahan pada permintaan diabaikan. Masukan tidak sah membalas `422`.

Contoh balasan berhasil (`200`):

```json
{
  "items": [
    {"menu_id": "L05", "jumlah": 1},
    {"menu_id": "S06", "jumlah": 1}
  ],
  "sumber_model": "aturan",
  "alasan": "Cocok untuk suasana capek: sayurnya berkuah. Pedasnya tidak melebihi pilihanmu dan total Rp14.500 masih dalam anggaran."
}
```

Contoh balasan saat tidak ada kandidat yang memenuhi anggaran atau batas pedas (`200`):

```json
{
  "items": [],
  "sumber_model": "aturan",
  "alasan": "Tidak ada kombinasi yang sesuai dengan pilihan."
}
```

## Pemecah Seri (Tie-Breaker)

Skor kombinasi dihitung mengikuti `score_policy` pada dataset v4 dengan bobot dari `data/settings.json` (70 untuk mood, 30 untuk pedas). Karena atribut rasa dan bentuk bernilai biner (0 atau 1), banyak skenario memiliki beberapa kombinasi dengan skor tertinggi yang sama.

Pemilihan di antara kombinasi dengan skor sama dilakukan acak, karena aturan dataset v4 tidak membedakannya. Secara bawaan seed diturunkan dari input sehingga input yang sama menghasilkan paket yang sama.

## Asal Data

Berkas di `data/` disalin langsung dari konfigurasi dataset v4 (`atribut_menu.csv`, `kebijakan_mood.csv`, `settings.json`). Atribut menu pada `data/atribut_menu.csv` adalah anotasi awal tim yang belum diverifikasi ke warung, bukan fakta masakan. Bobot pada `data/kebijakan_mood.csv` adalah aturan awal produk dan tidak memuat klaim perbaikan suasana hati atau kesehatan.

## Catatan integrasi dengan Backend

1. `Backend/src/lib/rekomendasi.ts`: `DAFTAR_MOOD` masih kosong (K9). Untuk uji manual, isi sementara dengan `['biasa','capek','sedih','senang','stres']` dan kembalikan dengan `git checkout -- Backend/src/lib/rekomendasi.ts` sebelum commit apa pun.
2. `Backend/.env` (tidak ikut repo): set `AI_BASE_URL=http://localhost:8000` (dan `AI_API_KEY` bila diaktifkan).
3. Backend hanya menerima `sumber_model` `"fine-tune"` atau `"llm"` dan mencatat nilai lain sebagai `"llm"`, sedangkan tabel `riwayat_rekomendasi` membatasi nilainya. Layanan ini mengirim `"aturan"`. Perlu keputusan bersama Dhabit (tambah nilai lewat migrasi baru).
4. Contoh rekomendasi di `KONTRAK-API.md` memakai mood `"sedang"`, dataset memakai `"biasa"`. Perlu disamakan.
