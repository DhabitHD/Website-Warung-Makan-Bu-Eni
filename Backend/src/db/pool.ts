import { Pool, type PoolClient } from 'pg'
import { env } from '../config/env'
import { GalatApi } from '../lib/galat'

let pool: Pool | undefined

export function dapatkanPool(): Pool {
  if (!env.DATABASE_URL) {
    throw new GalatApi(500, 'SERVER', 'Database belum dikonfigurasi.')
  }
  const tautan = new URL(env.DATABASE_URL)
  const hostLokal = ['localhost', '127.0.0.1', '::1'].includes(tautan.hostname)

  if (hostLokal) {
    pool ??= new Pool({ connectionString: env.DATABASE_URL, max: 10 })
    return pool
  }

  // Supabase pooler: TLS wajib, tetapi rantai sertifikatnya tidak tersambung
  // ke CA milik Node ("self-signed certificate in certificate chain").
  // pg-connection-string menganggap sslmode=require sebagai verifikasi penuh
  // dan hasil parse URL itu MENIMPA objek ssl eksplisit — karena itu sslmode
  // dilepas dari URL dan TLS "enkripsi saja" ditetapkan lewat objek ssl.
  tautan.searchParams.delete('sslmode')
  pool ??= new Pool({
    connectionString: tautan.toString(),
    max: 10,
    ssl: { rejectUnauthorized: false },
  })
  return pool
}

/** Menjalankan fn dalam satu transaksi; ROLLBACK otomatis bila fn melempar galat. */
export async function dalamTransaksi<T>(fn: (klien: PoolClient) => Promise<T>): Promise<T> {
  const klien = await dapatkanPool().connect()
  try {
    await klien.query('BEGIN')
    const hasil = await fn(klien)
    await klien.query('COMMIT')
    return hasil
  } catch (error) {
    await klien.query('ROLLBACK').catch(() => undefined)
    throw error
  } finally {
    klien.release()
  }
}

/** Menutup pool; dipakai skrip dan pengujian agar proses bisa selesai. */
export async function tutupPool(): Promise<void> {
  await pool?.end()
  pool = undefined
}
