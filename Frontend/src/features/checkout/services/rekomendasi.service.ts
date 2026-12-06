import { apakahTersedia } from '@/features/menu/lib/ketersediaan'
import { formatRupiahFull } from '@/lib/currency'
import type { MenuItem } from '@/types/menu'
import { labelSuasanaHati, labelTingkatPedas } from '../lib/rekomendasi'
import type {
  ItemRekomendasi,
  KodeAlasanRekomendasi,
  RekomendasiPayload,
  TanggapanRekomendasi,
} from '../types'

const JEDA_REKOMENDASI_MS = 600

function tunggu(jeda: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, jeda))
}

function keItemRekomendasi(menu: MenuItem): ItemRekomendasi {
  return {
    menuId: menu.id,
    nama: menu.nama,
    harga: menu.harga,
    kategori: menu.kategori,
  }
}

function termurah(menu: MenuItem[]): MenuItem | undefined {
  return [...menu].sort((a, b) => a.harga - b.harga)[0]
}

function gagal(kode: KodeAlasanRekomendasi, alasan: string): TanggapanRekomendasi {
  return { data: null, kodeAlasan: kode, alasan }
}

/**
 * Simulasi `POST /api/v1/rekomendasi` sebelum endpoint AI tersedia.
 * Kombinasi disusun dari menu yang masih tersedia dan harga dihitung ulang dari
 * katalog. Ganti isi fungsi ini dengan pemanggilan API setelah
 * `POST /api/v1/rekomendasi` tersedia, tanpa mengubah tanda tangan pemanggilnya.
 */
export async function mintaRekomendasi(
  payload: RekomendasiPayload,
  daftarMenu: MenuItem[],
): Promise<TanggapanRekomendasi> {
  await tunggu(JEDA_REKOMENDASI_MS)

  const tersedia = daftarMenu.filter(apakahTersedia)
  const lauk = termurah(tersedia.filter((menu) => menu.kategori === 'lauk'))
  const sayur = termurah(tersedia.filter((menu) => menu.kategori === 'sayur'))

  if (!lauk && !sayur) {
    return gagal('MENU_TIDAK_CUKUP', 'Semua menu sedang habis. Silakan kembali nanti.')
  }

  const items = [lauk, sayur]
    .filter((menu): menu is MenuItem => menu !== undefined)
    .map(keItemRekomendasi)
  const totalHarga = items.reduce((total, item) => total + item.harga, 0)

  if (totalHarga > payload.anggaran) {
    const satuPorsiTermurah = termurah(tersedia)
    return satuPorsiTermurah && satuPorsiTermurah.harga <= payload.anggaran
      ? gagal('MENU_TIDAK_CUKUP', 'Menu yang tersedia sedang terbatas. Silakan pilih menu sendiri.')
      : gagal(
          'ANGGARAN_TERLALU_RENDAH',
          'Anggaran Anda terlalu kecil untuk satu porsi. Coba naikkan anggaran.',
        )
  }

  return {
    data: {
      riwayatId: 0,
      items,
      totalHarga,
      alasan: `Cocok untuk suasana ${labelSuasanaHati(payload.suasanaHati).toLowerCase()} dengan ${labelTingkatPedas(payload.tingkatPedas).toLowerCase()} dan anggaran ${formatRupiahFull(payload.anggaran)}.`,
      sumberModel: 'fine-tune',
    },
  }
}
