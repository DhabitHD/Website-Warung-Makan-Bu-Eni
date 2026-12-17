import { Router } from 'express'
import { z } from 'zod'
import { env } from '../config/env'
import { dapatkanPool } from '../db/pool'
import type { MenuRow } from '../lib/pemetaan'
import { uraikan } from '../lib/skema'

export const ruteChat = Router()

const skemaChat = z.object({
  pesan: z
    .string({ error: 'Tulis pesan terlebih dahulu.' })
    .trim()
    .min(1, 'Tulis pesan terlebih dahulu.')
    .max(500, 'Pesan maksimal 500 karakter.'),
})

const PESAN_TIDAK_TERSEDIA =
  'Maaf, asisten menu sedang tidak tersedia saat ini. Kamu tetap bisa memilih menu langsung dari katalog.'

interface PaketMentahChat {
  items?: Array<{ menu_id?: unknown; menuId?: unknown; jumlah?: unknown }>
  sumber_model?: unknown
  alasan?: unknown
}

interface ResponsAiChat {
  balasan?: unknown
  sumber_model?: unknown
  preferensi?: {
    mood?: unknown
    tingkat_pedas?: unknown
    anggaran?: unknown
  }
  rekomendasi?: unknown
}

ruteChat.post('/', async (req, res) => {
  const { pesan } = uraikan(skemaChat, req.body)

  if (!env.AI_BASE_URL) {
    res.status(200).json({
      data: {
        balasan: PESAN_TIDAK_TERSEDIA,
        sumberModel: 'gagal',
        preferensi: null,
        pilihan: [],
      },
    })
    return
  }

  const pool = dapatkanPool()
  const { rows: menuRows } = await pool.query<MenuRow>(
    'SELECT id, nama, kategori, harga, porsi, foto, keterangan_rasa, tersedia FROM menu WHERE tersedia = true ORDER BY id',
  )
  const tersedia = menuRows.map((r) => ({
    id: r.id,
    nama: r.nama,
    kategori: r.kategori as 'lauk' | 'sayur',
    harga: Number(r.harga),
  }))

  const kontrol = new AbortController()
  const penjadwal = setTimeout(() => kontrol.abort(), env.AI_TIMEOUT_MS)
  try {
    const jawaban = await fetch(`${env.AI_BASE_URL.replace(/\/+$/, '')}/chat`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(env.AI_API_KEY ? { authorization: `Bearer ${env.AI_API_KEY}` } : {}),
      },
      body: JSON.stringify({
        pesan,
        menu_tersedia: tersedia,
        jumlah_paket: 3,
      }),
      signal: kontrol.signal,
    })

    if (!jawaban.ok) {
      res.status(200).json({
        data: {
          balasan: PESAN_TIDAK_TERSEDIA,
          sumberModel: 'gagal',
          preferensi: null,
          pilihan: [],
        },
      })
      return
    }

    const isi = (await jawaban.json().catch(() => null)) as ResponsAiChat | null
    const balasan =
      typeof isi?.balasan === 'string' && isi.balasan.trim() !== ''
        ? isi.balasan.trim()
        : PESAN_TIDAK_TERSEDIA

    const preferensi =
      isi?.preferensi &&
      typeof isi.preferensi.mood === 'string' &&
      typeof isi.preferensi.tingkat_pedas === 'number' &&
      typeof isi.preferensi.anggaran === 'number'
        ? {
            mood: isi.preferensi.mood,
            tingkatPedas: isi.preferensi.tingkat_pedas,
            anggaran: isi.preferensi.anggaran,
          }
        : null

    const sumberModel =
      isi?.sumber_model === 'fine-tune' || isi?.sumber_model === 'llm' ? isi.sumber_model : 'llm'

    const petaMenu = new Map(menuRows.map((m) => [m.id, m]))
    const daftarMentah = Array.isArray(isi?.rekomendasi)
      ? (isi!.rekomendasi.slice(0, 3) as PaketMentahChat[])
      : []

    const pilihan: Array<{
      items: Array<{ menuId: string; nama: string; harga: number; kategori: 'lauk' | 'sayur' }>
      totalHarga: number
      alasan: string
      sumberModel: 'fine-tune' | 'llm'
    }> = []

    const kunciTerpakai = new Set<string>()
    for (const paket of daftarMentah) {
      if (!Array.isArray(paket?.items) || paket.items.length === 0) continue
      const diminta = new Map<string, number>()
      let valid = true
      for (const baris of paket.items) {
        const id =
          typeof baris?.menu_id === 'string'
            ? baris.menu_id
            : typeof baris?.menuId === 'string'
              ? baris.menuId
              : null
        const jumlah = typeof baris?.jumlah === 'number' ? baris.jumlah : 1
        if (!id || !Number.isInteger(jumlah) || jumlah < 1 || jumlah > 50) {
          valid = false
          break
        }
        diminta.set(id, (diminta.get(id) ?? 0) + jumlah)
      }
      if (!valid || diminta.size === 0) continue

      const ids = [...diminta.keys()]
      const kunci = [...ids].sort().join('|')
      if (kunciTerpakai.has(kunci)) continue
      if (!ids.every((id) => petaMenu.get(id)?.tersedia === true)) continue

      const totalHarga = ids.reduce(
        (total, id) => total + Number(petaMenu.get(id)!.harga) * diminta.get(id)!,
        0,
      )
      if (preferensi && totalHarga > preferensi.anggaran) continue

      kunciTerpakai.add(kunci)
      pilihan.push({
        items: ids.map((id) => ({
          menuId: id,
          nama: petaMenu.get(id)!.nama,
          harga: Number(petaMenu.get(id)!.harga),
          kategori: petaMenu.get(id)!.kategori as 'lauk' | 'sayur',
        })),
        totalHarga,
        alasan:
          typeof paket.alasan === 'string' && paket.alasan.trim() !== ''
            ? paket.alasan.trim()
            : balasan,
        sumberModel:
          paket.sumber_model === 'fine-tune' || paket.sumber_model === 'llm'
            ? paket.sumber_model
            : sumberModel,
      })
    }

    res.status(200).json({
      data: {
        balasan,
        sumberModel,
        preferensi,
        pilihan,
      },
    })
  } catch {
    res.status(200).json({
      data: {
        balasan: PESAN_TIDAK_TERSEDIA,
        sumberModel: 'gagal',
        preferensi: null,
        pilihan: [],
      },
    })
  } finally {
    clearTimeout(penjadwal)
  }
})
