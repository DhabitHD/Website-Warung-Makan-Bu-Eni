import { minta } from '@/services/api'
import type { KategoriMenu, MenuItem } from '@/types/menu'

/** Body `POST /menu` (KONTRAK-API §5.5); id dibuat server. */
export interface MenuBaruPayload {
  nama: string
  kategori: KategoriMenu
  harga: number
  foto: string
  porsi?: string | null
  keteranganRasa?: string | null
  tersedia?: boolean
}

/** Body `PATCH /menu/:id` — kategori tidak boleh diubah. */
export type MenuUbahPayload = Partial<Omit<MenuBaruPayload, 'kategori'>>

/** GET /menu — publik, termasuk menu yang sedang habis. */
export function ambilDaftarMenu(): Promise<MenuItem[]> {
  return minta<MenuItem[]>('/menu')
}

/** GET /menu/:id — publik. */
export function ambilMenu(id: string): Promise<MenuItem> {
  return minta<MenuItem>(`/menu/${encodeURIComponent(id)}`)
}

/** POST /menu — pemilik. */
export function simpanMenuBaru(payload: MenuBaruPayload): Promise<MenuItem> {
  return minta<MenuItem>('/menu', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

/** PATCH /menu/:id — pemilik. */
export function ubahMenu(id: string, payload: MenuUbahPayload): Promise<MenuItem> {
  return minta<MenuItem>(`/menu/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

/** DELETE /menu/:id — pemilik. */
export function hapusMenu(id: string): Promise<{ id: string; dihapus: boolean }> {
  return minta<{ id: string; dihapus: boolean }>(`/menu/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}
