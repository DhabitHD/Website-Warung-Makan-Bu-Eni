# Layanan Rekomendasi AI (Warung Makan Bu Eni)

Layanan HTTP berbasis FastAPI untuk memilih kombinasi paket makan (1 lauk dan 1 sayur) berdasarkan suasana hati (`mood`), batas tingkat pedas (`tingkat_pedas`), anggaran (`anggaran`), serta daftar menu yang sedang tersedia dari Backend.

## Arsitektur ML dan LLM

Layanan ini menggabungkan tiga lapis:

1. **Filter keras (aturan wajib):** seluruh kandidat kombinasi wajib memenuhi `total_harga <= anggaran` dan `pedas_kombinasi <= tingkat_pedas` sebelum diberi skor.
2. **Scoring Machine Learning (`model/model.joblib`):** memakai pipeline `RandomForestRegressor` (scikit-learn) dari dataset v4 untuk memprediksi skor relevansi tiap kombinasi kandidat. Mode scoring dapat dialihkan ke aturan murni lewat `AI_MODE_SKOR=aturan`.
3. **Alasan berbasis LLM (Gemini API, opsional dengan fallback otomatis):** bila `GEMINI_API_KEY` diisi, layanan memanggil Gemini REST API untuk menyusun kalimat `alasan` yang ramah dalam bahasa Indonesia berdasarkan paket terpilih. Jika `GEMINI_API_KEY` kosong, timeout, atau galat, layanan otomatis kembali ke template deterministik tanpa menggagalkan permintaan.

Nilai `sumber_model` yang dikembalikan:
- `"llm"`: kombinasi dipilih model ML (atau aturan) dan kalimat `alasan` dihasilkan oleh Gemini API.
- `"fine-tune"`: kombinasi dipilih model ML (`model.joblib`) dengan kalimat `alasan` dari template (misalnya saat `GEMINI_API_KEY` kosong atau fallback).
- `"aturan"`: berjalan dalam mode `AI_MODE_SKOR=aturan` tanpa LLM.

## Cara Menjalankan dan Menguji

Prasyarat: **Python 3.11 atau lebih baru** (`fastapi`, `uvicorn`, `numpy`, `pandas`, dan `scikit-learn` mensyaratkan Python 3.11+). Jalankan seluruh perintah dari folder `AI/`.

```bash
cd AI
python3 -m venv .venv
source .venv/bin/activate       # Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
```

Untuk pemasangan runtime saja (tanpa pengujian):

```bash
pip install -r requirements.txt
```

Menjalankan server lokal (ML aktif; bila `GEMINI_API_KEY` ada di `AI/.env` atau environment, LLM otomatis aktif):

```bash
uvicorn app.main:app --port 8000
```

Menjalankan dengan Gemini API langsung lewat environment:

```bash
GEMINI_API_KEY=<kunci-dari-ai-studio> uvicorn app.main:app --port 8000
```

Menjalankan dengan pemilihan acak bebas (tanpa seed tetap):

```bash
AI_ACAK_TETAP=0 uvicorn app.main:app --port 8000
```

Menjalankan pengujian:

```bash
pytest
```

## Variabel Lingkungan

Lihat contoh pada `.env.example`. Server juga otomatis membaca berkas `AI/.env` bila ada (tidak menimpa variabel lingkungan shell yang sudah diset).

| Variabel | Bawaan | Keterangan |
|---|---|---|
| `AI_API_KEY` | kosong | Jika terisi, `POST /rekomendasi` mewajibkan header `Authorization: Bearer <kunci>` (perbandingan aman dengan `secrets.compare_digest`). Jika kosong, endpoint berjalan tanpa autentikasi untuk penggunaan lokal. Kunci tidak pernah dicatat ke log. |
| `AI_ACAK_TETAP` | `1` | Bernilai `1` untuk seed acak deterministik dari input (`mood\|tingkat_pedas\|anggaran`). Bernilai `0` untuk pemilihan acak tanpa seed tetap. |
| `AI_MODE_SKOR` | `model` | `model` memakai `RandomForestRegressor` (`model/model.joblib`); `aturan` memakai rumus aturan langsung. |
| `GEMINI_API_KEY` | kosong | Kunci Gemini Developer API (bisa dibuat gratis di Google AI Studio). Dikirim lewat header `x-goog-api-key`, tidak pernah ditaruh di URL atau log. Jika kosong, otomatis memakai template. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Nama model Gemini untuk menyusun kalimat `alasan`. |
| `GEMINI_TIMEOUT_DETIK` | `5.0` | Batas waktu tunggu panggilan Gemini dalam detik (di bawah batas 8 detik milik Backend agar fallback tetap cepat). |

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

Contoh balasan berhasil (`200`, hingga 3 kombinasi unik; field `items`, `sumber_model`, dan `alasan` di level atas tetap dipertahankan sebagai cerminan paket pertama demi kompatibilitas):

```json
{
  "items": [
    {"menu_id": "L05", "jumlah": 1},
    {"menu_id": "S06", "jumlah": 1}
  ],
  "sumber_model": "fine-tune",
  "alasan": "Cocok untuk suasana capek: sayurnya berkuah. Pedasnya tidak melebihi pilihanmu dan total Rp14.500 masih dalam anggaran.",
  "rekomendasi": [
    {
      "items": [
        {"menu_id": "L05", "jumlah": 1},
        {"menu_id": "S06", "jumlah": 1}
      ],
      "sumber_model": "fine-tune",
      "alasan": "Cocok untuk suasana capek: sayurnya berkuah. Pedasnya tidak melebihi pilihanmu dan total Rp14.500 masih dalam anggaran."
    }
  ]
}
```

Contoh balasan saat tidak ada kandidat yang memenuhi anggaran atau batas pedas (`200`):

```json
{
  "items": [],
  "sumber_model": "fine-tune",
  "alasan": "Tidak ada kombinasi yang sesuai dengan pilihan.",
  "rekomendasi": []
}
```

### `POST /chat`

Endpoint chatbot hybrid (parser lokal untuk mengekstrak `mood`, `tingkat_pedas`, dan `anggaran` dari pesan bebas -> mesin ML `RandomForestRegressor` memilih hingga 3 paket -> 1 panggilan Gemini LLM untuk menyusun balasan ramah, otomatis fallback ke template jika gagal).

Contoh permintaan:

```json
{
  "pesan": "saya lagi sedih dan saya ingin makan yang tidak pedas, enaknya makan apa yaa",
  "menu_tersedia": [
    {"id": "L06", "nama": "Ayam Bacem", "kategori": "lauk", "harga": 12000},
    {"id": "S07", "nama": "Sop Bening", "kategori": "sayur", "harga": 5000}
  ]
}
```

## Pemecah Seri (Tie-Breaker)

Model ML dilatih dari skor kebijakan dataset v4 yang memakai atribut rasa dan bentuk biner (0 atau 1), sehingga banyak skenario memiliki beberapa kombinasi dengan skor tertinggi yang sama.

Pemilihan di antara kombinasi dengan skor sama dilakukan acak berbobot harga (`(total_harga / total_tertinggi_seri)^4`), sehingga paket yang lebih mendekati anggaran mendapat peluang lebih besar (misalnya anggaran Rp30.000 tidak sering jatuh ke paket Rp6.500) tanpa mengubah skor model dan tetap bervariasi. Secara bawaan seed diturunkan dari input sehingga input yang sama menghasilkan paket yang sama.

## Asal Data dan Model

Berkas di `data/` dan `model/model.joblib` disalin langsung dari dataset v4 (`atribut_menu.csv`, `kebijakan_mood.csv`, `settings.json`, `model/model.joblib`). Atribut menu pada `data/atribut_menu.csv` adalah anotasi awal tim yang belum diverifikasi ke warung, bukan fakta masakan. Model `RandomForestRegressor` meniru skor kebijakan awal produk dan tidak memuat klaim perbaikan suasana hati atau kesehatan.

## Catatan integrasi dengan Backend

1. `Backend/src/lib/rekomendasi.ts`: `DAFTAR_MOOD` masih kosong (K9) untuk `POST /api/v1/rekomendasi`. Untuk uji manual form rekomendasi di `/cart`, isi sementara dengan `['biasa','capek','sedih','senang','stres']` dan kembalikan dengan `git checkout -- Backend/src/lib/rekomendasi.ts` sebelum commit apa pun. Endpoint chatbot `POST /api/v1/chat` langsung berjalan tanpa perlu mengubah `DAFTAR_MOOD`.
2. `Backend/.env` (tidak ikut repo): set `AI_BASE_URL=http://localhost:8000` (dan `AI_API_KEY` bila diaktifkan).
3. Nilai `sumber_model` bawaan pada fase ML/LLM adalah `"fine-tune"` (ML + template) atau `"llm"` (ML + Gemini), sehingga langsung cocok dengan batas `CHECK (sumber_model IN ('fine-tune', 'llm', 'gagal'))` pada tabel `riwayat_rekomendasi` di PostgreSQL.
4. Contoh rekomendasi di `KONTRAK-API.md` memakai mood `"sedang"`, dataset memakai `"biasa"`. Perlu disamakan.
5. `AI/.env` tidak ikut ke repo. Jika `GEMINI_API_KEY` belum diisi di lokal, seluruh fitur (ML `RandomForestRegressor`, 3 kombinasi, dan chatbot) tetap berjalan normal memakai template fallback (`sumber_model: "fine-tune"`). Untuk mengaktifkan kalimat Gemini LLM, buat API key gratis di Google AI Studio lalu simpan di `AI/.env` mengikuti `.env.example`.
