import { create } from 'zustand'
import { persist } from 'zustand/middleware'
/** Sesi admin: username, nama tampilan, dan token JWT dari login. */
export interface SesiAdmin {
  username: string
  nama: string
  /** JWT dari POST /api/v1/auth/login — dipakai endpoint pemilik. */
  token?: string
}

export interface AuthState {
  /** Null bila belum login. */
  admin: SesiAdmin | null
  /** Simpan sesi setelah login berhasil. */
  masuk: (admin: SesiAdmin) => void
  /** Hapus sesi (tombol Keluar di dashboard). */
  keluar: () => void
}

/**
 * Sesi admin (MILIK LEAD).
 * Disimpan di localStorage agar tetap login saat refresh.
 * `token` = JWT dari POST /api/v1/auth/login (K1-Lanjutan).
 */
export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      admin: null,
      masuk: (admin) => set({ admin }),
      keluar: () => set({ admin: null }),
    }),
    { name: 'warung.sesiAdmin' },
  ),
)
