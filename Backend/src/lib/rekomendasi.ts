/**
 * Titik tunggal konfigurasi rekomendasi.
 *
 * K9 (hambatan terbuka): daftar `suasanaHati` final ditetapkan tim AI
 * (Rifki & Wildan). SELAMA DAFTAR INI KOSONG, endpoint rekomendasi selalu
 * membalas `AI_TIDAK_TERSEDIA` dan tidak memanggil layanan AI.
 *
 * Saat K9 turun: isi daftar + label di sini — satu-satunya berkas yang perlu
 * diubah untuk mengaktifkan rekomendasi; sisanya (validasi, pemeriksaan ulang,
 * riwayat, fallback) sudah berjalan.
 */

/** Daftar final suasana hati — KOSONG sampai K9 turun. Contoh nanti: ['senang','sedang','capek','sedih','stres'].
 *  Array mutable: pengujian boleh mengisinya sementara untuk mensimulasikan kondisi pasca-K9. */
export const DAFTAR_SUASANA_HATI: string[] = []

/** Label tampilan per nilai suasana hati (untuk `alasan`). */
export const LABEL_SUASANA_HATI: Readonly<Record<string, string>> = {}

/** Benar bila daftar final sudah ditetapkan tim AI. */
export function suasanaHatiFinalTersedia(): boolean {
  return DAFTAR_SUASANA_HATI.length > 0
}
