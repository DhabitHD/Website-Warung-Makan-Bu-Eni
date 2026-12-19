import { timingSafeEqual } from 'node:crypto'
import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { env } from '../config/env'
import { uraikan } from '../lib/skema'
import { z } from 'zod'

export const ruteAuth = Router()

const skemaLogin = z.object({
  username: z.string().trim().min(1, 'Username wajib diisi.'),
  password: z.string().min(1, 'Password wajib diisi.'),
})

const MASA_BERLAKU_JAM = 12

/**
 * POST /auth/login — login pemilik (K1-Lanjutan, KONTRAK-API §7).
 * Kredensial dari env: PEMILIK_USERNAME + PEMILIK_PASSWORD_HASH (bcrypt).
 * Sukses → token JWT 12 jam; gagal → 401 TANPA_HAK.
 */
ruteAuth.post('/login', async (req, res) => {
  const { username, password } = uraikan(skemaLogin, req.body)

  const kredensialLengkap =
    env.PEMILIK_USERNAME && env.PEMILIK_PASSWORD_HASH && env.JWT_RAHASIA
  if (!kredensialLengkap) {
    res.status(401).json({
      galat: {
        kode: 'TANPA_HAK',
        pesan: 'Login pemilik belum tersedia. Kredensial belum dikonfigurasi di server.',
      },
    })
    return
  }

  const usernameSah = sama(username.toLowerCase(), env.PEMILIK_USERNAME!.toLowerCase())
  const sandiSah = bcrypt.compareSync(password, env.PEMILIK_PASSWORD_HASH!)
  if (!usernameSah || !sandiSah) {
    res.status(401).json({
      galat: {
        kode: 'TANPA_HAK',
        pesan: 'Username atau password salah.',
      },
    })
    return
  }

  const token = jwt.sign({ sub: env.PEMILIK_USERNAME, peran: 'pemilik' }, env.JWT_RAHASIA!, {
    expiresIn: `${MASA_BERLAKU_JAM}h`,
  })
  const kedaluwarsaPada = new Date(Date.now() + MASA_BERLAKU_JAM * 3600_000).toISOString()

  res.json({
    data: {
      token,
      kedaluwarsaPada,
      admin: { username: env.PEMILIK_USERNAME, nama: 'Bu Eni' },
    },
  })
})

/** Perbandingan waktu-konstan untuk username (password memakai bcrypt.compareSync). */
function sama(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB)
}
