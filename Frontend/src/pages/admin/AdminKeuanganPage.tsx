import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Trash2, Wallet } from 'lucide-react'
import { KartuStatistik } from '@/features/checkout/components/admin/KartuStatistik'
import { KeadaanData } from '@/components/shared/KeadaanData'
import { EmptyState } from '@/components/shared/EmptyState'
import {
  useDaftarPengeluaran,
  useHapusPengeluaran,
  useRekapRentang,
} from '@/features/keuangan/hooks/useKeuangan'
import { formatRupiahFull } from '@/lib/currency'
import { tanggalHariIni } from '@/features/checkout/lib/pesanan'
import { pesanGalat } from '@/services/api'

/** Halaman /admin/keuangan — rekap keuangan per periode + catatan pengeluaran. */
export function AdminKeuanganPage() {
  const [dari, setDari] = useState(`${tanggalHariIni().slice(0, 7)}-01`)
  const [sampai, setSampai] = useState(tanggalHariIni())
  const [dipakai, setDipakai] = useState({ dari, sampai })
  const [idHapus, setIdHapus] = useState<number | null>(null)

  const rekap = useRekapRentang(dipakai.dari, dipakai.sampai)
  const daftar = useDaftarPengeluaran(dipakai.dari, dipakai.sampai)
  const hapus = useHapusPengeluaran({
    selesai: () => setIdHapus(null),
  })

  const pengeluaran = daftar.data ?? []
  const sedangMemuat = rekap.isLoading || daftar.isLoading
  const galat = (rekap.isError ? pesanGalat(rekap.error) : null) ?? (daftar.isError ? pesanGalat(daftar.error) : null)

  const terapkan = () => setDipakai({ dari, sampai })

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-medium text-ink">Keuangan</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Rekap pemasukan dan pengeluaran per periode — pemasukan hanya dari pesanan dibayar.
          </p>
        </div>
        <Link to="/admin/pengeluaran/baru" className="btn-accent w-full sm:w-auto">
          <Plus className="size-4" aria-hidden="true" />
          Catat pengeluaran
        </Link>
      </div>

      {/* Filter periode */}
      <div className="mt-6 flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-card sm:flex-row sm:items-end">
        <div className="flex flex-1 flex-col gap-1.5">
          <label htmlFor="keuangan-dari" className="text-xs font-medium text-ink">
            Dari
          </label>
          <input
            id="keuangan-dari"
            type="date"
            value={dari}
            onChange={(event) => setDari(event.target.value)}
            className="flex h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none"
          />
        </div>
        <div className="flex flex-1 flex-col gap-1.5">
          <label htmlFor="keuangan-sampai" className="text-xs font-medium text-ink">
            Sampai
          </label>
          <input
            id="keuangan-sampai"
            type="date"
            value={sampai}
            onChange={(event) => setSampai(event.target.value)}
            className="flex h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none"
          />
        </div>
        <button type="button" onClick={terapkan} className="btn-outline h-11 w-full px-5 sm:w-auto">
          Tampilkan
        </button>
      </div>

      {sedangMemuat && (
        <div className="mt-6">
          <KeadaanData jenis="memuat" pesanMuat="Memuat rekap..." />
        </div>
      )}

      {galat && (
        <div className="mt-6">
          <KeadaanData
            jenis="galat"
            pesan={galat}
            onCobaLagi={() => {
              rekap.refetch()
              daftar.refetch()
            }}
          />
        </div>
      )}

      {!sedangMemuat && !galat && rekap.data && (
        <>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KartuStatistik
              label="Pemasukan"
              nilai={formatRupiahFull(rekap.data.pemasukan)}
              keterangan={`Hanya pesanan dibayar (${rekap.data.jumlahPesananDibayar} pesanan)`}
              ikon={<Wallet className="size-5" aria-hidden="true" />}
            />
            <KartuStatistik
              label="Pengeluaran"
              nilai={formatRupiahFull(rekap.data.pengeluaran)}
              keterangan="Catatan pengeluaran pemilik"
            />
            <KartuStatistik
              label="Saldo arus kas"
              nilai={formatRupiahFull(rekap.data.saldoArusKas)}
              keterangan="Pemasukan − pengeluaran (bukan laba bersih)"
            />
            <KartuStatistik
              label="Pesanan masuk"
              nilai={rekap.data.jumlahPesananMasuk}
              keterangan="Pesanan dibuat dalam periode, termasuk belum dibayar"
            />
          </div>

          {/* Daftar pengeluaran */}
          <section aria-labelledby="daftar-pengeluaran" className="mt-8">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="daftar-pengeluaran" className="font-display text-2xl font-medium text-ink">
                  Pengeluaran
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Catatan pengeluaran dalam periode {dipakai.dari} s/d {dipakai.sampai}.
                </p>
              </div>
            </div>

            {pengeluaran.length === 0 ? (
              <EmptyState
                judul="Belum ada pengeluaran"
                deskripsi="Catat pengeluaran pertama untuk mulai menghitung saldo arus kas."
              />
            ) : (
              <div className="rounded-xl border border-border bg-surface shadow-card">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase">
                        Tanggal
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase">
                        Keterangan
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-semibold text-muted-foreground uppercase">
                        Nominal
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-semibold text-muted-foreground uppercase">
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pengeluaran.map((item) => (
                      <tr key={item.id} className="border-b border-border last:border-0">
                        <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                          {item.tanggal}
                        </td>
                        <td className="px-4 py-3 font-medium text-ink">{item.keterangan}</td>
                        <td className="px-4 py-3 text-right font-medium whitespace-nowrap text-ink">
                          Rp{formatRupiahFull(item.nominal)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {idHapus === item.id ? (
                            <span className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => hapus.mutate(item.id)}
                                className="rounded-lg bg-destructive px-3 py-1.5 text-xs font-medium text-destructive-foreground transition-colors hover:opacity-90"
                              >
                                {hapus.isPending ? 'Menghapus…' : 'Hapus'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setIdHapus(null)}
                                className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-ink hover:bg-secondary"
                              >
                                Batal
                              </button>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-2">
                              <Link
                                to={`/admin/pengeluaran/${item.id}/edit`}
                                className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-brand hover:text-brand"
                              >
                                Ubah
                              </Link>
                              <button
                                type="button"
                                onClick={() => setIdHapus(item.id)}
                                aria-label={`Hapus ${item.keterangan}`}
                                className="rounded-lg border border-border p-1.5 text-muted-foreground transition-colors hover:border-destructive hover:text-destructive"
                              >
                                <Trash2 className="size-4" aria-hidden="true" />
                              </button>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
