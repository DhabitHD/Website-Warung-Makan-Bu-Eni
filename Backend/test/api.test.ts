/**
 * Uji API terhadap PostgreSQL sungguhan (lihat scripts/uji-api.sh).
 * Kasus T-A1..T-A12 dari SKEMA-POSTGRESQL.md Lampiran A.4 dijalankan di sini.
 * Data awal: db/fixtures/seed.sql (6 menu, 5 pesanan, 2 pengeluaran).
 */
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'

const TOKEN = process.env.PEMILIK_TOKEN ?? ''
let server: Server
let base = ''

interface Balasan {
  status: number
  json: any
}

async function panggil(
  metode: string,
  jalur: string,
  opsi: { token?: string | null; body?: unknown } = {},
): Promise<Balasan> {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (opsi.token) headers.authorization = `Bearer ${opsi.token}`
  const res = await fetch(base + jalur, {
    method: metode,
    headers,
    body: opsi.body === undefined ? undefined : JSON.stringify(opsi.body),
  })
  return { status: res.status, json: await res.json().catch(() => null) }
}

const owner = (metode: string, jalur: string, body?: unknown) =>
  panggil(metode, jalur, { token: TOKEN, body })

const pesan = (items: unknown[], nama = 'Uji Pelanggan', extra: Record<string, unknown> = {}) => ({
  idPermintaan: randomUUID(),
  nama,
  nomorMeja: 'A01',
  items,
  ...extra,
})

async function buatPesanan(nama: string, items = [{ menuId: 'L10', jumlah: 1 }]) {
  const balasan = await panggil('POST', '/pesanan', { body: pesan(items, nama) })
  assert.equal(balasan.status, 201, JSON.stringify(balasan.json))
  return balasan.json.data as { id: string; totalHarga: number }
}

/**
 * Mengosongkan tabel transaksi lalu memasang ulang data contoh.
 * Dipakai uji rekap supaya nilainya tidak terpengaruh data yang dibuat uji lain
 * (penting ketika tanggal run sudah masuk periode yang direkap).
 */
async function ulangSeed(): Promise<void> {
  const { readFileSync } = await import('node:fs')
  const { resolve } = await import('node:path')
  const pool = (await import('../src/db/pool')).dapatkanPool()
  await pool.query(
    'TRUNCATE item_pesanan, pesanan, pengeluaran, riwayat_rekomendasi, menu RESTART IDENTITY CASCADE',
  )
  await pool.query("ALTER SEQUENCE pesanan_nomor_seq RESTART WITH 1")
  await pool.query(readFileSync(resolve('db/fixtures/seed.sql'), 'utf8'))
}

async function cariPesananOwner(nama: string) {
  const daftar = await owner('GET', '/pesanan')
  const hasil = daftar.json.data.find((p: { nama: string }) => p.nama === nama)
  assert.ok(hasil, `pesanan ${nama} tidak ditemukan`)
  return hasil as { id: string }
}

before(async () => {
  process.env.PEMILIK_TOKEN ??= 'uji-token-minimal-16-karakter'
  const { buatAplikasi } = await import('../src/app')
  const app = buatAplikasi()
  server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })
  const { port } = server.address() as AddressInfo
  base = `http://127.0.0.1:${port}/api/v1`
})

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()))
  const { tutupPool } = await import('../src/db/pool')
  await tutupPool()
})

test('health: database terhubung', async () => {
  const r = await panggil('GET', '/health')
  assert.equal(r.status, 200)
  assert.deepEqual(r.json, { status: 'ok', database: 'ok' })
})

test('GET /menu: publik, memuat menu habis, dan memfilter kategori', async () => {
  const semua = await panggil('GET', '/menu')
  assert.equal(semua.status, 200)
  assert.equal(semua.json.data.length, 6)
  const s01 = semua.json.data.find((m: { id: string }) => m.id === 'S01')
  assert.equal(s01.tersedia, false)

  const lauk = await panggil('GET', '/menu?kategori=lauk')
  assert.equal(lauk.json.data.length, 4)
  assert.ok(lauk.json.data.every((m: { kategori: string }) => m.kategori === 'lauk'))
})

test('GET /menu: pencarian mengabaikan huruf besar-kecil dan tidak menafsirkan wildcard', async () => {
  const ayam = await panggil('GET', '/menu?q=AYAM')
  assert.deepEqual(ayam.json.data.map((m: { id: string }) => m.id), ['L05'])
  const persen = await panggil('GET', '/menu?q=%25')
  assert.equal(persen.json.data.length, 0)
})

test('GET /menu/:id: ada dan tidak ada', async () => {
  assert.equal((await panggil('GET', '/menu/L05')).json.data.nama, 'Ayam Goreng')
  assert.equal((await panggil('GET', '/menu/L99')).status, 404)
})

test('T-A1 replay: idPermintaan yang sama dibalas 200 dengan pesanan yang sama', async () => {
  const body = pesan([{ menuId: 'L05', jumlah: 1 }, { menuId: 'S07', jumlah: 1 }], 'Uji Replay')
  const pertama = await panggil('POST', '/pesanan', { body })
  assert.equal(pertama.status, 201)
  assert.equal(pertama.json.data.totalHarga, 14500)
  assert.match(pertama.json.data.id, /^BE-\d{4}$/)

  const ulang = await panggil('POST', '/pesanan', { body })
  assert.equal(ulang.status, 200)
  assert.equal(ulang.json.data.id, pertama.json.data.id)
})

test('T-A2 dua permintaan identik bersamaan: satu pesanan, satu 201 dan satu 200', async () => {
  const body = pesan([{ menuId: 'L01', jumlah: 2 }], 'Uji Balapan Pesan')
  const [a, b] = await Promise.all([
    panggil('POST', '/pesanan', { body }),
    panggil('POST', '/pesanan', { body }),
  ])
  assert.deepEqual([a.status, b.status].sort(), [200, 201])
  assert.equal(a.json.data.id, b.json.data.id)

  const daftar = await owner('GET', '/pesanan')
  const jumlah = daftar.json.data.filter((p: { nama: string }) => p.nama === 'Uji Balapan Pesan').length
  assert.equal(jumlah, 1)
})

test('T-A10 menuId tidak dikenal: 400 dengan rincian menunjuk items.N.menuId', async () => {
  const r = await panggil('POST', '/pesanan', { body: pesan([{ menuId: 'lauk-05', jumlah: 1 }]) })
  assert.equal(r.status, 400)
  assert.equal(r.json.galat.kode, 'MASUKAN_TIDAK_SAH')
  assert.equal(r.json.galat.rincian[0].field, 'items.0.menuId')
})

test('T-A11 menu habis: 400 MENU_HABIS dengan menuId yang habis', async () => {
  const r = await panggil('POST', '/pesanan', { body: pesan([{ menuId: 'S01', jumlah: 1 }]) })
  assert.equal(r.status, 400)
  assert.equal(r.json.galat.kode, 'MENU_HABIS')
  assert.equal(r.json.galat.rincian[0].menuId, 'S01')
})

test('T-A12 harga berubah: 409 HARGA_BERUBAH dan pesanan tidak tersimpan', async () => {
  const nama = 'Uji Harga Berubah'
  const r = await panggil('POST', '/pesanan', {
    body: pesan([{ menuId: 'L05', jumlah: 1, hargaDiharapkan: 9000 }], nama),
  })
  assert.equal(r.status, 409)
  assert.equal(r.json.galat.kode, 'HARGA_BERUBAH')
  assert.equal(r.json.galat.rincian[0].hargaTerkini, 9500)

  const daftar = await owner('GET', '/pesanan')
  assert.equal(daftar.json.data.filter((p: { nama: string }) => p.nama === nama).length, 0)
})

test('masukan salah: jumlah 0 dan nomor meja tidak sah ditolak dengan rincian', async () => {
  const jumlah = await panggil('POST', '/pesanan', { body: pesan([{ menuId: 'L05', jumlah: 0 }]) })
  assert.equal(jumlah.status, 400)
  assert.equal(jumlah.json.galat.rincian[0].field, 'items.0.jumlah')

  const meja = await panggil('POST', '/pesanan', {
    body: pesan([{ menuId: 'L05', jumlah: 1 }], 'Uji Meja', { nomorMeja: 'A 9!' }),
  })
  assert.equal(meja.status, 400)
  assert.equal(meja.json.galat.rincian[0].field, 'nomorMeja')
})

test('nomorMeja wajib: tidak dikirim atau kosong dibalas 400 dengan rincian field', async () => {
  const { nomorMeja: _abaikan, ...tanpaMeja } = pesan([{ menuId: 'L05', jumlah: 1 }]) as Record<string, unknown>
  const kosong = await panggil('POST', '/pesanan', { body: { ...tanpaMeja, nomorMeja: '' } })
  assert.equal(kosong.status, 400)
  assert.equal(kosong.json.galat.rincian[0].field, 'nomorMeja')
})

test('endpoint pemilik menolak tanpa token dan dengan token salah', async () => {
  for (const token of [null, 'token-salah-sama-sekali']) {
    const r = await panggil('GET', '/pesanan', { token })
    assert.equal(r.status, 401)
    assert.equal(r.json.galat.kode, 'TANPA_HAK')
  }
  const tulis = await panggil('PATCH', '/menu/L05', { body: { tersedia: false } })
  assert.equal(tulis.status, 401)
})

test('GET /pesanan (pemilik): filter pembayaran dibayar hanya menampilkan pesanan dibayar', async () => {
  const r = await owner('GET', '/pesanan?pembayaran=dibayar')
  assert.equal(r.status, 200)
  const nama = r.json.data.map((p: { nama: string }) => p.nama)
  assert.ok(nama.includes('Toni') && nama.includes('Sari'))
  assert.ok(!nama.includes('Budi'))
  assert.ok(r.json.data.every((p: { pembayaran: string }) => p.pembayaran === 'dibayar'))
})

test('GET /pesanan/:id (pemilik): detail memuat item dan nama pelanggan', async () => {
  const toni = await cariPesananOwner('Toni')
  const r = await owner('GET', `/pesanan/${toni.id}`)
  assert.equal(r.status, 200)
  assert.equal(r.json.data.items.length, 2)
  assert.equal(r.json.data.nama, 'Toni')
})

test('status: transisi sah, idempoten, dan transisi tidak sah ditolak', async () => {
  const p = await buatPesanan('Uji Status')
  assert.equal((await owner('PATCH', `/pesanan/${p.id}/status`, { status: 'diproses' })).status, 200)
  assert.equal((await owner('PATCH', `/pesanan/${p.id}/status`, { status: 'diproses' })).status, 200)

  const mundur = await owner('PATCH', `/pesanan/${p.id}/status`, { status: 'masuk' })
  assert.equal(mundur.status, 409)
  assert.equal(mundur.json.galat.kode, 'KONFLIK')

  assert.equal((await owner('PATCH', `/pesanan/${p.id}/status`, { status: 'selesai' })).status, 200)
  const dariSelesai = await owner('PATCH', `/pesanan/${p.id}/status`, { status: 'batal' })
  assert.equal(dariSelesai.status, 409)
})

test('T-A6 batal saat sudah dibayar: 409 dengan pesan yang menjelaskan langkahnya', async () => {
  const p = await buatPesanan('Uji Batal Bayar')
  assert.equal((await owner('PATCH', `/pesanan/${p.id}/pembayaran`, { pembayaran: 'dibayar' })).status, 200)

  const batal = await owner('PATCH', `/pesanan/${p.id}/status`, { status: 'batal' })
  assert.equal(batal.status, 409)
  assert.match(batal.json.galat.pesan, /Ubah pembayaran ke 'belum' dulu/)

  assert.equal((await owner('PATCH', `/pesanan/${p.id}/pembayaran`, { pembayaran: 'belum' })).status, 200)
  assert.equal((await owner('PATCH', `/pesanan/${p.id}/status`, { status: 'batal' })).status, 200)
})

test('T-A8 pembayaran idempoten: dibayar dua kali tidak mengubah dibayarPada', async () => {
  const p = await buatPesanan('Uji Bayar Ganda')
  const pertama = await owner('PATCH', `/pesanan/${p.id}/pembayaran`, { pembayaran: 'dibayar' })
  const kedua = await owner('PATCH', `/pesanan/${p.id}/pembayaran`, { pembayaran: 'dibayar' })
  assert.equal(kedua.status, 200)
  assert.equal(kedua.json.data.dibayarPada, pertama.json.data.dibayarPada)
  assert.notEqual(pertama.json.data.dibayarPada, null)
})

test('pesanan batal tidak bisa ditandai dibayar', async () => {
  const p = await buatPesanan('Uji Batal Lalu Bayar')
  assert.equal((await owner('PATCH', `/pesanan/${p.id}/status`, { status: 'batal' })).status, 200)
  const bayar = await owner('PATCH', `/pesanan/${p.id}/pembayaran`, { pembayaran: 'dibayar' })
  assert.equal(bayar.status, 409)
})

test('T-A7 balapan batal vs bayar: tidak pernah batal dan dibayar bersamaan', async () => {
  const p = await buatPesanan('Uji Balapan Batal Bayar')
  const [batal, bayar] = await Promise.all([
    owner('PATCH', `/pesanan/${p.id}/status`, { status: 'batal' }),
    owner('PATCH', `/pesanan/${p.id}/pembayaran`, { pembayaran: 'dibayar' }),
  ])
  assert.ok(batal.status === 200 || bayar.status === 200, 'salah satu harus berhasil')

  const akhir = await owner('GET', `/pesanan/${p.id}`)
  const { status, pembayaran } = akhir.json.data
  assert.ok(!(status === 'batal' && pembayaran === 'dibayar'), `keadaan tidak konsisten: ${status}/${pembayaran}`)
})

test('pengeluaran: nominal nol dan tanggal masa depan ditolak; yang sah tersimpan', async () => {
  const nol = await owner('POST', '/pengeluaran', { keterangan: 'Uji nol', nominal: 0, tanggal: '2026-11-27' })
  assert.equal(nol.status, 400)
  assert.equal(nol.json.galat.rincian[0].field, 'nominal')

  const masaDepan = await owner('POST', '/pengeluaran', { keterangan: 'Uji depan', nominal: 1000, tanggal: '2099-01-01' })
  assert.equal(masaDepan.status, 400)
  assert.equal(masaDepan.json.galat.rincian[0].field, 'tanggal')

  const sah = await owner('POST', '/pengeluaran', { keterangan: 'Uji pengeluaran', nominal: 150000, tanggal: '2026-11-27' })
  assert.equal(sah.status, 201)
  assert.equal(sah.json.data.nominal, 150000)

  const daftar = await owner('GET', '/pengeluaran?dari=2026-11-01&sampai=2026-11-30')
  assert.ok(daftar.json.data.some((x: { keterangan: string }) => x.keterangan === 'Uji pengeluaran'))
})

test('T-rekap: Desember 2026 cocok dengan skenario plan (22.000 − 5.000 = 17.000)', async () => {
  await ulangSeed()
  const r = await owner('GET', '/rekap?dari=2026-12-01&sampai=2026-12-31')
  assert.equal(r.status, 200)
  assert.deepEqual(
    {
      pemasukan: r.json.data.pemasukan,
      pengeluaran: r.json.data.pengeluaran,
      saldoArusKas: r.json.data.saldoArusKas,
      jumlahPesananDibayar: r.json.data.jumlahPesananDibayar,
      jumlahPesananMasuk: r.json.data.jumlahPesananMasuk,
    },
    { pemasukan: 22000, pengeluaran: 5000, saldoArusKas: 17000, jumlahPesananDibayar: 2, jumlahPesananMasuk: 3 },
  )
})

test('rekap: periode tanpa transaksi bernilai nol; dari setelah sampai ditolak', async () => {
  const kosong = await owner('GET', '/rekap?dari=2001-01-01&sampai=2001-01-31')
  assert.equal(kosong.json.data.pemasukan, 0)
  assert.equal(kosong.json.data.saldoArusKas, 0)

  const terbalik = await owner('GET', '/rekap?dari=2026-12-31&sampai=2026-12-01')
  assert.equal(terbalik.status, 400)
})

test('menu (pemilik): tambah membuat id L/S berikutnya; kategori tidak bisa diubah', async () => {
  const lauk = await owner('POST', '/menu', {
    nama: 'Uji Lauk', kategori: 'lauk', harga: 3000, foto: 'uji.jpg',
  })
  assert.equal(lauk.status, 201)
  assert.equal(lauk.json.data.id, 'L11')

  const sayur = await owner('POST', '/menu', {
    nama: 'Uji Sayur', kategori: 'sayur', harga: 4000, foto: 'uji.jpg',
  })
  assert.equal(sayur.json.data.id, 'S08')

  const ubah = await owner('PATCH', '/menu/L11', { tersedia: false, harga: 3500 })
  assert.equal(ubah.status, 200)
  assert.equal(ubah.json.data.tersedia, false)
  assert.equal(ubah.json.data.harga, 3500)

  const kategori = await owner('PATCH', '/menu/L11', { kategori: 'sayur' })
  assert.equal(kategori.status, 400)

  assert.equal((await owner('PATCH', '/menu/L99', { tersedia: true })).status, 404)
})

test('menu (pemilik): masukan salah ditolak dengan rincian', async () => {
  const r = await owner('POST', '/menu', { nama: 'X', kategori: 'lauk', harga: -1 })
  assert.equal(r.status, 400)
  const fields = r.json.galat.rincian.map((x: { field: string }) => x.field)
  assert.ok(fields.includes('nama') && fields.includes('harga') && fields.includes('foto'))
})

test('DELETE /menu/:id: menu dihapus, dan riwayat pesanan yang memakainya tetap utuh', async () => {
  const dibuat = await owner('POST', '/menu', { nama: 'Uji Hapus', kategori: 'sayur', harga: 4500, foto: 'uji.jpg' })
  assert.equal(dibuat.status, 201)
  const id = dibuat.json.data.id as string

  const pesan0 = await buatPesanan('Uji Riwayat Hapus', [{ menuId: id, jumlah: 2 }])
  assert.equal(pesan0.totalHarga, 9000)

  const hapus = await owner('DELETE', `/menu/${id}`)
  assert.equal(hapus.status, 200)
  assert.equal((await panggil('GET', `/menu/${id}`)).status, 404)
  assert.equal((await owner('DELETE', `/menu/${id}`)).status, 404)

  const daftar = await owner('GET', `/pesanan/${pesan0.id}`)
  assert.equal(daftar.status, 200)
  assert.equal(daftar.json.data.items[0].menuId, null)
  assert.equal(daftar.json.data.items[0].nama, 'Uji Hapus')
  assert.equal(daftar.json.data.items[0].harga, 4500)
})

test('PATCH dan DELETE /pengeluaran/:id: koreksi dan hapus; id tidak sah dibalas 404', async () => {
  const dibuat = await owner('POST', '/pengeluaran', { keterangan: 'Uji koreksi', nominal: 1000, tanggal: '2026-11-20' })
  const id = dibuat.json.data.id as number

  const koreksi = await owner('PATCH', `/pengeluaran/${id}`, { nominal: 7000 })
  assert.equal(koreksi.status, 200)
  assert.equal(koreksi.json.data.nominal, 7000)
  assert.equal(koreksi.json.data.tanggal, '2026-11-20')

  assert.equal((await owner('PATCH', `/pengeluaran/${id}`, { nominal: 0 })).status, 400)
  assert.equal((await owner('PATCH', '/pengeluaran/abc', { nominal: 5 })).status, 404)

  assert.equal((await owner('DELETE', `/pengeluaran/${id}`)).status, 200)
  assert.equal((await owner('DELETE', `/pengeluaran/${id}`)).status, 404)
})

test('GET /rekap/menu-terlaris: Desember sesuai data seed; urut jumlah lalu nama; limit dihormati', async () => {
  await ulangSeed()
  // Pesanan dibayar Desember di seed: Ayam Goreng (1), Sop Bening (1), Bandeng Goreng (1).
  const r = await owner('GET', '/rekap/menu-terlaris?dari=2026-12-01&sampai=2026-12-31')
  assert.equal(r.status, 200)
  assert.deepEqual(
    r.json.data.map((x: { nama: string }) => x.nama),
    ['Ayam Goreng', 'Bandeng Goreng', 'Sop Bening'],
  )
  assert.deepEqual(r.json.data[0], { nama: 'Ayam Goreng', jumlahTerjual: 1, omzet: 9500 })

  const dua = await owner('GET', '/rekap/menu-terlaris?dari=2026-12-01&sampai=2026-12-31&limit=2')
  assert.equal(dua.json.data.length, 2)
  assert.equal((await owner('GET', '/rekap/menu-terlaris?dari=2026-12-01&sampai=2026-12-31&limit=99')).status, 400)
})

test('GET /rekap/pola-jam: jam WIB pesanan Desember; batal dan data uji dikecualikan', async () => {
  await ulangSeed()
  // Seed Desember: 12:00 (P1), 23:00 (P2), 09:00 (P3). P4 data uji dan P5 batal tidak dihitung.
  const r = await owner('GET', '/rekap/pola-jam?dari=2026-12-01&sampai=2026-12-31')
  assert.equal(r.status, 200)
  assert.deepEqual(r.json.data, [
    { jam: 9, jumlahPesanan: 1 },
    { jam: 12, jumlahPesanan: 1 },
    { jam: 23, jumlahPesanan: 1 },
  ])
})

test('tanggal tidak ada di kalender dibalas 400, bukan 500', async () => {
  const rekap = await owner('GET', '/rekap?dari=2026-02-30&sampai=2026-03-01')
  assert.equal(rekap.status, 400)
  assert.equal(rekap.json.galat.kode, 'MASUKAN_TIDAK_SAH')
  const daftar = await owner('GET', '/pesanan?dari=2026-99-01')
  assert.equal(daftar.status, 400)
  const keluar = await owner('POST', '/pengeluaran', { keterangan: 'Uji kalender', nominal: 1000, tanggal: '2026-02-31' })
  assert.equal(keluar.status, 400)
})

test('T-A9: pelanggaran CHECK 23514 dari database dibalas 409 KONFLIK, bukan 500', async () => {
  const p = await buatPesanan('Uji Pemetaan 23514')
  const { dapatkanPool } = await import('../src/db/pool')
  const pool = dapatkanPool()
  const asli = pool.query.bind(pool)
  let terpicu = false

  // Galat CHECK disimulasikan pada lapisan pool saat UPDATE pembayaran berjalan.
  // Alasan: seluruh jalur API sudah berpaginasi sendiri, sehingga 23514 nyata
  // tidak dapat dicapai lewat HTTP tanpa pintu belakang. Yang diuji: pemetaan
  // galat database ke HTTP pada tumpukan penuh (route + penangan galat).
  ;(pool as unknown as { query: unknown }).query = async (...argumen: unknown[]) => {
    const sql = String(argumen[0] ?? '')
    if (!terpicu && sql.includes('SET pembayaran = $3')) {
      terpicu = true
      const galat = new Error('simulasi pelanggaran CHECK') as { code?: string }
      galat.code = '23514'
      throw galat
    }
    return asli(...(argumen as [string, unknown[]?]))
  }

  try {
    const r = await owner('PATCH', `/pesanan/${p.id}/pembayaran`, { pembayaran: 'dibayar' })
    assert.equal(r.status, 409)
    assert.equal(r.json.galat.kode, 'KONFLIK')
  } finally {
    ;(pool as unknown as { query: unknown }).query = asli
  }
  assert.equal(terpicu, true, 'simulasi tidak terpicu')
})

test('GET /pesanan/:id publik: ringkas tanpa nama & catatan; pemilik: lengkap', async () => {
  const p = await buatPesanan('Uji Dua Bentuk', [{ menuId: 'L05', jumlah: 1 }])

  const publik = await panggil('GET', `/pesanan/${p.id}`)
  assert.equal(publik.status, 200)
  assert.equal(publik.json.data.id, p.id)
  assert.equal(publik.json.data.nama, undefined)
  assert.equal(publik.json.data.catatan, undefined)
  assert.equal(publik.json.data.items[0].menuId, undefined)
  assert.equal(publik.json.data.items[0].nama, 'Ayam Goreng')
  assert.equal(publik.json.data.items[0].subtotal, 9500)

  const pemilik = await owner('GET', `/pesanan/${p.id}`)
  assert.equal(pemilik.status, 200)
  assert.equal(pemilik.json.data.nama, 'Uji Dua Bentuk')
  assert.equal(pemilik.json.data.items[0].menuId, 'L05')
  assert.equal(pemilik.json.data.items[0].harga, 9500)
})

// ===== POST /rekomendasi =====

import { DAFTAR_MOOD } from '../src/lib/rekomendasi'

async function serverAI(jawaban: unknown, jedaMs = 0): Promise<{ url: string; tutup: () => Promise<void> }> {
  const http = await import('node:http')
  const server = http.createServer((_req, res) => {
    setTimeout(() => {
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify(jawaban))
    }, jedaMs)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const alamat = server.address() as { port: number }
  return { url: `http://127.0.0.1:${alamat.port}`, tutup: () => new Promise<void>((r) => server.close(() => r())) }
}

/** Memakai env AI untuk satu uji, lalu mengembalikan nilai semula. */
async function denganAI(baseURL: string | undefined, timeoutMs = 8000, uji: () => Promise<void>): Promise<void> {
  const env = (await import('../src/config/env')).env
  const urlLama = env.AI_BASE_URL
  const batasLama = env.AI_TIMEOUT_MS
  env.AI_BASE_URL = baseURL
  env.AI_TIMEOUT_MS = timeoutMs
  try {
    await uji()
  } finally {
    env.AI_BASE_URL = urlLama
    env.AI_TIMEOUT_MS = batasLama
  }
}

/**
 * Memastikan daftar mood K9 tersedia selama satu uji lalu memulihkan nilai semula.
 */
async function denganK9Turun(uji: () => Promise<void>): Promise<void> {
  const asli = [...DAFTAR_MOOD]
  if (DAFTAR_MOOD.length === 0) {
    DAFTAR_MOOD.push('biasa', 'senang', 'capek', 'sedih', 'stres')
  }
  try {
    await uji()
  } finally {
    DAFTAR_MOOD.length = 0
    for (const nilai of asli) DAFTAR_MOOD.push(nilai)
  }
}

async function riwayatTerakhir() {
  const { dapatkanPool } = await import('../src/db/pool')
  const { rows: [r] } = await dapatkanPool().query<{ sumber_model: string; kode_alasan: string | null; total_harga: number | null; mood: string; anggaran: number }>(
    'SELECT sumber_model, kode_alasan, total_harga, mood, anggaran FROM riwayat_rekomendasi ORDER BY id DESC LIMIT 1',
  )
  return r!
}

test('rekomendasi: AI tak dikonfigurasi → 200 data null AI_TIDAK_TERSEDIA + riwayat gagal terekam', async () => {
  await denganAI(undefined, 8000, async () => {
    const r = await panggil('POST', '/rekomendasi', {
      body: { mood: 'biasa', tingkatPedas: 1, anggaran: 20000 },
    })
    assert.equal(r.status, 200)
    assert.equal(r.json.data, null)
    assert.equal(r.json.kodeAlasan, 'AI_TIDAK_TERSEDIA')
    assert.match(r.json.alasan, /pilih menu sendiri/)

    const rj = await riwayatTerakhir()
    assert.equal(rj.sumber_model, 'gagal')
    assert.equal(rj.kode_alasan, 'AI_TIDAK_TERSEDIA')
    assert.equal(rj.mood, 'biasa')
    assert.equal(rj.anggaran, 20000)
  })
})

test('rekomendasi: masukan salah → 400 dengan rincian field', async () => {
  const mood = await panggil('POST', '/rekomendasi', {
    body: { mood: 'tidak-ada', tingkatPedas: 1, anggaran: 15000 },
  })
  assert.equal(mood.status, 400)
  assert.equal(mood.json.galat.rincian[0].field, 'mood')

  const pedas = await panggil('POST', '/rekomendasi', {
    body: { mood: 'biasa', tingkatPedas: 5, anggaran: 15000 },
  })
  assert.equal(pedas.status, 400)
  assert.equal(pedas.json.galat.rincian[0].field, 'tingkatPedas')

  const anggaran = await panggil('POST', '/rekomendasi', {
    body: { mood: 'biasa', tingkatPedas: 1, anggaran: -1000 },
  })
  assert.equal(anggaran.status, 400)
  assert.equal(anggaran.json.galat.rincian[0].field, 'anggaran')
})

test('rekomendasi (simulasi K9 turun): anggaran di bawah menu termurah → ANGGARAN_TERLALU_RENDAH tanpa memanggil AI', async () => {
  await denganK9Turun(async () => {
    await denganAI('http://127.0.0.1:1', 8000, async () => {
      const r = await panggil('POST', '/rekomendasi', {
        body: { mood: 'sedih', tingkatPedas: 0, anggaran: 1000 },
      })
      assert.equal(r.status, 200)
      assert.equal(r.json.data, null)
      assert.equal(r.json.kodeAlasan, 'ANGGARAN_TERLALU_RENDAH')
      assert.match(r.json.alasan, /terlalu kecil/)
      const rj = await riwayatTerakhir()
      assert.equal(rj.kode_alasan, 'ANGGARAN_TERLALU_RENDAH')
    })
  })
})

test('rekomendasi (simulasi K9 turun): sayur habis semua → MENU_TIDAK_CUKUP; dipulihkan setelahnya', async () => {
  await denganK9Turun(async () => {
    await denganAI('http://127.0.0.1:1', 8000, async () => {
      try {
        assert.equal((await owner('PATCH', '/menu/S07', { tersedia: false })).status, 200)
        const r = await panggil('POST', '/rekomendasi', {
          body: { mood: 'biasa', tingkatPedas: 1, anggaran: 15000 },
        })
        assert.equal(r.json.kodeAlasan, 'MENU_TIDAK_CUKUP')
      } finally {
        assert.equal((await owner('PATCH', '/menu/S07', { tersedia: true })).status, 200)
      }
    })
  })
})

test('rekomendasi (simulasi K9 turun): jawaban AI sah → sukses setelah pemeriksaan ulang; riwayat sukses terekam', async () => {
  const server = await serverAI({ items: [{ menu_id: 'L05' }, { menu_id: 'S07' }], sumber_model: 'fine-tune', alasan: 'Kombinasi uji.' })
  try {
    await denganK9Turun(async () => {
      await denganAI(server.url, 8000, async () => {
        const r = await panggil('POST', '/rekomendasi', {
          body: { nomorMeja: 'A01', mood: 'biasa', tingkatPedas: 1, anggaran: 20000 },
        })
        assert.equal(r.status, 200)
        assert.notEqual(r.json.data, null)
        assert.deepEqual(
          r.json.data.items.map((x: { menuId: string }) => x.menuId),
          ['L05', 'S07'],
        )
        assert.equal(r.json.data.totalHarga, 14500)
        assert.equal(r.json.data.sumberModel, 'fine-tune')
        assert.ok(r.json.data.riwayatId > 0)

        const rj = await riwayatTerakhir()
        assert.equal(rj.sumber_model, 'fine-tune')
        assert.equal(rj.kode_alasan, null)
        assert.equal(rj.total_harga, 14500)
        assert.equal(r.json.data.pilihan.length, 1)
      })
    })
  } finally {
    await server.tutup()
  }
})

test('rekomendasi (simulasi K9 turun): jawaban AI 3 kombinasi sah -> seluruh pilihan diverifikasi dan dikembalikan', async () => {
  const server = await serverAI({
    items: [{ menu_id: 'L05' }, { menu_id: 'S07' }],
    sumber_model: 'llm',
    alasan: 'Alasan paket 1.',
    rekomendasi: [
      { items: [{ menu_id: 'L05' }, { menu_id: 'S07' }], sumber_model: 'llm', alasan: 'Alasan paket 1.' },
      { items: [{ menu_id: 'L02' }, { menu_id: 'S07' }], sumber_model: 'llm', alasan: 'Alasan paket 2.' },
      { items: [{ menu_id: 'L01' }, { menu_id: 'S07' }], sumber_model: 'fine-tune', alasan: 'Alasan paket 3.' },
    ],
  })
  try {
    await denganK9Turun(async () => {
      await denganAI(server.url, 8000, async () => {
        const r = await panggil('POST', '/rekomendasi', {
          body: { nomorMeja: 'A01', mood: 'capek', tingkatPedas: 1, anggaran: 20000 },
        })
        assert.equal(r.status, 200)
        assert.notEqual(r.json.data, null)
        assert.equal(r.json.data.pilihan.length, 3)
        assert.equal(r.json.data.pilihan[0].alasan, 'Alasan paket 1.')
        assert.equal(r.json.data.pilihan[1].alasan, 'Alasan paket 2.')
        assert.equal(r.json.data.pilihan[2].alasan, 'Alasan paket 3.')
        assert.equal(r.json.data.pilihan[0].totalHarga, 14500)
      })
    })
  } finally {
    await server.tutup()
  }
})

test('rekomendasi (simulasi K9 turun): jawaban AI memuat menu tak dikenal → AI_TIDAK_TERSEDIA setelah pemeriksaan ulang', async () => {
  const server = await serverAI({ items: [{ menu_id: 'L99' }], sumber_model: 'llm' })
  try {
    await denganK9Turun(async () => {
      await denganAI(server.url, 8000, async () => {
        const r = await panggil('POST', '/rekomendasi', {
          body: { mood: 'biasa', tingkatPedas: 1, anggaran: 20000 },
        })
        assert.equal(r.status, 200)
        assert.equal(r.json.data, null)
        assert.equal(r.json.kodeAlasan, 'AI_TIDAK_TERSEDIA')
        const rj = await riwayatTerakhir()
        assert.equal(rj.sumber_model, 'gagal')
      })
    })
  } finally {
    await server.tutup()
  }
})

test('rekomendasi (simulasi K9 turun): jawaban AI melebihi anggaran → AI_TIDAK_TERSEDIA (hasil gagal pemeriksaan)', async () => {
  const server = await serverAI({ items: [{ menu_id: 'L06', jumlah: 1 }, { menu_id: 'S05', jumlah: 1 }], sumber_model: 'llm' })
  try {
    await denganK9Turun(async () => {
      await denganAI(server.url, 8000, async () => {
        const r = await panggil('POST', '/rekomendasi', {
          body: { mood: 'biasa', tingkatPedas: 1, anggaran: 15000 },
        })
        assert.equal(r.json.data, null)
        assert.equal(r.json.kodeAlasan, 'AI_TIDAK_TERSEDIA')
      })
    })
  } finally {
    await server.tutup()
  }
})

test('rekomendasi (simulasi K9 turun): AI lambat melewati batas waktu → AI_TIDAK_TERSEDIA', async () => {
  const server = await serverAI({ items: [{ menu_id: 'L05' }, { menu_id: 'S07' }] }, 400)
  try {
    await denganK9Turun(async () => {
      await denganAI(server.url, 100, async () => {
        const r = await panggil('POST', '/rekomendasi', {
          body: { mood: 'biasa', tingkatPedas: 1, anggaran: 20000 },
        })
        assert.equal(r.status, 200)
        assert.equal(r.json.data, null)
        assert.equal(r.json.kodeAlasan, 'AI_TIDAK_TERSEDIA')
      })
    })
  } finally {
    await server.tutup()
  }
})

// ===== POST /chat =====

test('chat: pesan kosong atau melebihi 500 karakter → 400 dengan rincian field', async () => {
  const kosong = await panggil('POST', '/chat', {
    body: { pesan: '   ' },
  })
  assert.equal(kosong.status, 400)
  assert.equal(kosong.json.galat.kode, 'MASUKAN_TIDAK_SAH')
  assert.equal(kosong.json.galat.rincian[0].field, 'pesan')

  const panjang = await panggil('POST', '/chat', {
    body: { pesan: 'a'.repeat(501) },
  })
  assert.equal(panjang.status, 400)
  assert.equal(panjang.json.galat.kode, 'MASUKAN_TIDAK_SAH')
  assert.equal(panjang.json.galat.rincian[0].field, 'pesan')
})

test('chat: AI tak dikonfigurasi → 200 fallback sumberModel gagal tanpa error', async () => {
  await denganAI(undefined, 8000, async () => {
    const r = await panggil('POST', '/chat', {
      body: { pesan: 'Lagi capek, budget 15rb' },
    })
    assert.equal(r.status, 200)
    assert.equal(r.json.data.sumberModel, 'gagal')
    assert.equal(r.json.data.preferensi, null)
    assert.deepEqual(r.json.data.pilihan, [])
  })
})

test('chat: jawaban AI sah → paket diverifikasi ulang terhadap DB dan paket melampaui anggaran disaring', async () => {
  const server = await serverAI({
    balasan: 'Ini rekomendasi hangat untukmu.',
    sumber_model: 'llm',
    preferensi: { mood: 'capek', tingkat_pedas: 0, anggaran: 15000 },
    rekomendasi: [
      { items: [{ menu_id: 'L05' }, { menu_id: 'S07' }], sumber_model: 'llm', alasan: 'Paket cocok.' },
      { items: [{ menu_id: 'L06' }, { menu_id: 'S05' }], sumber_model: 'llm', alasan: 'Terlalu mahal.' },
      { items: [{ menu_id: 'L99' }, { menu_id: 'S07' }], sumber_model: 'llm', alasan: 'Menu tidak ada.' },
    ],
  })
  try {
    await denganAI(server.url, 8000, async () => {
      const r = await panggil('POST', '/chat', {
        body: { pesan: 'Lagi capek, tidak pedas, budget 15rb' },
      })
      assert.equal(r.status, 200)
      assert.equal(r.json.data.balasan, 'Ini rekomendasi hangat untukmu.')
      assert.equal(r.json.data.sumberModel, 'llm')
      assert.deepEqual(r.json.data.preferensi, { mood: 'capek', tingkatPedas: 0, anggaran: 15000 })
      assert.equal(r.json.data.pilihan.length, 1)
      assert.equal(r.json.data.pilihan[0].totalHarga, 14500)
      assert.equal(r.json.data.pilihan[0].alasan, 'Paket cocok.')
    })
  } finally {
    await server.tutup()
  }
})

// ===== POST /auth/login =====

test('login: kredensial sah → 200 token JWT yang dipakai endpoint pemilik', async () => {
  const r = await panggil('POST', '/auth/login', {
    body: { username: 'pemilik-uji', password: 'sandi-uji' },
  })
  assert.equal(r.status, 200)
  assert.ok(r.json.data.token.length > 20)
  assert.match(r.json.data.kedaluwarsaPada, /^\d{4}-\d{2}-\d{2}T/)
  assert.equal(r.json.data.admin.username, 'pemilik-uji')

  const daftar = await panggil('GET', '/pesanan', { token: r.json.data.token })
  assert.equal(daftar.status, 200)
})

test('login: password salah dan username tidak dikenal → 401', async () => {
  const sandiSalah = await panggil('POST', '/auth/login', {
    body: { username: 'pemilik-uji', password: 'bukan-sandi' },
  })
  assert.equal(sandiSalah.status, 401)
  assert.equal(sandiSalah.json.galat.kode, 'TANPA_HAK')

  const userSalah = await panggil('POST', '/auth/login', {
    body: { username: 'tidak-ada', password: 'sandi-uji' },
  })
  assert.equal(userSalah.status, 401)
})

test('login: body kosong → 400 dengan rincian', async () => {
  const r = await panggil('POST', '/auth/login', { body: {} })
  assert.equal(r.status, 400)
  const fields = r.json.galat.rincian.map((x: { field: string }) => x.field)
  assert.ok(fields.includes('username') && fields.includes('password'))
})
