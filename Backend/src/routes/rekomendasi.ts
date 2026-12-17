import { Router } from 'express'
import { env } from '../config/env'
import { dapatkanPool } from '../db/pool'
import { uraikan } from '../lib/skema'
import {
  DAFTAR_MOOD,
  LABEL_MOOD,
  moodFinalTersedia,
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

/** Skema dibangun per permintaan: enum mengikuti daftar mood saat itu (K9). */
function skemaRekomendasi() {
  return z.object({
    nomorMeja: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9-]{1,10}$/, 'Gunakan huruf, angka, atau tanda hubung (maks 10).')
      .nullish(),
    // K9: selama daftar final kosong, nilai apa pun diterima lalu dibalas
    // AI_TIDAK_TERSEDIA — bukan 400 — agar alur UI pembeli tetap benar.
    mood: (moodFinalTersedia()
      ? z.enum(DAFTAR_MOOD as [string, ...string[]])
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
  mood: string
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
       (nomor_meja, mood, tingkat_pedas, anggaran, hasil_menu_ids,
        total_harga, alasan, sumber_model, kode_alasan, latensi_ms)
     VALUES ($1, $2, $3, $4, $5::text[], $6, $7, $8, $9, $10)
     RETURNING id`,
    [
      isi.nomorMeja, isi.mood, isi.tingkatPedas, isi.anggaran,
      isi.hasilMenuIds, isi.totalHarga, isi.alasan, isi.sumberModel,
      isi.kodeAlasan, isi.latensiMs,
    ],
  )
  return Number(r!.id)
}

interface Pilihan {
  mood: string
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

function labelMood(nilai: string): string {
  return LABEL_MOOD[nilai] ?? nilai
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
    mood: data.mood as string,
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
  if (!moodFinalTersedia() || !env.AI_BASE_URL) {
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
        mood: data.mood,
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

    // 5. Uraikan jawaban dengan toleran (mendukung daftar `rekomendasi` hingga
    // 3 paket maupun bentuk tunggal lama); bentuk tak dikenal = AI_TIDAK_TERSEDIA.
    interface PaketMentahAi {
      items?: Array<{ menu_id?: unknown; menuId?: unknown; jumlah?: unknown }>
      sumber_model?: unknown
      alasan?: unknown
    }
    const isi = (await jawaban.json().catch(() => null)) as
      | (PaketMentahAi & { rekomendasi?: unknown })
      | null

    const daftarPaketMentah: PaketMentahAi[] =
      Array.isArray(isi?.rekomendasi) && isi!.rekomendasi.length > 0
        ? (isi!.rekomendasi.slice(0, 3) as PaketMentahAi[])
        : isi
          ? [isi]
          : []

    if (daftarPaketMentah.length === 0) {
      await balasGagal('AI_TIDAK_TERSEDIA')
      return
    }

    interface PaketTerurai {
      diminta: Map<string, number>
      ids: string[]
      kunci: string
      sumberModel: 'fine-tune' | 'llm'
      alasan: string
    }

    const sumberDefault: 'fine-tune' | 'llm' =
      isi?.sumber_model === 'fine-tune' || isi?.sumber_model === 'llm' ? isi.sumber_model : 'llm'
    const alasanDefault = `Kombinasi disusun untuk suasana ${labelMood(data.mood).toLowerCase()} dengan pedas tingkat ${data.tingkatPedas} dalam anggaran Rp${data.anggaran.toLocaleString('id-ID')}.`

    const paketTerurai: PaketTerurai[] = []
    const kunciTerpakai = new Set<string>()
    const semuaId = new Set<string>()

    for (const paket of daftarPaketMentah) {
      const mentah = Array.isArray(paket?.items) ? paket.items : null
      if (!mentah || mentah.length === 0) continue

      const diminta = new Map<string, number>()
      let validStruktur = true
      for (const baris of mentah) {
        const id =
          typeof baris?.menu_id === 'string'
            ? baris.menu_id
            : typeof baris?.menuId === 'string'
              ? baris.menuId
              : null
        const jumlah = typeof baris?.jumlah === 'number' ? baris.jumlah : 1
        if (!id || !Number.isInteger(jumlah) || jumlah < 1 || jumlah > 50) {
          validStruktur = false
          break
        }
        diminta.set(id, (diminta.get(id) ?? 0) + jumlah)
      }
      if (!validStruktur || diminta.size === 0) continue

      const ids = [...diminta.keys()]
      const kunci = [...ids].sort().join('|')
      if (kunciTerpakai.has(kunci)) continue
      kunciTerpakai.add(kunci)
      for (const id of ids) semuaId.add(id)

      const sumberModel =
        paket.sumber_model === 'fine-tune' || paket.sumber_model === 'llm'
          ? paket.sumber_model
          : sumberDefault
      const alasan =
        typeof paket.alasan === 'string' && paket.alasan.trim() !== ''
          ? paket.alasan.trim()
          : typeof isi?.alasan === 'string' && isi.alasan.trim() !== ''
            ? isi.alasan.trim()
            : alasanDefault

      paketTerurai.push({ diminta, ids, kunci, sumberModel, alasan })
    }

    if (paketTerurai.length === 0) {
      await balasGagal('AI_TIDAK_TERSEDIA')
      return
    }

    // 6. Periksa ulang terhadap PostgreSQL: id ada, tersedia, total <= anggaran.
    const { rows: barisMenu } = await pool.query<MenuRow>(
      'SELECT id, nama, kategori, harga, porsi, foto, keterangan_rasa, tersedia FROM menu WHERE id = ANY($1::text[])',
      [[...semuaId]],
    )
    const menu = new Map(barisMenu.map((b) => [b.id, b]))

    const pilihanSah = paketTerurai
      .map((paket) => {
        const sah = paket.ids.every((id) => menu.get(id)?.tersedia === true)
        if (!sah) return null
        const totalHarga = paket.ids.reduce(
          (total, id) => total + Number(menu.get(id)!.harga) * paket.diminta.get(id)!,
          0,
        )
        if (totalHarga > data.anggaran) return null
        return {
          ids: paket.ids,
          items: paket.ids.map((id) => ({
            menuId: id,
            nama: menu.get(id)!.nama,
            harga: Number(menu.get(id)!.harga),
            kategori: menu.get(id)!.kategori as 'lauk' | 'sayur',
          })),
          totalHarga,
          alasan: paket.alasan,
          sumberModel: paket.sumberModel,
        }
      })
      .filter((p): p is NonNullable<typeof p> => p !== null)

    if (pilihanSah.length === 0) {
      await balasGagal('AI_TIDAK_TERSEDIA')
      return
    }

    // 7. Sukses: catat paket utama ke riwayat lalu balas seluruh pilihan sah.
    const utama = pilihanSah[0]!
    const riwayatId = await catatRiwayat({
      ...pilihan,
      hasilMenuIds: utama.ids,
      totalHarga: utama.totalHarga,
      alasan: utama.alasan,
      sumberModel: utama.sumberModel,
      kodeAlasan: null,
      latensiMs: Date.now() - mulai,
    })

    res.status(200).json({
      data: {
        riwayatId,
        items: utama.items,
        totalHarga: utama.totalHarga,
        alasan: utama.alasan,
        sumberModel: utama.sumberModel,
        pilihan: pilihanSah.map(({ items, totalHarga, alasan, sumberModel }) => ({
          items,
          totalHarga,
          alasan,
          sumberModel,
        })),
      },
    })
  } catch {
    // Mati, lambat (timeout), atau jaringan gagal → fallback yang sama.
    await balasGagal('AI_TIDAK_TERSEDIA')
  } finally {
    clearTimeout(penjadwal)
  }
})
