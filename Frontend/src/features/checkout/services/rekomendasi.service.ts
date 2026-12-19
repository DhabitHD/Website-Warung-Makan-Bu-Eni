import { mintaPenuh } from '@/services/api'
import type { RekomendasiPayload, TanggapanRekomendasi } from '../types'

/**
 * Minta kombinasi menu ke backend — `POST /api/v1/rekomendasi` (KONTRAK-API §6).
 *
 * Server memeriksa ulang harga dari PostgreSQL, ketersediaan menu, batas pedas,
 * dan anggaran sebelum balasan dikirim. `data: null` **bukan galat**: selama
 * daftar `mood` final belum aktif (K9) endpoint membalas `200` dengan
 * `kodeAlasan: 'AI_TIDAK_TERSEDIA'`, dan pembeli tetap dapat memesan manual
 * (mitigasi R2). Setiap percobaan dicatat ke `riwayat_rekomendasi` oleh server.
 */
export async function mintaRekomendasi(
  payload: RekomendasiPayload,
): Promise<TanggapanRekomendasi> {
  return mintaPenuh<TanggapanRekomendasi>('/rekomendasi', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}
