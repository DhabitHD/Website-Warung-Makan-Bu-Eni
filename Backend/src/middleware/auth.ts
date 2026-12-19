import { timingSafeEqual } from 'node:crypto'
import jwt from 'jsonwebtoken'
import type { Request, RequestHandler } from 'express'
import { env } from '../config/env'
import { GalatApi } from '../lib/galat'

function sama(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB)
}

/**
 * Penjaga endpoint pemilik (KONTRAK-API bagian 7, tahap awal: token statis).
 * Bila PEMILIK_TOKEN belum diatur, semua akses pemilik ditolak.
 */
/** Benar bila permintaan membawa token pemilik yang sah (statis atau JWT login). */
export function apakahTokenPemilikSah(req: Request): boolean {
  const cocok = /^Bearer (.+)$/.exec(req.header('authorization') ?? '')
  const token = cocok?.[1]
  if (!token) return false

  // Token statis (tahap Inti) tetap diterima agar pengujian & pengembangan berjalan.
  if (env.PEMILIK_TOKEN && sama(token, env.PEMILIK_TOKEN)) return true

  // JWT hasil POST /auth/login (K1-Lanjutan).
  if (env.JWT_RAHASIA) {
    try {
      jwt.verify(token, env.JWT_RAHASIA)
      return true
    } catch {
      return false
    }
  }
  return false
}

export const wajibPemilik: RequestHandler = (req, _res, next) => {
  if (!apakahTokenPemilikSah(req)) {
    next(new GalatApi(401, 'TANPA_HAK', 'Token pemilik tidak sah atau belum diberikan.'))
    return
  }
  next()
}
