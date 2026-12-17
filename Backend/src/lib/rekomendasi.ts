/**
 * Titik tunggal konfigurasi rekomendasi.
 *
 * Daftar `mood` final sesuai kebijakan tim AI (`AI/data/kebijakan_mood.csv`,
 * keputusan K9).
 */

/** Daftar final mood yang diterima `POST /api/v1/rekomendasi`. */
export const DAFTAR_MOOD: string[] = ['biasa', 'senang', 'capek', 'sedih', 'stres']

/** Label tampilan per nilai mood (untuk `alasan`). */
export const LABEL_MOOD: Readonly<Record<string, string>> = {
  biasa: 'Biasa aja',
  senang: 'Senang',
  capek: 'Capek',
  sedih: 'Sedih',
  stres: 'Stres',
}

/** Benar bila daftar final sudah ditetapkan tim AI. */
export function moodFinalTersedia(): boolean {
  return DAFTAR_MOOD.length > 0
}
