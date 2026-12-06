/**
 * Mencetak hash bcrypt untuk PEMILIK_PASSWORD_HASH:
 *   npm run hash:sandi -- <kata-sandi>
 */
import bcrypt from 'bcryptjs'

const sandi = process.argv[2]
if (!sandi || sandi.length < 6) {
  console.error('Pemakaian: npm run hash:sandi -- <kata-sandi, minimal 6 karakter>')
  process.exit(1)
}
console.log(bcrypt.hashSync(sandi, 10))
