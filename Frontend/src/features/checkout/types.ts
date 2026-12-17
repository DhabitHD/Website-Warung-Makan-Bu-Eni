import type { KategoriMenu } from '@/types/menu'

/** Status pesanan sesuai kontrak API `/api/v1/pesanan`. */
export type StatusPesanan = 'masuk' | 'diproses' | 'selesai' | 'batal'

/** Status pembayaran pesanan. Pemasukan hanya dihitung dari `dibayar`. */
export type StatusPembayaran = 'belum' | 'dibayar'

/**
 * Item pesanan yang sudah disalin dari menu saat pesanan dibuat.
 * `menuId` dan `harga` tidak ada pada bentuk publik ringkas
 * (GET /pesanan/:id tanpa token — KONTRAK-API §4.4);
 * `menuId` bernilai `null` bila menu asalnya sudah dihapus.
 */
export interface ItemPesanan {
  menuId?: string | null
  nama: string
  harga?: number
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

/**
 * Pesanan yang dikembalikan API. Bentuk pemilik berisi `nama` dan `catatan`;
 * bentuk publik ringkas (GET /pesanan/:id tanpa token) tidak memuatnya.
 */
export interface OrderResult {
  id: string
  /**
   * Hanya dikirim klien saat `POST /pesanan` (idempotensi). Respons API tidak
   * memuatnya, jadi opsional di data yang ditampilkan.
   */
  idPermintaan?: string
  /** Tidak ada pada bentuk publik ringkas. */
  nama?: string
  nomorMeja: string
  catatan?: string
  items: ItemPesanan[]
  totalHarga: number
  status: StatusPesanan
  pembayaran: StatusPembayaran
  dibuatPada: string
  /** Tidak ada pada bentuk publik ringkas. */
  dibayarPada?: string | null
}

/** Nilai `mood` yang dikirim ke `POST /api/v1/rekomendasi` — kandidat dataset v4; final menunggu K9. */
export type Mood = 'biasa' | 'senang' | 'capek' | 'sedih' | 'stres'

/** Permintaan rekomendasi kombinasi menu (kontrak §6.1). */
export interface RekomendasiPayload {
  nomorMeja?: string
  mood: Mood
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

export interface PaketRekomendasi {
  items: ItemRekomendasi[]
  totalHarga: number
  alasan: string
  sumberModel: 'fine-tune' | 'llm' | 'gagal'
}

export interface HasilRekomendasi {
  riwayatId: number
  items: ItemRekomendasi[]
  totalHarga: number
  alasan: string
  sumberModel: 'fine-tune' | 'llm' | 'gagal'
  pilihan?: PaketRekomendasi[]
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

export interface HasilChat {
  balasan: string
  sumberModel: 'fine-tune' | 'llm' | 'gagal'
  preferensi: {
    mood: string
    tingkatPedas: number
    anggaran: number
  } | null
  pilihan: PaketRekomendasi[]
}
