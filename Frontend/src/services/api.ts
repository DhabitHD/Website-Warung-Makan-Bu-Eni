/**
 * Klien HTTP untuk REST `/api/v1/` (Backend Express).
 *
 * - Base URL dari `VITE_API_URL` (default `http://localhost:3000/api/v1`).
 * - Token pemilik diambil dari sesi login (`POST /auth/login`, JWT). Bila sesi
 *   belum ada, dipakai `VITE_PEMILIK_TOKEN` untuk demo lokal (tier Inti).
 * - Sukses satu data: `{ data: ... }` → nilai `data`.
 * - Galat: `{ galat: { kode, pesan, rincian? } }` → `GalatApi`.
 *
 * Catatan keamanan: nilai `VITE_*` ikut ke bundel. `VITE_PEMILIK_TOKEN` hanya
 * untuk demo lokal dan harus dikosongkan saat deployment publik.
 */

import { useAuthStore } from '@/features/auth/store/auth-store'

const BASE_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api/v1').replace(
  /\/+$/,
  '',
)
const TOKEN_PEMILIK = import.meta.env.VITE_PEMILIK_TOKEN as string | undefined

/** Token JWT dari sesi login; fallback token statis hanya untuk demo lokal. */
function tokenAktif(): string | undefined {
  return useAuthStore.getState().admin?.token ?? TOKEN_PEMILIK
}

interface BadanGalat {
  kode: string
  pesan: string
  rincian?: unknown[]
}

/** Galat terstruktur dari API (`galat.kode`) atau kegagalan jaringan (`JARINGAN`). */
export class GalatApi extends Error {
  status: number
  kode: string
  rincian?: unknown[]

  constructor(status: number, kode: string, pesan: string, rincian?: unknown[]) {
    super(pesan)
    this.name = 'GalatApi'
    this.status = status
    this.kode = kode
    this.rincian = rincian
  }
}

function ekstrakGalat(isi: unknown): BadanGalat | null {
  if (typeof isi !== 'object' || isi === null || !('galat' in isi)) return null

  const galat = (isi as { galat?: Partial<BadanGalat> }).galat
  if (!galat || typeof galat.pesan !== 'string') return null

  return {
    kode: typeof galat.kode === 'string' ? galat.kode : 'SERVER',
    pesan: galat.pesan,
    rincian: Array.isArray(galat.rincian) ? galat.rincian : undefined,
  }
}

/** Pesan pertama dari `rincian` yang bisa ditampilkan ke pengguna. */
function pesanRincian(rincian: unknown[] | undefined): string | undefined {
  for (const butir of rincian ?? []) {
    if (typeof butir !== 'object' || butir === null) continue
    const pesan = (butir as { pesan?: unknown }).pesan
    if (typeof pesan === 'string' && pesan !== '') return pesan
  }
  return undefined
}

/**
 * Kirim permintaan ke API dan kembalikan isi JSON mentah beserta statusnya.
 * Penanganan galat jaringan/sesi/logika terpusat di sini.
 */
async function mintaMentah(
  jalur: string,
  opsi: RequestInit = {},
): Promise<{ isi: unknown; status: number }> {
  const headers = new Headers(opsi.headers)
  if (opsi.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const token = tokenAktif()
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  let respons: Response
  try {
    respons = await fetch(`${BASE_URL}${jalur}`, { ...opsi, headers })
  } catch {
    throw new GalatApi(
      0,
      'JARINGAN',
      'Tidak bisa menghubungi server. Periksa koneksi lalu coba lagi.',
    )
  }

  const teks = await respons.text()
  let isi: unknown = null
  if (teks !== '') {
    try {
      isi = JSON.parse(teks)
    } catch {
      isi = null
    }
  }

  if (!respons.ok) {
    const galat = ekstrakGalat(isi)
    // Sesi login kedaluwarsa (401 pada endpoint pemilik) → keluar otomatis dan
    // alihkan ke halaman login. 401 pada /auth/login adalah sandi salah — jangan
    // dikacaukan dengan sesi berakhir.
    if (respons.status === 401 && !jalur.startsWith('/auth/')) {
      useAuthStore.getState().keluar()
      window.location.assign('/admin/login')
    }

    throw new GalatApi(
      respons.status,
      galat?.kode ?? 'SERVER',
      pesanRincian(galat?.rincian) ?? galat?.pesan ?? 'Permintaan gagal diproses server.',
      galat?.rincian,
    )
  }

  return { isi, status: respons.status }
}

/**
 * Panggil endpoint API dan kembalikan isi respons **utuh** (termasuk `data`
 * serta field sejajar seperti `kodeAlasan` pada `POST /rekomendasi`).
 */
export async function mintaPenuh<T>(jalur: string, opsi: RequestInit = {}): Promise<T> {
  const { isi } = await mintaMentah(jalur, opsi)
  return isi as T
}

/** Panggil endpoint API dan kembalikan isi `data`. */
export async function minta<T>(jalur: string, opsi: RequestInit = {}): Promise<T> {
  const { isi, status } = await mintaMentah(jalur, opsi)

  if (typeof isi !== 'object' || isi === null || !('data' in isi)) {
    throw new GalatApi(status, 'SERVER', 'Respons server tidak dikenali.')
  }

  return (isi as { data: T }).data
}

/** Pesan galat yang bisa langsung ditampilkan di UI. */
export function pesanGalat(error: unknown): string {
  if (error instanceof GalatApi) {
    return pesanRincian(error.rincian) ?? error.message
  }
  if (error instanceof Error) {
    return error.message
  }
  return 'Terjadi kesalahan. Coba lagi.'
}
