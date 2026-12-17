import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { Mood, PaketRekomendasi } from '../types'

export interface InputRekomendasi {
  mood: Mood
  tingkatPedas: 0 | 1 | 2
  anggaran: number
}

interface RekomendasiState {
  /** Menandai apakah pop-up sambutan awal sudah pernah ditutup di sesi tab ini. */
  sudahLewatiAwal: boolean
  /** Status buka/tutup modal pop-up rekomendasi. */
  popupTerbuka: boolean
  /** Preferensi terakhir yang dipakai untuk mencari rekomendasi. */
  terakhirInput: InputRekomendasi | null
  /** Daftar kombinasi hasil rekomendasi terbaru (hingga 3 paket). */
  daftarPaket: PaketRekomendasi[]
  /** Pesan gagal bila tidak ada kombinasi yang cocok. */
  pesanGagal: string | null

  bukaPopup: () => void
  tutupPopup: () => void
  simpanHasil: (input: InputRekomendasi, daftarPaket: PaketRekomendasi[]) => void
  simpanGagal: (input: InputRekomendasi, pesan: string) => void
  hapusHasil: () => void
}

export const useRekomendasiStore = create<RekomendasiState>()(
  persist(
    (set) => ({
      sudahLewatiAwal: false,
      popupTerbuka: true,
      terakhirInput: null,
      daftarPaket: [],
      pesanGagal: null,

      bukaPopup: () => set({ popupTerbuka: true }),
      tutupPopup: () => set({ popupTerbuka: false, sudahLewatiAwal: true }),
      simpanHasil: (input, daftarPaket) =>
        set({
          terakhirInput: input,
          daftarPaket,
          pesanGagal: null,
        }),
      simpanGagal: (input, pesan) =>
        set({
          terakhirInput: input,
          daftarPaket: [],
          pesanGagal: pesan,
        }),
      hapusHasil: () =>
        set({
          daftarPaket: [],
          pesanGagal: null,
        }),
    }),
    {
      name: 'warung.rekomendasi',
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state) => ({
        sudahLewatiAwal: state.sudahLewatiAwal,
        terakhirInput: state.terakhirInput,
        daftarPaket: state.daftarPaket,
        pesanGagal: state.pesanGagal,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.popupTerbuka = !state.sudahLewatiAwal
        }
      },
    },
  ),
)
