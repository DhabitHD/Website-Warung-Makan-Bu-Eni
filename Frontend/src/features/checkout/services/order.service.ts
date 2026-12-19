import { minta } from '@/services/api'
import { orderPayloadSchema } from '../schemas/order'
import type {
  OrderPayload,
  OrderResult,
  StatusPembayaran,
  StatusPesanan,
} from '../types'

const LAST_ORDER_KEY = 'warung.pesananTerakhir'
const STATUS_VALID: StatusPesanan[] = ['masuk', 'diproses', 'selesai', 'batal']

/** POST /pesanan — server menghitung nama, harga, dan total dari tabel menu. */
export async function kirimPesanan(payload: OrderPayload): Promise<OrderResult> {
  // Validasi klien memakai aturan yang sama dengan kontrak API (umpan balik cepat).
  orderPayloadSchema.parse(payload)

  const pesanan = await minta<OrderResult>('/pesanan', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

  // API tidak mengembalikan idPermintaan; tempelkan lagi untuk keperluan retry.
  const hasil: OrderResult = { ...pesanan, idPermintaan: payload.idPermintaan }
  simpanPesananTerakhir(hasil)
  return hasil
}

/** GET /pesanan — daftar pesanan pemilik, terbaru dulu. */
export function ambilDaftarPesanan(): Promise<OrderResult[]> {
  return minta<OrderResult[]>('/pesanan')
}

/** GET /pesanan/:id — detail lengkap satu pesanan (pemilik). */
export function ambilPesanan(id: string): Promise<OrderResult> {
  return minta<OrderResult>(`/pesanan/${encodeURIComponent(id)}`)
}

/** PATCH /pesanan/:id/status — transisi divalidasi server (409 KONFLIK). */
export function ubahStatusPesanan(
  id: string,
  status: StatusPesanan,
): Promise<OrderResult> {
  return minta<OrderResult>(`/pesanan/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
}

/** PATCH /pesanan/:id/pembayaran — `dibayarPada` diisi/dikosongkan server. */
export function ubahPembayaranPesanan(
  id: string,
  pembayaran: StatusPembayaran,
): Promise<OrderResult> {
  return minta<OrderResult>(`/pesanan/${encodeURIComponent(id)}/pembayaran`, {
    method: 'PATCH',
    body: JSON.stringify({ pembayaran }),
  })
}

/** Simpan pesanan terakhir agar halaman konfirmasi tetap terbaca setelah refresh. */
export function simpanPesananTerakhir(pesanan: OrderResult): void {
  try {
    sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify(pesanan))
  } catch {
    // Abaikan bila penyimpanan browser tidak tersedia.
  }
}

export function bacaPesananTerakhir(): OrderResult | null {
  try {
    const mentah = sessionStorage.getItem(LAST_ORDER_KEY)
    if (!mentah) return null

    const data = JSON.parse(mentah) as Partial<OrderResult> | null
    if (!data || typeof data.id !== 'string' || !Array.isArray(data.items)) return null

    const statusValid = STATUS_VALID.includes(data.status as StatusPesanan)
    const pembayaranValid = data.pembayaran === 'belum' || data.pembayaran === 'dibayar'
    if (!statusValid || !pembayaranValid) return null

    return data as OrderResult
  } catch {
    return null
  }
}
