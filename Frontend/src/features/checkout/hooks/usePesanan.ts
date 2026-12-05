import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ambilDaftarPesanan,
  ambilPesanan,
  ubahPembayaranPesanan,
  ubahStatusPesanan,
} from '../services/order.service'
import type { OrderResult, StatusPembayaran, StatusPesanan } from '../types'

/** Kunci induk cache TanStack Query untuk semua data pesanan. */
export const KUNCI_PESANAN = ['pesanan'] as const

interface OpsiMutasi {
  onSuccess?: (pesanan: OrderResult) => void
  onError?: (error: unknown) => void
}

/**
 * Daftar pesanan pemilik. Polling ringan 10 detik supaya pesanan baru dari
 * perangkat lain muncul tanpa refresh manual.
 */
export function useDaftarPesanan() {
  return useQuery({
    queryKey: KUNCI_PESANAN,
    queryFn: ambilDaftarPesanan,
    refetchInterval: 10_000,
  })
}

/** Satu pesanan berdasarkan id, atau null bila tidak ditemukan. */
export function usePesanan(id: string | undefined) {
  return useQuery({
    queryKey: [...KUNCI_PESANAN, id],
    queryFn: () => ambilPesanan(id as string),
    enabled: Boolean(id),
  })
}

/** Ubah status pesanan lalu segarkan daftar dan detail. */
export function useUbahStatusPesanan(opsi: OpsiMutasi = {}) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: StatusPesanan }) =>
      ubahStatusPesanan(id, status),
    onSuccess: (pesanan) => {
      queryClient.setQueryData([...KUNCI_PESANAN, pesanan.id], pesanan)
      void queryClient.invalidateQueries({ queryKey: KUNCI_PESANAN })
      opsi.onSuccess?.(pesanan)
    },
    onError: (error) => opsi.onError?.(error),
  })
}

/** Tandai pesanan sudah/belum dibayar lalu segarkan daftar dan detail. */
export function useUbahPembayaranPesanan(opsi: OpsiMutasi = {}) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, pembayaran }: { id: string; pembayaran: StatusPembayaran }) =>
      ubahPembayaranPesanan(id, pembayaran),
    onSuccess: (pesanan) => {
      queryClient.setQueryData([...KUNCI_PESANAN, pesanan.id], pesanan)
      void queryClient.invalidateQueries({ queryKey: KUNCI_PESANAN })
      opsi.onSuccess?.(pesanan)
    },
    onError: (error) => opsi.onError?.(error),
  })
}
