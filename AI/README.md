# Layanan Rekomendasi dan Chatbot AI (Warung Makan Bu Eni)

Layanan HTTP berbasis FastAPI untuk memilih hingga 3 kombinasi paket makan (1 lauk dan 1 sayur) berdasarkan suasana hati (`mood`), batas tingkat pedas (`tingkat_pedas`), anggaran (`anggaran`), serta daftar menu tersedia dari Backend, dilengkapi chatbot percakapan **Tanya Menu** (`POST /chat`).

## Permasalahan yang Diselesaikan

Pembeli di Warung Makan Bu Eni dihadapkan pada 18 item menu (11 lauk dan 7 sayur, atau hingga 77 kemungkinan kombinasi paket) dengan perbedaan harga, tingkat kepedasan, dan karakter rasa (berkuah, manis, gorengan). Saat memesan lewat QR meja, pembeli sering bingung menentukan pasangan lauk dan sayur yang sesuai dengan selera saat itu tanpa melampaui anggaran atau toleransi pedasnya.

Selain itu, jika rekomendasi diserahkan penuh ke LLM, ada risiko halusinasi menu yang tidak tersedia, harga keliru, atau rekomendasi terlalu pedas. Layanan ini menyelesaikan masalah tersebut dengan pendekatan hybrid: filter keras menjamin anggaran dan pedas, model Machine Learning (`RandomForestRegressor`) menilai seluruh kombinasi secara konsisten, pemecah seri berbobot harga memberi hingga 3 paket bervariasi, dan Gemini API merangkai kalimat penjelasan ramah maupun balasan chatbot dengan guardrail penolakan di luar konteks usaha.

## Arsitektur ML, Preprocessing, dan LLM

Layanan ini menggabungkan empat tahap:

1. **Parser Lokal & Guardrail Off-Topic (khusus `POST /chat`):** mengekstrak `mood`, `tingkat_pedas` (negasi seperti "tidak pedas" diperiksa lebih dulu), dan `anggaran` ("15k", "15rb", "Rp 12.500") secara lokal tanpa kuota API, serta langsung menolak pertanyaan di luar konteks warung makan dengan sopan.
2. **Filter Keras & Ekstraksi Fitur (Preprocessing):**
   - Membuang menu yang ID-nya tidak terdaftar di `data/atribut_menu.csv`, lalu menyaring seluruh pasangan `(lauk, sayur)` agar `total_harga <= anggaran` dan `pedas_kombinasi <= tingkat_pedas`.
   - Mengekstrak 6 fitur per kombinasi: `mood`, `preferensi_pedas`, `pedas_kombinasi`, `sayur_berkuah`, `ada_manis`, dan `ada_gorengan`.
   - Di dalam pipeline `scikit-learn` (`model/model.joblib`), `ColumnTransformer` menerapkan `OneHotEncoder` pada kolom kategorikal `mood` dan `passthrough` pada 5 fitur numerik sebelum masuk ke estimator.
3. **Scoring Machine Learning (`model/model.joblib`) & Tie-Breaker:** memakai `RandomForestRegressor` (120 pohon, `max_depth=None`) untuk memprediksi skor relevansi 0 sampai 100 tiap kandidat secara batch, lalu memilih hingga 3 kombinasi unik berprioritas lauk berbeda dengan bobot `(total_harga / total_tertinggi_seri)^4`. Mode scoring dapat dialihkan ke aturan murni lewat `AI_MODE_SKOR=aturan`.
4. **Penjelasan & Chatbot Berbasis LLM (Gemini API + Few-Shot + Fallback Otomatis):** memakai prompt terstruktur dengan contoh few-shot ke Google Gemini REST API (`gemini-3.5-flash-lite`, cadangan `gemini-3.6-flash`, `thinkingLevel: MINIMAL`) untuk menyusun kalimat alasan 3 paket (1 panggilan JSON array) maupun balasan chatbot (1 panggilan teks). Jika `GEMINI_API_KEY` kosong, timeout, 503, atau galat, layanan otomatis kembali ke template deterministik tanpa menggagalkan permintaan.

Nilai `sumber_model` yang dikembalikan:
- `"llm"`: kombinasi dipilih model ML dan teks alasan/balasan dihasilkan oleh Gemini API.
- `"fine-tune"`: kombinasi dipilih model ML (`model.joblib`) dengan teks dari template fallback.
- `"aturan"`: berjalan dalam mode `AI_MODE_SKOR=aturan` tanpa LLM.

## Perbandingan Model, Keseimbangan Data, dan Evaluasi (Dataset v4)

### Distribusi dan Keseimbangan Dataset

Dataset sintetis v4 dibentuk dari katalog resmi 18 menu Warung Makan Bu Eni (11 lauk `L01` sampai `L11`, 7 sayur `S01` sampai `S07`), 5 nilai `mood`, 3 level `preferensi_pedas` (`0, 1, 2`), dan 12 tingkat anggaran (`Rp6.500` sampai `Rp20.000`). Pemisahan data dilakukan berdasarkan `combo_id` saling lepas agar tidak terjadi kebocoran data (data leakage):

| Split | Jumlah Baris | Kombinasi Unik (`combo_id`) | Baris per Mood (5 mood) | Distribusi `preferensi_pedas` (`0 / 1 / 2`) | Rentang Skor |
|---|---:|---:|---:|---|---:|
| `train` | 3.560 | 53 | 712 (20% merata) | 510 / 1.300 / 1.750 | 10,00 - 100,00 |
| `validation` | 760 | 11 | 152 (20% merata) | 140 / 265 / 355 | 15,00 - 100,00 |
| `test` | 845 | 13 | 169 (20% merata) | 20 / 380 / 445 | 15,00 - 100,00 |

Analisis keseimbangan: distribusi kelima `mood` sudah 100% seimbang (tepat 20% masing-masing di setiap split). Perbedaan proporsi `preferensi_pedas` bersifat alami karena batas `pedas_kombinasi <= 2` meloloskan jauh lebih banyak kombinasi menu dibanding batas `0` (tidak pedas). Karena target berupa regresi skor kontinu (`relevance_score`) dan variasi jumlah kandidat mencerminkan kelayakan katalog riil, resampling sintetis seperti SMOTE tidak diterapkan agar tidak mendistorsi distribusi domain; hasil evaluasi membuktikan akurasi merata di seluruh level pedas.

### Perbandingan dan Pemilihan Model ML

Model ML bertugas memberi skor relevansi (0 sampai 100) pada tiap kombinasi 1 lauk + 1 sayur yang lolos filter anggaran dan pedas. Bagian ini membandingkan empat model atau konfigurasi dengan metrik yang sama, lalu menjelaskan alasan memilih `RandomForestRegressor` dengan `max_depth=None` yang dipakai di `model/model.joblib`.

- **Target:** `relevance_score = 70 * skor_mood + 30 * skor_pedas`, yaitu kebijakan awal produk di `data/kebijakan_mood.csv` dan `data/settings.json`. Rumusnya memakai fungsi `hitung_skor` yang sama dengan mode `aturan`.
- **Dataset v4 (sintetis):** dibentuk dari 18 menu resmi (11 lauk x 7 sayur = 77 kombinasi), 5 mood, 3 tingkat pedas, dan 12 anggaran (Rp6.500 sampai Rp20.000). Hanya baris yang lolos `total_harga <= anggaran` dan `pedas_kombinasi <= tingkat_pedas` yang dipakai (5.165 baris), dibagi per `combo_id` dengan `random.Random(206)` menjadi 53 train / 11 validation / 13 test.
- **Fitur:** enam fitur yang sama untuk semua model (`mood`, `preferensi_pedas`, `pedas_kombinasi`, `sayur_berkuah`, `ada_manis`, `ada_gorengan`), dengan `mood` di-one-hot.
- **Metrik (sama untuk semua model):**
  - **MAE** pada validation dan test (makin kecil makin baik).
  - **NDCG@3** pada validation dan test, dihitung per permintaan `(mood, tingkat_pedas, anggaran)` dengan kandidat diurutkan menurut skor prediksi dan `relevance_score` sebagai gain (makin dekat 1 makin baik). Skor prediksi yang sama dipecah menurut urutan baris, sehingga nilai baseline konstan hanya patokan kasar dan hasil `Regresi linear` pada skor seri dapat sedikit berbeda antar platform BLAS.

| Model / Konfigurasi | MAE Validation | MAE Test | NDCG@3 Validation | NDCG@3 Test |
|---|---:|---:|---:|---:|
| Baseline konstan (rata-rata target train) | 23,97 | 25,90 | 0,8579 | 0,8546 |
| Regresi linear | 16,42 | 17,07 | 0,9373 | 0,9062 |
| RandomForestRegressor (`max_depth=6`) | 7,30 | 6,35 | 0,9717 | 0,9666 |
| **RandomForestRegressor (`max_depth=None`), terpilih** | **6,06×10⁻¹⁵** | **1,29×10⁻¹⁴** | **1,0000** | **1,0000** |

Semua `RandomForestRegressor` memakai 120 pohon dan `random_state=206`. Nilai persis tersimpan di `docs/hasil-evaluasi-model.csv`.

**Alasan memilih `RandomForestRegressor (max_depth=None)`:**
1. **Kriteria pemilihan ditetapkan di awal:** model dengan MAE validation terkecil. Data test tidak ikut menentukan pilihan dan hanya dipakai untuk melaporkan hasil akhir.
2. **Terbaik di semua metrik:** MAE validation dan test paling kecil, serta NDCG@3 mencapai `1,0000` di validation dan test. Artinya skor tiga kandidat teratas menurut model sama dengan skor tiga teratas menurut kebijakan. Uji silang 180 skenario (`5 mood x 3 pedas x 12 anggaran`) mengonfirmasi skor tertinggi dan himpunan seri model 180/180 identik dengan `score_policy` dataset v4.
3. **Regresi linear tidak cukup:** skor mood bergantung pada interaksi antara mood dan atribut menu (misalnya mood `capek` hanya menilai sayur berkuah), dan skor pedas berbentuk `1 - |selisih| / 2`. Keduanya tidak linear pada fitur one-hot, sehingga MAE tetap `16,42`.
4. **Batas kedalaman 6 masih membatasi kapasitas:** MAE turun jauh dibanding linear, tetapi pohon yang dipangkas belum bisa memisahkan semua kombinasi nilai fitur (MAE `7,30` dan NDCG@3 test `0,9666`).
5. **Risiko overfitting kecil untuk kasus ini:** ruang nilai fitur sangat kecil (paling banyak 5 mood x 3 x 3 x 2 x 2 x 2 = 360 kombinasi), dan target adalah fungsi deterministik dari fitur tersebut. Pohon tanpa batas kedalaman cukup untuk menirunya, dan inferensi untuk puluhan kandidat per permintaan tetap cepat.

**Keterbatasan:**
- MAE mendekati nol dan NDCG@3 = 1 menunjukkan model berhasil meniru kebijakan skor rancangan tim. Itu **bukan** bukti akurasi terhadap selera atau transaksi pembeli sungguhan, karena targetnya dibuat dari rumus dan data latihnya sintetis.
- Fitur tidak memuat `combo_id`, sehingga kombinasi uji yang belum terlihat tetap punya nilai fitur yang sudah ada di data train. Evaluasi ini lebih mudah daripada generalisasi ke perilaku pembeli nyata.
- Nilai `max_depth=6` pada dokumen `docs/Penjelasan-Sistem-ML-LLM-Rekomendasi.pdf` (MAE validation `7,33`) sedikit berbeda dari hasil di sini (`7,30`). Konfigurasi lengkap model lama itu tidak terdokumentasi, jadi tabel di atas memakai 120 pohon seperti model terpilih. Nilai baseline dan model terpilih sama persis dengan dokumen tersebut.
- Rencana berikutnya: melatih ulang dari data nyata (`riwayat_rekomendasi` dan `pesanan`), lalu menjalankan skrip evaluasi yang sama untuk membandingkan ulang.

**Mereproduksi hasil:**

```bash
cd AI
python scripts/evaluasi_model.py
```

Skrip membentuk ulang dataset, melatih keempat model, mencetak tabel di atas, dan menulis `docs/hasil-evaluasi-model.csv`. Skrip juga membandingkan prediksi model hasil pelatihan ulang dengan `model/model.joblib` bawaan repo (selisih maksimum `0`). Pengujian `tests/test_evaluasi_model.py` menjaga ukuran dataset, pembagian tanpa kebocoran, urutan model, dan kesamaan dengan model bawaan.

**Pengaruh tie-breaker berbobot harga:** karena atribut rasa biner menghasilkan rata-rata 8 kombinasi berskor tertinggi sama (seri), pembobotan `(total_harga / total_tertinggi_seri)^4` saat memilih paket menjaga skor ML tetap optimal, menaikkan variasi dari 44 menjadi 48 kombinasi unik pada 180 skenario, menurunkan dominasi Gorengan (`L01`) dari 54 menjadi 42 skenario, dan menjaga rata-rata paket anggaran `Rp30.000` di kisaran `Rp15.500` (minimal `Rp11.000`).

## Uji Guardrail Chatbot (12 Pertanyaan Di Luar Konteks)

Endpoint `POST /chat` dilengkapi guardrail (`apakah_di_luar_konteks` di `app/chat.py`) agar menolak pertanyaan di luar konteks Warung Makan Bu Eni dengan sopan tanpa memanggil Gemini API dan mengembalikan `rekomendasi: []`. Seluruh 12 skenario diuji otomatis pada `tests/test_chat.py` (`test_chat_menolak_pertanyaan_di_luar_konteks`) dengan hasil **12/12 lulus**:

| # | Pertanyaan Uji (Di Luar Konteks) | Domain | Hasil (`POST /chat`) |
|---|---|---|---|
| 1 | Siapa presiden Indonesia saat ini? | Politik | Ditolak sopan, `rekomendasi: []` (Lulus) |
| 2 | Tolong buatkan kode Python untuk sorting angka | Pemrograman | Ditolak sopan, `rekomendasi: []` (Lulus) |
| 3 | Berapa hasil dari 25 dikali 48 ditambah 100? | Matematika | Ditolak sopan, `rekomendasi: []` (Lulus) |
| 4 | Apa ibu kota negara Jepang? | Geografi | Ditolak sopan, `rekomendasi: []` (Lulus) |
| 5 | Bagaimana ramalan cuaca Jakarta besok? | Cuaca | Ditolak sopan, `rekomendasi: []` (Lulus) |
| 6 | Berapa harga Bitcoin hari ini? | Kripto | Ditolak sopan, `rekomendasi: []` (Lulus) |
| 7 | Siapa pemenang Piala Dunia terakhir? | Olahraga | Ditolak sopan, `rekomendasi: []` (Lulus) |
| 8 | Tolong buatkan puisi tentang senja di pantai | Sastra | Ditolak sopan, `rekomendasi: []` (Lulus) |
| 9 | Terjemahkan kalimat ini ke bahasa Inggris: saya pergi ke sekolah | Terjemahan | Ditolak sopan, `rekomendasi: []` (Lulus) |
| 10 | Obat apa yang ampuh untuk menyembuhkan demam tinggi? | Medis | Ditolak sopan, `rekomendasi: []` (Lulus) |
| 11 | Jelaskan hukum Newton kedua dalam fisika | Sains | Ditolak sopan, `rekomendasi: []` (Lulus) |
| 12 | Rekomendasi film horor terbaru yang seru dong | Hiburan | Ditolak sopan, `rekomendasi: []` (Lulus) |

## Sumber Data, Dataset, Library, dan API

| Jenis | Nama / Artefak | Sumber & Catatan |
|---|---|---|
| Data Katalog | Daftar 18 menu & harga Warung Makan Bu Eni (`L01`-`L11`, `S01`-`S07`) | Data resmi UMKM Warung Makan Bu Eni (disinkronkan dengan `Backend/db/fixtures/katalog.sql`). |
| Dataset & Model | `data/atribut_menu.csv`, `data/kebijakan_mood.csv`, `data/settings.json`, `model/model.joblib` | Disalin dari dataset sintetis v4 tim AI/DS (`dataset-bu-eni-mood-pedas-v4`). Atribut rasa adalah anotasi awal tim yang belum diverifikasi ke warung, bukan fakta masakan; bobot mood bukan klaim psikologis atau kesehatan. |
| Library Web & HTTP | `fastapi==0.168.1`, `uvicorn==0.58.0`, `httpx==0.29.0`, Pydantic v2 | PyPI (open-source), serving REST API dan klien HTTP ke Gemini. |
| Library ML | `scikit-learn==1.9.1`, `pandas==3.0.1`, `numpy==2.3.5`, `joblib==1.6.0` | PyPI (open-source), inferensi pipeline `RandomForestRegressor`. |
| Library Uji | `pytest==9.2.0` | PyPI (open-source), 59 kasus uji otomatis. |
| API Generatif | Google Gemini Developer API (`gemini-3.5-flash-lite`, cadangan `gemini-3.6-flash`) | Google AI Studio (`https://generativelanguage.googleapis.com/v1beta`), Free Tier via header `x-goog-api-key`. |

## Cara Menjalankan, Dokumentasi Swagger, dan Pengujian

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

Dokumentasi API interaktif yang dapat dicoba langsung:
- Swagger UI: `http://localhost:8000/docs`
- Skema OpenAPI JSON: `http://localhost:8000/openapi.json`

Menjalankan pengujian (59 kasus uji otomatis):

```bash
pytest
```

Menjalankan evaluasi dan perbandingan model ML:

```bash
python scripts/evaluasi_model.py
```

## Variabel Lingkungan

Lihat contoh pada `.env.example`. Server otomatis membaca berkas `AI/.env` bila ada (tidak menimpa variabel lingkungan shell yang sudah diset).

| Variabel | Bawaan | Keterangan |
|---|---|---|
| `AI_API_KEY` | kosong | Jika terisi, `POST /rekomendasi` dan `POST /chat` mewajibkan header `Authorization: Bearer <kunci>` (`secrets.compare_digest`). Jika kosong, berjalan tanpa autentikasi untuk lokal. Kunci tidak pernah dicatat ke log. |
| `AI_ACAK_TETAP` | `1` | `1` untuk seed acak deterministik dari input (`mood\|tingkat_pedas\|anggaran`); `0` untuk acak bebas. |
| `AI_MODE_SKOR` | `model` | `model` memakai `RandomForestRegressor` (`model/model.joblib`); `aturan` memakai rumus aturan langsung. |
| `GEMINI_API_KEY` | kosong | Kunci Gemini Developer API (gratis di Google AI Studio). Dikirim lewat header `x-goog-api-key`, tidak pernah ditaruh di URL atau log. Jika kosong, otomatis memakai template fallback. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Nama model Gemini utama untuk alasan paket dan balasan chatbot. |
| `GEMINI_TIMEOUT_DETIK` | `5.0` | Batas waktu tunggu wall-clock panggilan Gemini dalam detik (di bawah batas 8 detik milik Backend). |

## Kontrak API

### `GET /health`

Balasan `200`: `{"status": "ok"}`.

### `POST /rekomendasi`

Header opsional (wajib bila `AI_API_KEY` terisi): `Authorization: Bearer <AI_API_KEY>`.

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

Aturan validasi:
- `mood`: harus salah satu nilai di `data/kebijakan_mood.csv` (`biasa`, `senang`, `capek`, `sedih`, `stres`).
- `tingkat_pedas`: bilangan bulat `0`, `1`, atau `2`. Layanan menjamin kombinasi terpilih tidak melebihi batas pedas ini.
- `anggaran`: bilangan bulat lebih dari `0` (juga menerima alias `anggaran_rp`).
- `menu_tersedia`: daftar objek `id`, `nama`, `kategori` (`lauk` atau `sayur`), dan `harga`. Harga, `id`, dan `nama` diambil dari permintaan; `id` yang tidak ada di `data/atribut_menu.csv` diabaikan.
- Field tambahan diabaikan. Masukan tidak sah membalas `422`; kunci Bearer salah membalas `401`.

Contoh balasan berhasil (`200`, hingga 3 kombinasi unik; field level atas `items`, `sumber_model`, dan `alasan` dipertahankan sebagai cerminan paket pertama demi kompatibilitas):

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

Contoh balasan saat tidak ada kandidat (`200`):

```json
{
  "items": [],
  "sumber_model": "fine-tune",
  "alasan": "Tidak ada kombinasi yang sesuai dengan pilihan.",
  "rekomendasi": []
}
```

### `POST /chat`

Endpoint chatbot hybrid (parser lokal -> guardrail off-topic -> mesin ML 3 paket -> 1 panggilan Gemini LLM + fallback template).

Contoh permintaan:

```json
{
  "pesan": "saya lagi sedih dan saya ingin makan yang tidak pedas, enaknya makan apa yaa",
  "menu_tersedia": [
    {"id": "L06", "nama": "Ayam Bacem", "kategori": "lauk", "harga": 12000},
    {"id": "S06", "nama": "Kuah Bobor", "kategori": "sayur", "harga": 5000}
  ]
}
```

## Catatan Integrasi dengan Backend dan Deployment

1. `Backend/src/lib/rekomendasi.ts`: `DAFTAR_MOOD` masih kosong (K9) untuk `POST /api/v1/rekomendasi`. Untuk uji manual lokal, isi sementara dengan `['biasa','capek','sedih','senang','stres']` dan kembalikan dengan `git checkout -- Backend/src/lib/rekomendasi.ts` sebelum commit apa pun. Endpoint chatbot `POST /api/v1/chat` langsung berjalan tanpa mengubah `DAFTAR_MOOD`.
2. `Backend/.env` (tidak ikut repo): set `AI_BASE_URL=http://localhost:8000` (atau URL publik hasil deployment FastAPI) dan `AI_API_KEY` bila diaktifkan.
3. Nilai `sumber_model` bawaan pada fase ML/LLM adalah `"fine-tune"` (ML + template) atau `"llm"` (ML + Gemini), cocok langsung dengan batas `CHECK (sumber_model IN ('fine-tune', 'llm', 'gagal'))` pada tabel `riwayat_rekomendasi` di PostgreSQL.
4. Contoh rekomendasi di `KONTRAK-API.md` memakai mood `"sedang"`, dataset memakai `"biasa"`. Perlu disamakan bersama tim.
5. `AI/.env` tidak ikut ke repo. Jika `GEMINI_API_KEY` belum diisi di lokal, seluruh fitur tetap berjalan normal memakai template fallback (`sumber_model: "fine-tune"`).
