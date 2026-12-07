import type { KodeAlasanRekomendasi, Mood } from '../types'

/**
 * Daftar mood kandidat dari dataset v4 (biasa/senang/capek/sedih/stres)
 * dengan label dari config/kebijakan_mood.csv. Final menunggu K9/revisi dataset.
 */
export const MOOD = ['biasa', 'senang', 'capek', 'sedih', 'stres'] as const satisfies readonly Mood[]

const LABEL_MOOD: Record<Mood, string> = {
  biasa: 'Biasa aja',
  senang: 'Senang',
  capek: 'Capek',
  sedih: 'Sedih',
  stres: 'Stres',
}

const LABEL_PEDAS = ['Tidak pedas', 'Pedas sedang', 'Sangat pedas'] as const

/** Pesan yang tampil bila rekomendasi tidak menghasilkan kombinasi. */
const PESAN_GAGAL: Record<KodeAlasanRekomendasi, string> = {
  AI_TIDAK_TERSEDIA: 'Rekomendasi sedang tidak tersedia. Silakan pilih menu sendiri.',
  ANGGARAN_TERLALU_RENDAH: 'Anggaran Anda terlalu kecil untuk satu porsi. Coba naikkan anggaran.',
  MENU_TIDAK_CUKUP: 'Menu yang tersedia sedang terbatas. Silakan pilih menu sendiri.',
}

export function labelMood(nilai: Mood): string {
  return LABEL_MOOD[nilai]
}

export function labelTingkatPedas(nilai: number): string {
  return LABEL_PEDAS[nilai] ?? 'Pedas sedang'
}

export function pesanKodeAlasan(kode: KodeAlasanRekomendasi): string {
  return PESAN_GAGAL[kode]
}
