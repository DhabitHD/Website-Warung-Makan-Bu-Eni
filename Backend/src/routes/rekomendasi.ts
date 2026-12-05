import { Router } from 'express'
import { env } from '../config/env'
import { dapatkanPool } from '../db/pool'
import { uraikan } from '../lib/skema'
import {
  DAFTAR_SUASANA_HATI,
  LABEL_SUASANA_HATI,
  suasanaHatiFinalTersedia,
} from '../lib/rekomendasi'
import type { MenuRow } from '../lib/pemetaan'
import { z } from 'zod'

export const ruteRekomendasi = Router()

/** Kode alasan gagal dan pesannya — KONTRAK-API §6.1. */
const GAGAL = {
  AI_TIDAK_TERSEDIA: 'Rekomendasi sedang tidak tersedia. Silakan pilih menu sendiri.',
  ANGGARAN_TERLALU_RENDAH: 'Anggaran Anda terlalu kecil untuk satu porsi. Coba naikkan anggaran.',
  MENU_TIDAK_CUKUP: 'Menu yang tersedia sedang terbatas. Silakan pilih menu sendiri.',
} as const

type KodeGagal = keyof typeof GAGAL

/** Skema dibangun per permintaan: enum mengikuti daftar suasanaHati saat itu (K9). */
function skemaRekomendasi() {
  return z.object({
    nomorMeja: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9-]{1,10}$/, 'Gunakan huruf, angka, atau tanda hubung (maks 10).')
      .nullish(),
    // K9: selama daftar final kosong, nilai apa pun diterima lalu dibalas
    // AI_TIDAK_TERSEDIA — bukan 400 — agar alur UI pembeli tetap benar.
    suasanaHati: (suasanaHatiFinalTersedia()
      ? z.enum(DAFTAR_SUASANA_HATI as [string, ...string[]])
      : z.string().trim().min(1, 'Pilih suasana hati dulu.')),
  tingkatPedas: z
    .number({ error: 'Pilih tingkat pedas.' })
    .int('Tingkat pedas harus bilangan bulat.')
    .min(0, 'Tingkat pedas minimal 0.')
    .max(2, 'Tingkat pedas maksimal 2.'),
    anggaran: z
      .number({ error: 'Anggaran harus berupa angka.' })
      .int('Anggaran harus bilangan bulat.')
      .positive('Anggaran harus lebih dari Rp0.'),
  })
}

interface MenuTersedia {
  id: string
  nama: string
  kategori: 'lauk' | 'sayur'
  harga: number
}

interface IsiRiwayat {
  nomorMeja: string | null
  suasanaHati: string
  tingkatPedas: number
  anggaran: number
  hasilMenuIds: string[]
  totalHarga: number | null
  alasan: string | null
  sumberModel: 'fine-tune' | 'llm' | 'gagal'
  kodeAlasan: KodeGagal | null
  latensiMs: number
}

async function catatRiwayat(isi: IsiRiwayat): Promise<number> {
  const { rows: [r] } = await dapatkanPool().query<{ id: string }>(
    `INSERT INTO riwayat_rekomendasi
       (nomor_meja, suasana_hati, tingkat_pedas, anggaran, hasil_menu_ids,
        total_harga, alasan, sumber_model, kode_alasan, latensi_ms)
     VALUES ($1, $2, $3, $4, $5::text[], $6, $7, $8, $9, $10)
     RETURNING id`,
    [
      isi.nomorMeja, isi.suasanaHati, isi.tingkatPedas, isi.anggaran,
      isi.hasilMenuIds, isi.totalHarga, isi.alasan, isi.sumberModel,
      isi.kodeAlasan, isi.latensiMs,
    ],
  )
  return Number(r!.id)
}

interface Pilihan {
  suasanaHati: string
  tingkatPedas: number
  anggaran: number
  nomorMeja: string | null
}

/** Menyusun daftar menu tersedia; dipisah agar mudah dibaca. */
async function muatTersedia(): Promise<MenuTersedia[]> {
  const { rows } = await dapatkanPool().query<MenuRow>(
    'SELECT id, nama, kategori, harga, porsi, foto, keterangan_rasa, tersedia FROM menu WHERE tersedia = true ORDER BY id',
  )
  return rows.map((r) => ({
    id: r.id,
    nama: r.nama,
    kategori: r.kategori as 'lauk' | 'sayur',
    harga: Number(r.harga),
  }))
}

function labelSuasana(nilai: string): string {
  return LABEL_SUASANA_HATI[nilai] ?? nilai
}

/**
 * POST /rekomendasi — kerangka lengkap sesuai KONTRAK-API §6.
 *
 * Status saat ini (K9 menunggu): selalu membalas 200 dengan
 * `data: null` + `AI_TIDAK_TERSEDIA`, dan setiap percobaan dicatat ke
 * `riwayat_rekomendasi` (SKEMA §3.6). Saat K9 turun, cukup isi
 * `src/lib/rekomendasi.ts` — sisanya berjalan.
 */
ruteRekomendasi.post('/', async (req, res) => {
  const data = uraikan(skemaRekomendasi(), req.body)
  const mulai = Date.now()
  const pool = dapatkanPool()
  const pilihan: Pilihan = {
    suasanaHati: data.suasanaHati as string,
    tingkatPedas: data.tingkatPedas,
    anggaran: data.anggaran,
    nomorMeja: data.nomorMeja ?? null,
  }

  const balasGagal = async (kode: KodeGagal, alasanTambahan?: string): Promise<void> => {
    const riwayatId = await catatRiwayat({
      ...pilihan,
      hasilMenuIds: [],
      totalHarga: null,
      alasan: GAGAL[kode],
      sumberModel: 'gagal',
      kodeAlasan: kode,
      latensiMs: Date.now() - mulai,
    })
    res.status(200).json({
      data: null,
      riwayatId,
      kodeAlasan: kode,
      alasan: alasanTambahan ?? GAGAL[kode],
    })
  }

  // 1. K9 belum turun atau layanan AI belum dikonfigurasi → fallback.
  if (!suasanaHatiFinalTersedia() || !env.AI_BASE_URL) {
    await balasGagal('AI_TIDAK_TERSEDIA')
    return
  }

  const tersedia = await muatTersedia()

  // 2. Anggaran lebih kecil dari menu termurah yang tersedia.
  const hargaTermurah = tersedia.length > 0 ? Math.min(...tersedia.map((m) => m.harga)) : Infinity
  if (tersedia.length === 0 || data.anggaran < hargaTermurah) {
    await balasGagal(tersedia.length === 0 ? 'MENU_TIDAK_CUKUP' : 'ANGGARAN_TERLALU_RENDAH')
    return
  }

  // 3. Kombinasi lauk + sayur tidak mungkin dari yang tersedia.
  const laukTersedia = tersedia.some((m) => m.kategori === 'lauk')
  const sayurTersedia = tersedia.some((m) => m.kategori === 'sayur')
  if (!laukTersedia || !sayurTersedia) {
    await balasGagal('MENU_TIDAK_CUKUP')
    return
  }

  // 4. Minta kombinasi ke FastAPI dengan batas waktu.
  const kontrol = new AbortController()
  const penjadwal = setTimeout(() => kontrol.abort(), env.AI_TIMEOUT_MS)
  try {
    const jawaban = await fetch(`${env.AI_BASE_URL.replace(/\/+$/, '')}/rekomendasi`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(env.AI_API_KEY ? { authorization: `Bearer ${env.AI_API_KEY}` } : {}),
      },
      body: JSON.stringify({
        suasana_hati: data.suasanaHati,
        tingkat_pedas: data.tingkatPedas,
        anggaran: data.anggaran,
        menu_tersedia: tersedia,
      }),
      signal: kontrol.signal,
    })

    if (!jawaban.ok) {
      await balasGagal('AI_TIDAK_TERSEDIA')
      return
    }

    // 5. Uraikan jawaban dengan toleran; bentuk tak dikenal = AI_TIDAK_TERSEDIA.
    const isi = (await jawaban.json().catch(() => null)) as {
      items?: Array<{ menu_id?: unknown; menuId?: unknown; jumlah?: unknown }>
      sumber_model?: unknown
      alasan?: unknown
    } | null

    const mentah = Array.isArray(isi?.items) ? isi!.items! : null
    if (!mentah || mentah.length === 0) {
      await balasGagal('AI_TIDAK_TERSEDIA')
      return
    }

    const diminta = new Map<string, number>()
    for (const baris of mentah) {
      const id = typeof baris.menu_id === 'string' ? baris.menu_id : typeof baris.menuId === 'string' ? baris.menuId : null
      const jumlah = typeof baris.jumlah === 'number' ? baris.jumlah : 1
      if (!id || !Number.isInteger(jumlah) || jumlah < 1 || jumlah > 50) {
        await balasGagal('AI_TIDAK_TERSEDIA')
        return
      }
      diminta.set(id, (diminta.get(id) ?? 0) + jumlah)
    }

    // 6. Periksa ulang terhadap PostgreSQL: id ada, tersedia, total ≤ anggaran.
    const ids = [...diminta.keys()]
    const { rows: barisMenu } = await pool.query<MenuRow>(
      'SELECT id, nama, kategori, harga, porsi, foto, keterangan_rasa, tersedia FROM menu WHERE id = ANY($1::text[])',
      [ids],
    )
    const menu = new Map(barisMenu.map((b) => [b.id, b]))
    const sah = ids.every((id) => menu.get(id)?.tersedia === true)
    const totalHarga = sah
      ? ids.reduce((total, id) => total + Number(menu.get(id)!.harga) * diminta.get(id)!, 0)
      : 0

    if (!sah || totalHarga > data.anggaran) {
      await balasGagal('AI_TIDAK_TERSEDIA')
      return
    }

    // 7. Sukses: catat riwayat lalu balas. (Pemeriksaan pedas menyusul saat
    // atribut pedas dari dataset tersedia di tabel menu.)
    const sumberModel =
      isi?.sumber_model === 'fine-tune' || isi?.sumber_model === 'llm' ? isi.sumber_model : 'llm'
    const alasanAi = typeof isi?.alasan === 'string' && isi.alasan.trim() !== ''
      ? isi.alasan
      : `Kombinasi disusun untuk suasana ${labelSuasana(data.suasanaHati).toLowerCase()} dengan pedas tingkat ${data.tingkatPedas} dalam anggaran Rp${data.anggaran.toLocaleString('id-ID')}.`

    const riwayatId = await catatRiwayat({
      ...pilihan,
      hasilMenuIds: ids,
      totalHarga,
      alasan: alasanAi,
      sumberModel,
      kodeAlasan: null,
      latensiMs: Date.now() - mulai,
    })

    res.status(200).json({
      data: {
        riwayatId,
        items: ids.map((id) => ({
          menuId: id,
          nama: menu.get(id)!.nama,
          harga: Number(menu.get(id)!.harga),
          kategori: menu.get(id)!.kategori as 'lauk' | 'sayur',
        })),
        totalHarga,
        alasan: alasanAi,
        sumberModel,
      },
    })
  } catch {
    // Mati, lambat (timeout), atau jaringan gagal → fallback yang sama.
    await balasGagal('AI_TIDAK_TERSEDIA')
  } finally {
    clearTimeout(penjadwal)
  }
})
