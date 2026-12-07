/**
 * Titik tunggal konfigurasi rekomendasi.
 *
 * K9 (hambatan terbuka): daftar `mood` final ditetapkan tim AI
 * (Rifki & Wildan). SELAMA DAFTAR INI KOSONG, endpoint rekomendasi selalu
 * membalas `AI_TIDAK_TERSEDIA` dan tidak memanggil layanan AI.
 *
 * Saat K9 turun: isi daftar + label di sini — satu-satunya berkas yang perlu
 * diubah untuk mengaktifkan rekomendasi; sisanya (validasi, pemeriksaan ulang,
 * riwayat, fallback) sudah berjalan.
 */

/** Daftar final mood — KOSONG sampai K9 turun. Kandidat dataset v4: ['biasa','senang','capek','sedih','stres'].
 *  Array mutable: pengujian boleh mengisinya sementara untuk mensimulasikan kondisi pasca-K9. */
export const DAFTAR_MOOD: string[] = []

/** Label tampilan per nilai mood (untuk `alasan`). */
export const LABEL_MOOD: Readonly<Record<string, string>> = {}

/** Benar bila daftar final sudah ditetapkan tim AI. */
export function moodFinalTersedia(): boolean {
  return DAFTAR_MOOD.length > 0
}
