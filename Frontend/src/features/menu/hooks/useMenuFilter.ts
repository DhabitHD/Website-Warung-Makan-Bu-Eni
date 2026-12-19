import { useMemo, useState } from 'react'
import { useDaftarMenu } from './useMenu'
import type { FilterKategori, KategoriMenu, MenuItem } from '@/types/menu'

const LABEL_KATEGORI: Record<FilterKategori, string> = {
  rekomendasi: 'Rekomendasi',
  semua: 'Semua',
  lauk: 'Lauk',
  sayur: 'Sayur',
}

export interface GroupedMenu {
  /** Hasil pencarian & filter saat ini. */
  hasil: MenuItem[]
  /** Group per kategori yang tidak kosong, untuk section "01 / Lauk". */
  grup: { kategori: KategoriMenu; label: string; nomor: string; menu: MenuItem[] }[]
  pencarian: string
  setPencarian: (value: string) => void
  kategori: FilterKategori
  setKategori: (value: FilterKategori) => void
  totalSemua: number
  /** Seluruh menu (tanpa filter), untuk statistik dan keadaan muat. */
  items: MenuItem[]
  isLoading: boolean
  isError: boolean
  error: unknown
  refetch: () => void
}

/**
 * State & logika filter menu: pencarian (nama) + filter kategori.
 * Sumber data: `GET /api/v1/menu` lewat `useDaftarMenu`.
 */
export function useMenuFilter(): GroupedMenu {
  const [pencarian, setPencarian] = useState('')
  const [kategori, setKategori] = useState<FilterKategori>('semua')
  const { data, isLoading, isError, error, refetch } = useDaftarMenu()
  const items = useMemo(() => data ?? [], [data])

  const hasil = useMemo(() => {
    if (kategori === 'rekomendasi') return []
    const kata = pencarian.trim().toLowerCase()
    return items.filter((menu) => {
      const cocokKategori = kategori === 'semua' || menu.kategori === kategori
      const cocokPencarian = kata === '' || menu.nama.toLowerCase().includes(kata)
      return cocokKategori && cocokPencarian
    })
  }, [pencarian, kategori, items])

  const grup = useMemo(() => {
    const urutan: KategoriMenu[] = ['lauk', 'sayur']
    return urutan
      .map((kat, index) => ({
        kategori: kat,
        label: LABEL_KATEGORI[kat],
        // Nomor tetap: Lauk selalu 01, Sayur selalu 02
        nomor: String(index + 1).padStart(2, '0'),
        menu: hasil.filter((menu) => menu.kategori === kat),
      }))
      .filter((g) => g.menu.length > 0)
  }, [hasil])

  return {
    hasil,
    grup,
    pencarian,
    setPencarian,
    kategori,
    setKategori,
    totalSemua: items.length,
    items,
    isLoading,
    isError,
    error,
    refetch,
  }
}
