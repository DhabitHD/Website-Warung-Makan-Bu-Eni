/**
 * Tipe data menu — kontrak bersama Frontend (Dhabit & Arya).
 * Jangan mengubah struktur ini tanpa koordinasi.
 */

export type KategoriMenu = 'lauk' | 'sayur'

export interface MenuItem {
  /** Unik, dipakai sebagai key di keranjang. */
  id: string
  /** Nama tampilan, contoh: "Tempe Garit". */
  nama: string
  /** Harga satuan dalam Rupiah, contoh: 2000. */
  harga: number
  kategori: KategoriMenu
  /** Nama file foto, contoh: "tempegarit.jpg". */
  foto: string
  /** Deskripsi singkat (opsional). Legasi — diganti `keteranganRasa` saat swap API. */
  deskripsi?: string
  /** Keterangan rasa (kontrak v3, K8). Diisi setelah data UMKM tersedia. */
  keteranganRasa?: string
  /** Porsi (kontrak v3, K7), contoh: "1 potong". Menunggu data UMKM. */
  porsi?: string
  /**
   * Ketersediaan menu (Fase 2 — admin). Opsional agar kontrak lama tetap sah:
   * `undefined` atau `true` berarti tersedia, `false` berarti habis.
   * Diatur lewat halaman admin Kelola Menu.
   */
  tersedia?: boolean
}

/** Daftar kategori untuk filter, 'semua' berarti tanpa filter. */
export type FilterKategori = KategoriMenu | 'semua'
