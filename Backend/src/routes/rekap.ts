import { Router } from 'express'
import { dapatkanPool } from '../db/pool'
import { menuTerlarisQuery, polaJamQuery, rekapQuery, uraikan } from '../lib/skema'
import { wajibPemilik } from '../middleware/auth'

export const ruteRekap = Router()

/**
 * GET /rekap — pemilik. Hanya pesanan dibayar (basis dibayar_pada, WIB) dan
 * data_uji = false yang masuk pemasukan. Periode kosong → nol (SKEMA 6.1).
 */
ruteRekap.get('/', wajibPemilik, async (req, res) => {
  const { dari, sampai } = uraikan(rekapQuery, req.query)
  const { rows: [r] } = await dapatkanPool().query<{
    pemasukan: string
    pengeluaran: string
    jumlah_dibayar: string
    jumlah_masuk: string
  }>(
    `WITH pemasukan AS (
       SELECT COALESCE(SUM(total_harga), 0) AS nilai, COUNT(*) AS jumlah
       FROM pesanan
       WHERE pembayaran = 'dibayar' AND data_uji = false
         AND (dibayar_pada AT TIME ZONE 'Asia/Jakarta')::date BETWEEN $1::date AND $2::date
     ),
     pengeluaran_periode AS (
       SELECT COALESCE(SUM(nominal), 0) AS nilai FROM pengeluaran
       WHERE data_uji = false AND tanggal BETWEEN $1::date AND $2::date
     ),
     pesanan_masuk AS (
       SELECT COUNT(*) AS jumlah FROM pesanan
       WHERE status <> 'batal' AND data_uji = false
         AND (dibuat_pada AT TIME ZONE 'Asia/Jakarta')::date BETWEEN $1::date AND $2::date
     )
     SELECT pemasukan.nilai AS pemasukan,
            pengeluaran_periode.nilai AS pengeluaran,
            pemasukan.jumlah AS jumlah_dibayar,
            pesanan_masuk.jumlah AS jumlah_masuk
     FROM pemasukan, pengeluaran_periode, pesanan_masuk`,
    [dari, sampai],
  )

  const pemasukan = Number(r!.pemasukan)
  const pengeluaran = Number(r!.pengeluaran)
  res.json({
    data: {
      periode: { dari, sampai },
      pemasukan,
      pengeluaran,
      saldoArusKas: pemasukan - pengeluaran,
      jumlahPesananDibayar: Number(r!.jumlah_dibayar),
      jumlahPesananMasuk: Number(r!.jumlah_masuk),
    },
  })
})

/**
 * GET /rekap/menu-terlaris — pemilik (Lanjutan). Hanya pesanan dibayar dan data_uji = false.
 * Dikelompokkan per nama salinan, sehingga menu yang sudah dihapus tetap muncul (SKEMA 6.2).
 */
ruteRekap.get('/menu-terlaris', wajibPemilik, async (req, res) => {
  const { dari, sampai, limit } = uraikan(menuTerlarisQuery, req.query)
  const { rows } = await dapatkanPool().query<{ nama: string; jumlah_terjual: string; omzet: string }>(
    `SELECT ip.nama, SUM(ip.jumlah) AS jumlah_terjual, SUM(ip.subtotal) AS omzet
     FROM item_pesanan ip JOIN pesanan p ON p.id = ip.pesanan_id
     WHERE p.pembayaran = 'dibayar' AND p.data_uji = false
       AND (p.dibayar_pada AT TIME ZONE 'Asia/Jakarta')::date BETWEEN $1::date AND $2::date
     GROUP BY ip.nama
     ORDER BY jumlah_terjual DESC, ip.nama ASC
     LIMIT $3`,
    [dari, sampai, limit ?? 5],
  )
  res.json({
    data: rows.map((r) => ({ nama: r.nama, jumlahTerjual: Number(r.jumlah_terjual), omzet: Number(r.omzet) })),
  })
})

/**
 * GET /rekap/pola-jam — pemilik (Pelengkap). Jumlah pesanan masuk per jam WIB;
 * status batal dikecualikan, jam tanpa pesanan tidak dikirim.
 */
ruteRekap.get('/pola-jam', wajibPemilik, async (req, res) => {
  const { dari, sampai } = uraikan(polaJamQuery, req.query)
  const { rows } = await dapatkanPool().query<{ jam: number; jumlah_pesanan: string }>(
    `SELECT EXTRACT(HOUR FROM p.dibuat_pada AT TIME ZONE 'Asia/Jakarta')::int AS jam,
            COUNT(*) AS jumlah_pesanan
     FROM pesanan p
     WHERE p.status <> 'batal' AND p.data_uji = false
       AND (p.dibuat_pada AT TIME ZONE 'Asia/Jakarta')::date BETWEEN $1::date AND $2::date
     GROUP BY jam ORDER BY jam`,
    [dari, sampai],
  )
  res.json({ data: rows.map((r) => ({ jam: Number(r.jam), jumlahPesanan: Number(r.jumlah_pesanan) })) })
})
