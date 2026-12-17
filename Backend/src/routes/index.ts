import { Router } from 'express'
import { rutePengeluaran } from './pengeluaran'
import { ruteAuth } from './auth'
import { ruteChat } from './chat'
import { ruteHealth } from './health'
import { ruteMenu } from './menu'
import { rutePesanan } from './pesanan'
import { ruteRekap } from './rekap'
import { ruteRekomendasi } from './rekomendasi'

/** Router utama /api/v1/. */
export const ruteV1 = Router()

ruteV1.use('/auth', ruteAuth)
ruteV1.use('/chat', ruteChat)
ruteV1.use('/health', ruteHealth)
ruteV1.use('/menu', ruteMenu)
ruteV1.use('/pesanan', rutePesanan)
ruteV1.use('/pengeluaran', rutePengeluaran)
ruteV1.use('/rekap', ruteRekap)
ruteV1.use('/rekomendasi', ruteRekomendasi)
