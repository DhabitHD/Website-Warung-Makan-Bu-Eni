import type { SesiAdmin } from '../store/auth-store'

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api/v1').replace(
  /\/+$/,
  '',
)
const envDemo = import.meta.env as Record<string, string | undefined>
const USERNAME_DEMO = envDemo.VITE_DEMO_USERNAME
const KATA_SANDI_DEMO = envDemo.VITE_DEMO_PASSWORD

/** Login nyata: POST /api/v1/auth/login (K1-Lanjutan, KONTRAK-API §7). */
async function loginApi(username: string, password: string): Promise<SesiAdmin> {
  const res = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })

  const isi: unknown = await res.json().catch(() => null)
  const galat = (isi as { galat?: { pesan?: string } } | null)?.galat

  if (!res.ok) {
    throw new Error(galat?.pesan ?? 'Login gagal. Coba lagi.')
  }

  const data = (isi as { data?: { token?: string; admin?: { username: string; nama: string } } }).data
  if (!data?.token || !data.admin) {
    throw new Error('Respons login tidak lengkap. Coba lagi.')
  }

  return { username: data.admin.username, nama: data.admin.nama, token: data.token }
}

/** Fallback demo lokal (backend tidak berjalan & kredensial demo diatur di .env). */
function loginDemo(username: string, password: string): SesiAdmin {
  const cocok =
    Boolean(USERNAME_DEMO && KATA_SANDI_DEMO) &&
    username.trim().toLowerCase() === USERNAME_DEMO?.toLowerCase() &&
    password === KATA_SANDI_DEMO

  if (!cocok) {
    throw new Error('Username atau password salah. Coba periksa lagi.')
  }
  return { username: USERNAME_DEMO!, nama: 'Bu Eni' }
}

/**
 * Login pemilik: coba API nyata; bila backend tidak berjalan (galat jaringan)
 * dan kredensial demo diatur di `.env`, gunakan mode demo lokal.
 * Galat 401 dari API (sandi salah) tetap dilempar apa adanya.
 */
export async function loginAdmin(username: string, password: string): Promise<SesiAdmin> {
  try {
    return await loginApi(username.trim(), password)
  } catch (error) {
    const galatJaringan = error instanceof TypeError
    if (galatJaringan && USERNAME_DEMO && KATA_SANDI_DEMO) {
      return loginDemo(username, password)
    }
    throw error instanceof Error ? error : new Error('Login gagal. Coba lagi.')
  }
}
