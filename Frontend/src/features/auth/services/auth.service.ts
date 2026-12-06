/**
 * Data admin demo — ganti fungsi ini dengan POST /auth/login setelah endpoint tersedia.
 * Kata sandi demo TIDAK disimpan di repositori (AGENTS.md §2.4): diambil dari
 * env lokal `.env` (`VITE_DEMO_USERNAME`, `VITE_DEMO_PASSWORD`), dibagikan
 * ke pemilik warung lewat kanal tim, bukan lewat kode.
 */
const envDemo = import.meta.env as Record<string, string | undefined>
const USERNAME_DEMO = envDemo.VITE_DEMO_USERNAME
const KATA_SANDI_DEMO = envDemo.VITE_DEMO_PASSWORD

export interface SesiAdmin {
  username: string
  nama: string
}

const JEDA_LOGIN_MS = 400

/**
 * Simulasi login pemilik warung.
 * Ganti dengan pemanggilan API sungguhan setelah POST /auth/login tersedia,
 * tanpa mengubah pemanggilnya (AdminLoginPage).
 */
export async function loginAdmin(username: string, password: string): Promise<SesiAdmin> {
  await new Promise((resolve) => setTimeout(resolve, JEDA_LOGIN_MS))

  if (!USERNAME_DEMO || !KATA_SANDI_DEMO) {
    throw new Error(
      'Kredensial demo belum diatur di .env (VITE_DEMO_USERNAME, VITE_DEMO_PASSWORD).',
    )
  }

  const cocok =
    username.trim().toLowerCase() === USERNAME_DEMO.toLowerCase() &&
    password === KATA_SANDI_DEMO

  if (!cocok) {
    throw new Error('Username atau password salah. Coba periksa lagi.')
  }

  return { username: USERNAME_DEMO, nama: 'Bu Eni' }
}
