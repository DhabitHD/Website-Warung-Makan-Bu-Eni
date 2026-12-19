/**
 * Memasang skema (db/schema.sql) dan, bila diminta, data contoh (db/fixtures/seed.sql).
 * Jalankan dari folder Backend/ pada database kosong:
 *   npm run db:migrasi            # skema saja
 *   npm run db:migrasi -- --seed     # skema + data contoh (6 menu, 5 pesanan)
 *   npm run db:migrasi -- --katalog  # skema + katalog lengkap 18 menu
 *   Setelah skema, berkas di db/migrations/ dijalankan berurutan (migrasi tambahan).
 */
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { dapatkanPool } from '../src/db/pool'

async function main(): Promise<void> {
  const pool = dapatkanPool()
  try {
    await pool.query(readFileSync(resolve('db/schema.sql'), 'utf8'))
    console.log('Skema terpasang.')

    const dirMigrasi = resolve('db/migrations')
    for (const berkas of readdirSync(dirMigrasi).filter((f) => f.endsWith('.sql')).sort()) {
      await pool.query(readFileSync(resolve(dirMigrasi, berkas), 'utf8'))
      console.log(`Migrasi ${berkas} diterapkan.`)
    }

    if (process.argv.includes('--seed')) {
      await pool.query(readFileSync(resolve('db/fixtures/seed.sql'), 'utf8'))
      console.log('Data contoh terpasang.')
    }

    if (process.argv.includes('--katalog')) {
      await pool.query(readFileSync(resolve('db/fixtures/katalog.sql'), 'utf8'))
      console.log('Katalog 18 menu terpasang.')
    }
  } finally {
    await pool.end()
  }
}

main().catch((error: unknown) => {
  console.error(error)
  process.exit(1)
})
