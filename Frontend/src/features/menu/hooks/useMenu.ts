import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ambilDaftarMenu,
  ambilMenu,
  hapusMenu,
  simpanMenuBaru,
  ubahMenu,
} from '../services/menu.service'
import type { MenuBaruPayload, MenuUbahPayload } from '../services/menu.service'
import type { MenuItem } from '@/types/menu'

/** Kunci induk cache TanStack Query untuk semua data menu. */
export const KUNCI_MENU = ['menu'] as const

interface OpsiMutasi {
  onSuccess?: (menu: MenuItem) => void
  onError?: (error: unknown) => void
}

interface OpsiHapus {
  onSuccess?: () => void
  onError?: (error: unknown) => void
}

/** Daftar menu publik — sumber katalog pembeli dan halaman Kelola Menu. */
export function useDaftarMenu() {
  return useQuery({
    queryKey: KUNCI_MENU,
    queryFn: ambilDaftarMenu,
    staleTime: 60_000,
  })
}

/** Satu menu berdasarkan id. */
export function useMenu(id: string | undefined) {
  return useQuery({
    queryKey: [...KUNCI_MENU, id],
    queryFn: () => ambilMenu(id as string),
    enabled: Boolean(id),
  })
}

/** Tambah menu baru, lalu segarkan katalog. */
export function useSimpanMenuBaru(opsi: OpsiMutasi = {}) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: MenuBaruPayload) => simpanMenuBaru(payload),
    onSuccess: (menu) => {
      queryClient.setQueryData([...KUNCI_MENU, menu.id], menu)
      void queryClient.invalidateQueries({ queryKey: KUNCI_MENU })
      opsi.onSuccess?.(menu)
    },
    onError: (error) => opsi.onError?.(error),
  })
}

/** Ubah menu (harga, ketersediaan, foto, porsi, keterangan rasa). */
export function useUbahMenu(opsi: OpsiMutasi = {}) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: MenuUbahPayload }) =>
      ubahMenu(id, payload),
    onSuccess: (menu) => {
      queryClient.setQueryData([...KUNCI_MENU, menu.id], menu)
      queryClient.setQueryData<MenuItem[]>(KUNCI_MENU, (daftar) =>
        daftar?.map((item) => (item.id === menu.id ? menu : item)),
      )
      opsi.onSuccess?.(menu)
    },
    onError: (error) => opsi.onError?.(error),
  })
}

/** Hapus menu, lalu segarkan katalog. Riwayat pesanan tidak terpengaruh. */
export function useHapusMenu(opsi: OpsiHapus = {}) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => hapusMenu(id),
    onSuccess: (_hasil, id) => {
      queryClient.setQueryData<MenuItem[]>(KUNCI_MENU, (daftar) =>
        daftar?.filter((item) => item.id !== id),
      )
      void queryClient.invalidateQueries({ queryKey: KUNCI_MENU })
      opsi.onSuccess?.()
    },
    onError: (error) => opsi.onError?.(error),
  })
}
