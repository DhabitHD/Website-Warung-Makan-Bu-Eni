import type { KodeAlasanRekomendasi, SuasanaHati } from '../types'

/**
 * Daftar suasana hati sementara diambil dari contoh kontrak §9.
 * Tim AI akan menetapkan daftar final; cukup ganti konstanta ini bila sudah ada.
 */
export const SUASANA_HATI = ['senang', 'sedang', 'capek', 'sedih'] as const satisfies readonly SuasanaHati[]

const LABEL_SUASANA: Record<SuasanaHati, string> = {
  senang: 'Senang',
  sedang: 'Sedang',
  capek: 'Capek',
  sedih: 'Sedih',
}

const LABEL_PEDAS = ['Tidak pedas', 'Pedas sedang', 'Sangat pedas'] as const

/** Pesan yang tampil bila rekomendasi tidak menghasilkan kombinasi. */
const PESAN_GAGAL: Record<KodeAlasanRekomendasi, string> = {
  AI_TIDAK_TERSEDIA: 'Rekomendasi sedang tidak tersedia. Silakan pilih menu sendiri.',
  ANGGARAN_TERLALU_RENDAH: 'Anggaran Anda terlalu kecil untuk satu porsi. Coba naikkan anggaran.',
  MENU_TIDAK_CUKUP: 'Menu yang tersedia sedang terbatas. Silakan pilih menu sendiri.',
}

export function labelSuasanaHati(nilai: SuasanaHati): string {
  return LABEL_SUASANA[nilai]
}

export function labelTingkatPedas(nilai: number): string {
  return LABEL_PEDAS[nilai] ?? 'Pedas sedang'
}

export function pesanKodeAlasan(kode: KodeAlasanRekomendasi): string {
  return PESAN_GAGAL[kode]
}
