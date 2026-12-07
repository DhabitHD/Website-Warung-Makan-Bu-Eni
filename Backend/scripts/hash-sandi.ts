/**
 * Membuat hash bcrypt untuk PEMILIK_PASSWORD_HASH dan menuliskannya
 * langsung ke Backend/.env (menghindari salin-tempel manual — hash bcrypt
 * mengandung banyak `$` yang rusak bila ditempel di dalam kutip ganda shell).
 *
 *   npm run hash:sandi -- <kata-sandi>
 *
 * Syarat: Backend/.env sudah ada (salinan dari .env.example).
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import bcrypt from 'bcryptjs'

const sandi = process.argv[2]
if (!sandi || sandi.length < 6) {
  console.error('Pemakaian: npm run hash:sandi -- <kata-sandi, minimal 6 karakter>')
  process.exit(1)
}

const hash = bcrypt.hashSync(sandi, 10)
console.log(`Hash: ${hash}`)

const berkasEnv = resolve('.env')
if (!existsSync(berkasEnv)) {
  console.error('.env belum ada. Jalankan `cp .env.example .env` dulu, lalu ulangi perintah ini.')
  process.exit(1)
}

let isi = readFileSync(berkasEnv, 'utf8')
const barisBaru = `PEMILIK_PASSWORD_HASH=${hash}`
const pola = /^PEMILIK_PASSWORD_HASH=.*$/m

if (pola.test(isi)) {
  isi = isi.replace(pola, barisBaru)
} else {
  isi = isi.trimEnd() + '\n' + barisBaru + '\n'
}
writeFileSync(berkasEnv, isi)
console.log('PEMILIK_PASSWORD_HASH di Backend/.env sudah diperbarui.')
