import { timingSafeEqual } from 'node:crypto'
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
/** Benar bila permintaan membawa token pemilik yang sah. */
export function apakahTokenPemilikSah(req: Request): boolean {
  const token = env.PEMILIK_TOKEN
  const cocok = /^Bearer (.+)$/.exec(req.header('authorization') ?? '')
  return Boolean(token && cocok && sama(cocok[1] ?? '', token))
}

export const wajibPemilik: RequestHandler = (req, _res, next) => {
  if (!apakahTokenPemilikSah(req)) {
    next(new GalatApi(401, 'TANPA_HAK', 'Token pemilik tidak sah atau belum diberikan.'))
    return
  }
  next()
}
