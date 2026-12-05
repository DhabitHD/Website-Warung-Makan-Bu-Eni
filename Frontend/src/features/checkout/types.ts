import type { KategoriMenu } from '@/types/menu'

/** Status pesanan sesuai kontrak API `/api/v1/pesanan`. */
export type StatusPesanan = 'masuk' | 'diproses' | 'selesai' | 'batal'

/** Status pembayaran pesanan. Pemasukan hanya dihitung dari `dibayar`. */
export type StatusPembayaran = 'belum' | 'dibayar'

/** Item pesanan yang sudah disalin dari menu saat pesanan dibuat. */
export interface ItemPesanan {
  menuId: string
  nama: string
  harga: number
  jumlah: number
  subtotal: number
}

/** Item yang dikirim klien — server yang menentukan nama, harga, dan subtotal. */
export interface ItemPermintaan {
  menuId: string
  jumlah: number
}

/** Data yang dikirim ke API pesanan (Tahap 4). */
export interface OrderPayload {
  /** UUID dari klien untuk mencegah pesanan ganda saat retry. */
  idPermintaan: string
  nama: string
  nomorMeja: string
  catatan?: string
  items: ItemPermintaan[]
}

/** Pesanan lengkap seperti yang dikembalikan API pemilik. */
export interface OrderResult {
  id: string
  /**
   * Hanya dikirim klien saat `POST /pesanan` (idempotensi). Respons API tidak
   * memuatnya, jadi opsional di data yang ditampilkan.
   */
  idPermintaan?: string
  nama: string
  nomorMeja: string
  catatan?: string
  items: ItemPesanan[]
  totalHarga: number
  status: StatusPesanan
  pembayaran: StatusPembayaran
  dibuatPada: string
  dibayarPada: string | null
}

/** Nilai `suasanaHati` yang dikirim ke `POST /api/v1/rekomendasi`. */
export type SuasanaHati = 'senang' | 'sedang' | 'capek' | 'sedih'

/** Permintaan rekomendasi kombinasi menu (kontrak §6.1). */
export interface RekomendasiPayload {
  nomorMeja?: string
  suasanaHati: SuasanaHati
  tingkatPedas: 0 | 1 | 2
  anggaran: number
}

/** Satu menu dalam hasil rekomendasi — harga sudah dicek ulang server. */
export interface ItemRekomendasi {
  menuId: string
  nama: string
  harga: number
  kategori: KategoriMenu
}

/** Alasan hasil kosong sesuai kontrak §6.1. */
export type KodeAlasanRekomendasi =
  | 'AI_TIDAK_TERSEDIA'
  | 'ANGGARAN_TERLALU_RENDAH'
  | 'MENU_TIDAK_CUKUP'

export interface HasilRekomendasi {
  riwayatId: number
  items: ItemRekomendasi[]
  totalHarga: number
  alasan: string
  sumberModel: 'fine-tune' | 'llm' | 'gagal'
}

/**
 * Respons `POST /rekomendasi`. `data: null` bukan galat HTTP — pemesanan manual
 * tetap bisa dilanjutkan (mitigasi R2).
 */
export interface TanggapanRekomendasi {
  data: HasilRekomendasi | null
  kodeAlasan?: KodeAlasanRekomendasi
  alasan?: string
}
