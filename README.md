# Website Warung Makan Bu Eni (`A26-CS206`)

> **Capstone Project — Asah 2026 by Dicoding & GoTo**
> Pemesanan Makanan Berbasis QR Code dengan Rekomendasi Kombinasi Menu & Asisten Percakapan AI di Warung Makan Bu Eni.

---

## 1. Deskripsi Singkat Proyek

**Website Warung Makan Bu Eni** adalah aplikasi web pemesanan makanan untuk warung rumahan berbasis pemindaian **QR Code di setiap meja** (`A01`–`A10`) yang dilengkapi **sistem rekomendasi kombinasi menu berbasis Machine Learning + LLM** serta **dasbor manajemen pemilik**.

### Fitur Utama

* **Sisi Pembeli (Publik, tanpa login):**
  * **Pindai QR Meja (`/menu?table=A01`):** Nomor meja terisi otomatis dari URL QR Code.
  * **Katalog 18 Menu Resmi:** 11 lauk (`L01`–`L11`) dan 7 sayur (`S01`–`S07`) dengan pencarian, filter kategori, dan status ketersediaan real-time dari PostgreSQL.
  * **Rekomendasi Kombinasi Menu (Pop-up Awal & Tab `Rekomendasi`):** Memilih suasana hati (`biasa`, `senang`, `capek`, `sedih`, `stres`), batas tingkat pedas (`0`–`2`), dan anggaran untuk menghasilkan hingga **3 pilihan paket** (1 lauk + 1 sayur) beserta alasannya.
  * **Asisten Percakapan AI ("Tanya Menu"):** Widget chatbot mengambang yang membaca preferensi dari kalimat bebas pembeli dan merekomendasikan hingga 3 paket yang langsung bisa ditambahkan ke keranjang.
  * **Keranjang, Checkout Idempoten, & Bukti Pesanan (`/cart`, `/checkout`, `/order/:id`):** Perhitungan harga terpusat di server, nomor pesanan otomatis (`BE-0001`), dan perlindungan pengiriman ganda via UUID `idPermintaan`.
* **Sisi Pemilik / Admin (`/admin/*`, autentikasi JWT):**
  * **Dasbor & Pesanan Masuk:** Memantau dan memperbarui status pesanan (`masuk` → `diproses` → `selesai` / `batal`) serta status pembayaran (`belum` / `dibayar`) dengan validasi integritas di server & database.
  * **Manajemen Menu:** Menambah, mengubah harga/ketersediaan, dan menghapus menu.
  * **Keuangan & Analitik:** Pencatatan pengeluaran harian, rekap pemasukan/pengeluaran/laba bersih berbasis zona waktu `Asia/Jakarta`, daftar menu terlaris, dan pola jam pemesanan.

---

## 2. Aplikasi Live (Produksi)

| Layanan | Platform | URL |
|---|---|---|
| **Frontend (Web Pembeli & Admin)** | Vercel | https://wmbe-frontend.vercel.app |
| **Backend REST API (`/api/v1`)** | Vercel | https://wmbe-backend.vercel.app/api/v1 |
| **Health Check Backend + DB** | Vercel + Supabase | https://wmbe-backend.vercel.app/api/v1/health |
| **Layanan AI (ML + Gemini LLM)** | Railway | https://website-warung-makan-bu-eni-production.up.railway.app/health |
| **Lembar Cetak QR Meja (`A01`–`A10`)** | Vercel | https://wmbe-frontend.vercel.app/qr-meja/index.html |

---

## 3. Arsitektur & Struktur Repositori

```text
Website-Warung-Makan-Bu-Eni/
├── Frontend/                        # React 19 + Vite + TypeScript + Tailwind CSS
│   ├── src/                         # Halaman pembeli, admin, komponen UI, store Zustand, layanan API
│   ├── public/qr-meja/              # Generator & lembar cetak QR Code meja A01–A10
│   ├── docs/STANDARDS.md            # Standar kode, design system, dan rute frontend
│   ├── .env.example                 # Template variabel lingkungan Frontend
│   ├── package.json                 # Daftar dependensi & skrip Frontend
│   ├── tsconfig.json                # Konfigurasi TypeScript
│   ├── vite.config.ts               # Konfigurasi Vite
│   ├── vercel.json                  # Konfigurasi rewrite SPA di Vercel
│   └── README.md                    # Panduan khusus Frontend
│
├── Backend/                         # Express + TypeScript + node-postgres (pg) + Zod
│   ├── src/                         # Rute REST API /api/v1/ (menu, pesanan, rekap, auth, rekomendasi, chat)
│   ├── db/                          # Skema PostgreSQL, seed 18 menu, migrasi, dan skrip uji DB (./db/test.sh)
│   ├── test/                        # Pengujian unit (unit.test.ts) dan integrasi API (api.test.ts)
│   ├── docs/KONTRAK-API.md          # Kontrak REST API v3 (endpoint, payload, galat, chat, rekomendasi)
│   ├── docs/SKEMA-POSTGRESQL.md     # Skema basis data PostgreSQL v3
│   ├── .env.example                 # Template variabel lingkungan Backend
│   ├── package.json                 # Daftar dependensi & skrip Backend
│   ├── tsconfig.json                # Konfigurasi TypeScript
│   ├── vercel.json                  # Konfigurasi serverless Express di Vercel
│   └── README.md                    # Panduan khusus Backend
│
├── AI/                              # FastAPI + Python 3.11+ + scikit-learn + Gemini REST API
│   ├── app/                         # Server FastAPI (main.py), mesin skor (mesin.py), ML (model_ml.py), LLM (llm.py), chat (chat.py)
│   ├── data/                        # Atribut 18 menu (atribut_menu.csv), kebijakan 5 mood (kebijakan_mood.csv), settings.json
│   ├── model/model.joblib           # Model terlatih RandomForestRegressor (dataset v4, ~1,1 MB)
│   ├── docs/                        # Penjelasan-Sistem-ML-LLM-Rekomendasi.pdf
│   ├── tests/                       # 42 kasus uji pytest (API, mesin, ML/LLM, chat)
│   ├── .env.example                 # Template variabel lingkungan AI
│   ├── requirements.txt             # Daftar dependensi runtime Python
│   ├── requirements-dev.txt         # Daftar dependensi pengujian (pytest)
│   └── README.md                    # Panduan khusus layanan AI
│
└── README.md                        # Dokumentasi utama proyek (berkas ini)
```

---

## 4. Model Machine Learning & LLM

Layanan rekomendasi (`AI/`) menggabungkan tiga lapis pemrosesan:

1. **Filter Aturan Wajib (`AI/app/mesin.py`):** Menyaring kandidat kombinasi 1 lauk + 1 sayur yang memenuhi `total_harga <= anggaran` dan `pedas_kombinasi <= tingkat_pedas` dari daftar menu tersedia yang dikirim Backend.
2. **Scoring Machine Learning (`AI/app/model_ml.py`):** Menggunakan pipeline `RandomForestRegressor` (`scikit-learn`) terlatih dari dataset v4 untuk menilai relevansi setiap kombinasi terhadap 5 suasana hati (`biasa`, `senang`, `capek`, `sedih`, `stres`).
3. **Penyusunan Alasan & Chatbot (`AI/app/llm.py` & `AI/app/chat.py`):** Memanggil Gemini REST API untuk menghasilkan kalimat alasan dan balasan percakapan berbahasa Indonesia yang ramah, dengan **fallback otomatis ke template deterministik** bila `GEMINI_API_KEY` kosong atau layanan eksternal lambat/galat.

### Tautan Unduh & Cara Memuat Model ML

* **Lokasi di Repositori / ZIP:** [`AI/model/model.joblib`](AI/model/model.joblib) (~1,1 MB) — sudah disertakan langsung di dalam repositori.
* **Tautan Unduh Langsung (GitHub):**
  https://github.com/DhabitHD/Website-Warung-Makan-Bu-Eni/raw/develop/AI/model/model.joblib
* **Dokumentasi Teknis ML & LLM:** [`AI/docs/Penjelasan-Sistem-ML-LLM-Rekomendasi.pdf`](AI/docs/Penjelasan-Sistem-ML-LLM-Rekomendasi.pdf)
* **Cara Memuat (*Load*) Model:**
  * Pastikan berkas `model.joblib` berada di path `AI/model/model.joblib` dan variabel lingkungan `AI_MODE_SKOR=model` (nilai bawaan).
  * Saat server FastAPI (`uvicorn app.main:app`) dijalankan dari folder `AI/`, modul `AI/app/model_ml.py` otomatis memuat model menggunakan `joblib.load("model/model.joblib")`.
  * Untuk menguji pemuatan dan prediksi model tanpa server, jalankan `pytest tests/test_ml_llm.py` dari folder `AI/`.

---

## 5. Petunjuk Setup Environment

### Prasyarat

* **Node.js 20+** dan **npm** (untuk `Backend/` dan `Frontend/`)
* **Python 3.11+** dan **pip** (untuk `AI/`)
* **PostgreSQL 16+** (instalasi lokal atau melalui **Docker**)

### Langkah 1 — Siapkan Basis Data PostgreSQL

Jalankan PostgreSQL lokal (misalnya lewat Docker) lalu buat database `warung_bu_eni`:

```bash
docker run -d --name warung-pg-dev \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=warung_bu_eni \
  -p 5432:5432 postgres:16
```

*(Jika container sudah pernah dibuat, cukup jalankan `docker start warung-pg-dev`. Panduan rinci ada di [`Backend/db/README.md`](Backend/db/README.md).)*

### Langkah 2 — Setup Environment Layanan AI (`AI/`)

```bash
cd AI
python3 -m venv .venv

# Aktifkan virtual environment (pilih sesuai shell):
source .venv/bin/activate        # Linux/macOS (bash/zsh)
# source .venv/bin/activate.fish # Linux/macOS (fish)
# .venv\Scripts\Activate.ps1     # Windows PowerShell

pip install -r requirements-dev.txt
cp .env.example .env
```

Isi `AI/.env` (lihat [`AI/.env.example`](AI/.env.example)):

| Variabel | Bawaan | Keterangan |
|---|---|---|
| `AI_API_KEY` | *(kosong)* | Opsional di lokal; jika diisi, samakan dengan `AI_API_KEY` di `Backend/.env`. |
| `AI_ACAK_TETAP` | `1` | `1` untuk seed acak deterministik; `0` untuk acak bebas. |
| `AI_MODE_SKOR` | `model` | `model` memuat `AI/model/model.joblib`; `aturan` memakai skor aturan murni. |
| `GEMINI_API_KEY` | *(kosong)* | API key dari Google AI Studio. Jika dikosongkan, sistem otomatis memakai fallback template. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Model Gemini yang dipanggil untuk alasan & balasan chatbot. |
| `GEMINI_TIMEOUT_DETIK` | `5.0` | Batas waktu tunggu panggilan Gemini (detik). |

### Langkah 3 — Setup Environment Backend (`Backend/`)

```bash
cd Backend
npm install
cp .env.example .env
```

Buat hash kata sandi admin dan kunci acak JWT:

```bash
npm run hash:sandi -- <kata-sandi-admin-anda>
openssl rand -hex 32
```

Isi `Backend/.env` (lihat [`Backend/.env.example`](Backend/.env.example)):

| Variabel | Contoh Lokal | Keterangan |
|---|---|---|
| `PORT` | `3000` | Port server HTTP Express. |
| `CORS_ORIGIN` | `http://localhost:5173` | URL asal Frontend yang diizinkan. |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/warung_bu_eni` | Koneksi PostgreSQL lokal. |
| `PEMILIK_USERNAME` | `bu-eni` | Username login dasbor admin. |
| `PEMILIK_PASSWORD_HASH` | *(hasil `npm run hash:sandi`)* | Hash bcrypt kata sandi admin. |
| `JWT_RAHASIA` | *(hasil `openssl rand -hex 32`)* | Kunci penandatangan token JWT admin. |
| `AI_BASE_URL` | `http://127.0.0.1:8000` | Alamat server FastAPI `AI/` lokal. |
| `AI_API_KEY` | *(kosong / sama dengan `AI/.env`)* | Token Bearer ke layanan `AI/`. |
| `AI_TIMEOUT_MS` | `8000` | Batas waktu tunggu Backend ke layanan AI (ms). |

Setelah `Backend/.env` terisi, jalankan migrasi skema dan isi katalog resmi 18 menu:

```bash
npm run db:migrasi -- --katalog
```

### Langkah 4 — Setup Environment Frontend (`Frontend/`)

```bash
cd Frontend
npm install
cp .env.example .env
```

Pastikan `Frontend/.env` (lihat [`Frontend/.env.example`](Frontend/.env.example)) mengarah ke Backend lokal:

```env
VITE_API_URL=http://localhost:3000/api/v1
```

---

## 6. Cara Menjalankan Aplikasi (Lokal)

Pastikan PostgreSQL lokal sudah berjalan, lalu buka **3 terminal terpisah** untuk menjalankan ketiga layanan:

1. **Terminal 1 — Layanan AI (`http://127.0.0.1:8000`):**
   ```bash
   cd AI
   source .venv/bin/activate   # atau activate.fish / Activate.ps1
   uvicorn app.main:app --port 8000
   ```
   Verifikasi: buka `http://127.0.0.1:8000/health` → `{"status":"ok"}`.

2. **Terminal 2 — Backend REST API (`http://localhost:3000/api/v1`):**
   ```bash
   cd Backend
   npm run dev
   ```
   Verifikasi: buka `http://localhost:3000/api/v1/health` → `{"status":"ok","database":"ok"}`.

3. **Terminal 3 — Frontend Web (`http://localhost:5173`):**
   ```bash
   cd Frontend
   npm run dev
   ```

### Halaman yang Dapat Diakses

* **Halaman Pembeli (simulasi scan QR Meja A01):** `http://localhost:5173/menu?table=A01`
  * Pop-up **Rekomendasi** muncul otomatis saat awal masuk.
  * Tab **Rekomendasi** tersedia pada bar filter kategori menu.
  * Widget chatbot **Tanya Menu** tersedia di pojok kanan bawah.
* **Halaman Login & Dasbor Pemilik:** `http://localhost:5173/admin/login`

---

## 7. Pengujian Otomatis

> **Penting:** Seluruh pengujian otomatis harus dijalankan terhadap **database lokal**, bukan database produksi.

```bash
# 1. Pengujian Layanan AI (42 kasus uji: API, mesin rekomendasi, ML/LLM, chatbot)
cd AI
source .venv/bin/activate
pytest

# 2. Pengujian Skema DB, Unit, dan Integrasi API Backend
cd ../Backend
./db/test.sh          # 47 kasus uji constraint skema PostgreSQL & zona waktu WIB
npm run typecheck     # Pemeriksaan tipe TypeScript
npm run uji:unit      # 7 kasus uji unit
npm run uji:api       # 50+ kasus uji integrasi REST API (termasuk /rekomendasi & /chat)

# 3. Pemeriksaan Tipe, Build, dan Lint Frontend
cd ../Frontend
npm run build         # tsc -b && vite build
npm run lint          # oxlint
```

---

## 8. Deployment Produksi

Aplikasi di-deploy menggunakan arsitektur terpisah:

* **Database:** **Supabase PostgreSQL** (region Singapore).
* **Layanan AI (`AI/`):** **Railway** (`Root Directory: AI`, `Build Command: pip install -r requirements.txt`, `Start Command: uvicorn app.main:app --host 0.0.0.0 --port $PORT`, `Healthcheck Path: /health`).
* **Backend (`Backend/`) & Frontend (`Frontend/`):** **Vercel** (2 proyek terpisah):
  ```bash
  cd Backend  && npx vercel --prod --yes
  cd Frontend && npx vercel --prod --yes
  ```
* Pastikan seluruh variabel lingkungan produksi (`DATABASE_URL`, `CORS_ORIGIN`, `PEMILIK_USERNAME`, `PEMILIK_PASSWORD_HASH`, `JWT_RAHASIA`, `AI_BASE_URL`, `AI_API_KEY`, `AI_TIMEOUT_MS` di Vercel Backend; `VITE_API_URL` di Vercel Frontend; serta `GEMINI_API_KEY`, `AI_API_KEY`, `AI_MODE_SKOR` di Railway) sudah diisi melalui dashboard masing-masing platform tanpa menyimpan kredensial di repositori.

---

## 9. Dokumentasi Terkait

* [`Backend/docs/KONTRAK-API.md`](Backend/docs/KONTRAK-API.md) — Spesifikasi kontrak REST API v3 (`/menu`, `/pesanan`, `/pengeluaran`, `/rekap`, `/rekomendasi`, `/chat`, `/auth/login`).
* [`Backend/docs/SKEMA-POSTGRESQL.md`](Backend/docs/SKEMA-POSTGRESQL.md) — Skema tabel, constraint, dan indeks PostgreSQL v3.
* [`Frontend/docs/STANDARDS.md`](Frontend/docs/STANDARDS.md) — Standar kode, komponen UI, dan peta rute Frontend.
* [`AI/README.md`](AI/README.md) — Detail kontrak, konfigurasi, dan cara uji layanan FastAPI AI.
* [`AI/docs/Penjelasan-Sistem-ML-LLM-Rekomendasi.pdf`](AI/docs/Penjelasan-Sistem-ML-LLM-Rekomendasi.pdf) — Penjelasan arsitektur model ML dan LLM.
* [`Backend/README.md`](Backend/README.md) & [`Frontend/README.md`](Frontend/README.md) — Panduan teknis per modul.

---

## 10. Tim Pengembang (`A26-CS206`)

| Peran | Anggota | Fokus Pekerjaan |
|---|---|---|
| **Full-Stack (FS)** | Dhabit Hadi Dwitama, Arya Bagus Adipranata | Arsitektur web, REST API Express + PostgreSQL, katalog & checkout QR, dasbor admin, integrasi AI & deployment |
| **Data Science (DS)** | Mohammad Thalib Agus Saputra *(Ketua Tim)*, Galih Rasyid Maulana | Pengolahan dataset menu, kamus data, analitik keuangan & pola penjualan, dukungan dasbor |
| **AI Engineering (AE)** | Rifki Zakaria Yahya, Wildan Rifqi Prambudi | Model Machine Learning (`RandomForestRegressor`), layanan FastAPI, integrasi Gemini LLM & chatbot Tanya Menu |
