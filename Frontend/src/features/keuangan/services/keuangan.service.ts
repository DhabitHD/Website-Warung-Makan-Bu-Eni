import { minta } from '@/services/api'

/** Rekap keuangan satu periode (KONTRAK-API §5.7). Pemasukan hanya dari pesanan dibayar. */
export interface Rekap {
  periode: { dari: string; sampai: string }
  pemasukan: number
  pengeluaran: number
  saldoArusKas: number
  jumlahPesananDibayar: number
  jumlahPesananMasuk: number
}

export interface MenuTerlaris {
  nama: string
  jumlahTerjual: number
  omzet: number
}

export interface PolaJam {
  jam: number
  jumlahPesanan: number
}

/** Catatan pengeluaran yang dicatat pemilik. */
export interface Pengeluaran {
  id: number
  keterangan: string
  nominal: number
  tanggal: string
  dibuatPada: string
}

export interface PengeluaranBaruPayload {
  keterangan: string
  nominal: number
  tanggal: string
}

export interface PengeluaranUbahPayload extends Partial<PengeluaranBaruPayload> {}

/** GET /rekap — pemasukan (basis tanggal bayar, WIB) & pengeluaran per periode. */
export function ambilRekap(dari: string, sampai: string): Promise<Rekap> {
  return minta<Rekap>(`/rekap?dari=${encodeURIComponent(dari)}&sampai=${encodeURIComponent(sampai)}`)
}

/** GET /rekap/menu-terlaris — dikelompokkan per salinan nama (limit 1–20). */
export function ambilMenuTerlaris(dari: string, sampai: string, limit = 5): Promise<MenuTerlaris[]> {
  return minta<MenuTerlaris[]>(
    `/rekap/menu-terlaris?dari=${encodeURIComponent(dari)}&sampai=${encodeURIComponent(sampai)}&limit=${limit}`,
  )
}

/** GET /rekap/pola-jam — jumlah pesanan masuk per jam WIB. */
export function ambilPolaJam(dari: string, sampai: string): Promise<PolaJam[]> {
  return minta<PolaJam[]>(`/rekap/pola-jam?dari=${encodeURIComponent(dari)}&sampai=${encodeURIComponent(sampai)}`)
}

/** GET /pengeluaran — daftar catatan pengeluaran, terbaru dulu. */
export function ambilDaftarPengeluaran(dari?: string, sampai?: string): Promise<Pengeluaran[]> {
  const parameter = new URLSearchParams()
  if (dari) parameter.set('dari', dari)
  if (sampai) parameter.set('sampai', sampai)
  const tanda = parameter.toString() ? `?${parameter.toString()}` : ''
  return minta<Pengeluaran[]>(`/pengeluaran${tanda}`)
}

/** POST /pengeluaran — catat pengeluaran. */
export function simpanPengeluaran(payload: PengeluaranBaruPayload): Promise<Pengeluaran> {
  return minta<Pengeluaran>('/pengeluaran', { method: 'POST', body: JSON.stringify(payload) })
}

/** PATCH /pengeluaran/:id — koreksi nominal, tanggal, atau keterangan. */
export function ubahPengeluaran(id: number, payload: PengeluaranUbahPayload): Promise<Pengeluaran> {
  return minta<Pengeluaran>(`/pengeluaran/${id}`, { method: 'PATCH', body: JSON.stringify(payload) })
}

/** DELETE /pengeluaran/:id — hapus catatan yang salah. */
export function hapusPengeluaran(id: number): Promise<{ id: number; dihapus: boolean }> {
  return minta<{ id: number; dihapus: boolean }>(`/pengeluaran/${id}`, { method: 'DELETE' })
}
