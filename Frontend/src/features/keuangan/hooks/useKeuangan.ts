import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ambilDaftarPengeluaran,
  ambilMenuTerlaris,
  ambilPolaJam,
  ambilRekap,
  hapusPengeluaran,
  simpanPengeluaran,
  ubahPengeluaran,
  type PengeluaranBaruPayload,
  type PengeluaranUbahPayload,
} from '../services/keuangan.service'
import { hitungPeriode, type OpsiPeriode } from '../lib/periode'

/** Kunci induk cache keuangan — rekap & pengeluaran saling dibatalkan. */
const KUNCI_REKAP = (dari: string, sampai: string) => ['rekap', dari, sampai] as const
const KUNCI_PENGELUARAN = ['pengeluaran'] as const

function rentang(opsi: OpsiPeriode) {
  const { dari, sampai } = hitungPeriode(opsi)
  return { dari, sampai }
}

/** Rekap keuangan untuk periode dasbor. */
export function useRekap(opsi: OpsiPeriode) {
  const { dari, sampai } = rentang(opsi)
  return useQuery({
    queryKey: KUNCI_REKAP(dari, sampai),
    queryFn: () => ambilRekap(dari, sampai),
  })
}

/** Menu terlaris untuk periode dasbor. */
export function useMenuTerlaris(opsi: OpsiPeriode, limit = 5) {
  const { dari, sampai } = rentang(opsi)
  return useQuery({
    queryKey: [...KUNCI_REKAP(dari, sampai), 'terlaris', limit],
    queryFn: () => ambilMenuTerlaris(dari, sampai, limit),
  })
}

/** Pola jam pesanan masuk untuk periode dasbor (Pelengkap). */
export function usePolaJam(opsi: OpsiPeriode) {
  const { dari, sampai } = rentang(opsi)
  return useQuery({
    queryKey: [...KUNCI_REKAP(dari, sampai), 'pola-jam'],
    queryFn: () => ambilPolaJam(dari, sampai),
  })
}

/** Daftar pengeluaran; bila periode diberikan, difilter menurut tanggal. */
export function useDaftarPengeluaran(dari?: string, sampai?: string) {
  return useQuery({
    queryKey: [...KUNCI_PENGELUARAN, dari ?? '', sampai ?? ''],
    queryFn: () => ambilDaftarPengeluaran(dari, sampai),
  })
}

/** Membuat fungsi penyegar: membatalkan cache rekap & pengeluaran setelah mutasi. */
function useSegarkanKeuangan() {
  const queryClient = useQueryClient()
  return () => {
    queryClient.invalidateQueries({ queryKey: KUNCI_PENGELUARAN })
    queryClient.invalidateQueries({ queryKey: ['rekap'] })
  }
}

/** Catat pengeluaran baru, lalu segarkan daftar & rekap. */
export function useSimpanPengeluaran(opsi: { selesai?: () => void; galat?: (error: unknown) => void } = {}) {
  const segarkan = useSegarkanKeuangan()
  return useMutation({
    mutationFn: (payload: PengeluaranBaruPayload) => simpanPengeluaran(payload),
    onSuccess: () => {
      segarkan()
      opsi.selesai?.()
    },
    onError: opsi.galat,
  })
}

/** Koreksi catatan pengeluaran. */
export function useUbahPengeluaran(opsi: { selesai?: () => void; galat?: (error: unknown) => void } = {}) {
  const segarkan = useSegarkanKeuangan()
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: PengeluaranUbahPayload }) =>
      ubahPengeluaran(id, payload),
    onSuccess: () => {
      segarkan()
      opsi.selesai?.()
    },
    onError: opsi.galat,
  })
}

/** Hapus catatan pengeluaran. */
export function useHapusPengeluaran(opsi: { selesai?: (id: number) => void; galat?: (error: unknown) => void } = {}) {
  const segarkan = useSegarkanKeuangan()
  return useMutation({
    mutationFn: (id: number) => hapusPengeluaran(id),
    onSuccess: (hasil) => {
      segarkan()
      opsi.selesai?.(hasil.id)
    },
    onError: opsi.galat,
  })
}

/** Rekap untuk rentang tanggal bebas (halaman Keuangan). */
export function useRekapRentang(dari: string, sampai: string) {
  return useQuery({
    queryKey: KUNCI_REKAP(dari, sampai),
    queryFn: () => ambilRekap(dari, sampai),
    enabled: Boolean(dari && sampai),
  })
}
