import { ClipboardList, Clock, TrendingDown, TrendingUp, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { KartuStatistik } from '@/features/checkout/components/admin/KartuStatistik'
import { KeadaanData } from '@/components/shared/KeadaanData'
import { TabelPesanan } from '@/features/checkout/components/admin/TabelPesanan'
import { useDaftarPesanan } from '@/features/checkout/hooks/usePesanan'
import { tanggalHariIni, tanggalLokal } from '@/features/checkout/lib/pesanan'
import { formatRupiahFull } from '@/lib/currency'
import { pesanGalat } from '@/services/api'
import {
  useMenuTerlaris,
  usePolaJam,
  useRekap,
} from '@/features/keuangan/hooks/useKeuangan'
import { LABEL_PERIODE, type OpsiPeriode } from '@/features/keuangan/lib/periode'
import { cn } from '@/lib/utils'

const OPSI_PERIODE: OpsiPeriode[] = ['hari', '7hari', 'bulan']

/** Halaman awal /admin — ringkasan pesanan, rekap keuangan, dan pola penjualan. */
export function AdminOverviewPage() {
  const [opsiPeriode, setOpsiPeriode] = useState<OpsiPeriode>('hari')
  const { data, isLoading, isError, error, refetch } = useDaftarPesanan()
  const pesanan = useMemo(() => data ?? [], [data])

  const rekap = useRekap(opsiPeriode)
  const terlaris = useMenuTerlaris(opsiPeriode)
  const polaJam = usePolaJam(opsiPeriode)

  const tinggiMaksimal = Math.max(1, ...(polaJam.data ?? []).map((x) => x.jumlahPesanan))
  const TINGGI_BATANG_PX = 120

  const ringkasan = useMemo(() => {
    const hariIni = pesanan.filter(
      (item) => item.status !== 'batal' && tanggalLokal(item.dibuatPada) === tanggalHariIni(),
    )
    const aktif = pesanan.filter(
      (item) => item.status === 'masuk' || item.status === 'diproses',
    )
    const belumDibayar = pesanan.filter(
      (item) => item.status !== 'batal' && item.pembayaran === 'belum',
    )
    return {
      jumlahHariIni: hariIni.length,
      aktif: aktif.length,
      belumDibayar: belumDibayar.length,
    }
  }, [pesanan])

  const terbaru = useMemo(() => pesanan.slice(0, 5), [pesanan])

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-medium text-ink">Dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Ringkasan pesanan, rekap keuangan, dan pola penjualan.
          </p>
        </div>
        <div className="flex gap-1 rounded-xl border border-border bg-surface p-1 shadow-card">
          {OPSI_PERIODE.map((opsi) => (
            <button
              key={opsi}
              type="button"
              onClick={() => setOpsiPeriode(opsi)}
              aria-pressed={opsiPeriode === opsi}
              className={cn(
                'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                opsiPeriode === opsi
                  ? 'bg-brand text-surface'
                  : 'text-muted-foreground hover:text-ink',
              )}
            >
              {LABEL_PERIODE[opsi]}
            </button>
          ))}
        </div>
      </div>

      {/* Rekap keuangan per periode — dari GET /rekap */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KartuStatistik
          label="Pemasukan"
          nilai={formatRupiahFull(rekap.data?.pemasukan ?? 0)}
          keterangan={`Hanya pesanan dibayar (${rekap.data?.jumlahPesananDibayar ?? 0} pesanan)`}
          ikon={<TrendingUp className="size-5" aria-hidden="true" />}
        />
        <KartuStatistik
          label="Pengeluaran"
          nilai={formatRupiahFull(rekap.data?.pengeluaran ?? 0)}
          keterangan="Catatan pengeluaran pemilik"
          ikon={<TrendingDown className="size-5" aria-hidden="true" />}
        />
        <KartuStatistik
          label="Saldo arus kas"
          nilai={formatRupiahFull(rekap.data?.saldoArusKas ?? 0)}
          keterangan="Pemasukan − pengeluaran (bukan laba bersih)"
          ikon={<Wallet className="size-5" aria-hidden="true" />}
        />
        <KartuStatistik
          label="Pesanan masuk"
          nilai={rekap.data?.jumlahPesananMasuk ?? 0}
          keterangan="Dibuat dalam periode, tidak termasuk batal"
          ikon={<ClipboardList className="size-5" aria-hidden="true" />}
        />
      </div>

      {/* Ringkasan pesanan berjalan — dari daftar pesanan */}
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KartuStatistik
          label="Pesanan hari ini"
          nilai={ringkasan.jumlahHariIni}
          keterangan="Tidak termasuk pesanan dibatalkan"
          ikon={<Clock className="size-5" aria-hidden="true" />}
        />
        <KartuStatistik
          label="Pesanan aktif"
          nilai={ringkasan.aktif}
          keterangan="Masuk atau sedang diproses"
          ikon={<ClipboardList className="size-5" aria-hidden="true" />}
        />
        <KartuStatistik
          label="Belum dibayar"
          nilai={ringkasan.belumDibayar}
          keterangan="Perlu ditandai saat pelanggan membayar"
          ikon={<Wallet className="size-5" aria-hidden="true" />}
        />
      </div>

      {rekap.isLoading && (
        <div className="mt-6">
          <KeadaanData jenis="memuat" pesanMuat="Memuat rekap..." />
        </div>
      )}

      {rekap.isError && (
        <div className="mt-6">
          <KeadaanData jenis="galat" pesan={pesanGalat(rekap.error)} onCobaLagi={() => rekap.refetch()} />
        </div>
      )}

      {!rekap.isLoading && !rekap.isError && rekap.data && (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2">
          {/* Menu terlaris */}
          <section aria-labelledby="menu-terlaris" className="rounded-xl border border-border bg-surface p-5 shadow-card">
            <h2 id="menu-terlaris" className="font-display text-2xl font-medium text-ink">
              Menu terlaris
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Berdasarkan pesanan dibayar dalam periode ini.
            </p>
            {(terlaris.data ?? []).length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">
                Belum ada penjualan dalam periode ini.
              </p>
            ) : (
              <ol className="mt-4 space-y-3">
                {(terlaris.data ?? []).map((item, indeks) => (
                  <li key={item.nama} className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="flex items-baseline gap-2">
                      <span className="font-display font-medium text-accent">
                        {String(indeks + 1).padStart(2, '0')}
                      </span>
                      <span className="font-medium text-ink">{item.nama}</span>
                    </span>
                    <span className="shrink-0 text-muted-foreground">
                      {item.jumlahTerjual} porsi · {formatRupiahFull(item.omzet)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {/* Pola jam pesanan masuk */}
          <section aria-labelledby="pola-jam" className="rounded-xl border border-border bg-surface p-5 shadow-card">
            <h2 id="pola-jam" className="font-display text-2xl font-medium text-ink">
              Pola jam pesanan masuk
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Waktu pesanan masuk (WIB) sebagai bahan menilai jam ramai.
            </p>
            {(polaJam.data ?? []).length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">
                Belum ada pesanan dalam periode ini.
              </p>
            ) : (
              <div className="mt-6 flex items-end gap-3">
                {(polaJam.data ?? []).map((item) => (
                  <div key={item.jam} className="flex flex-1 flex-col items-center gap-1">
                    <span className="text-[0.65rem] text-muted-foreground">
                      {item.jumlahPesanan}
                    </span>
                    <div
                      className="w-full max-w-16 rounded-t-md bg-brand/80"
                      style={{
                        height: `${Math.max(
                          4,
                          Math.round((item.jumlahPesanan / tinggiMaksimal) * TINGGI_BATANG_PX),
                        )}px`,
                      }}
                      aria-hidden="true"
                    />
                    <span className="text-[0.65rem] text-muted-foreground">{item.jam}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {isLoading && (
        <div className="mt-6">
          <KeadaanData jenis="memuat" pesanMuat="Memuat pesanan..." />
        </div>
      )}

      {isError && (
        <div className="mt-6">
          <KeadaanData jenis="galat" pesan={pesanGalat(error)} onCobaLagi={() => refetch()} />
        </div>
      )}

      {!isLoading && !isError && (
        <section aria-labelledby="pesanan-terbaru" className="mt-8">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="pesanan-terbaru" className="font-display text-2xl font-medium text-ink">
                Pesanan terbaru
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Lima pesanan terakhir yang masuk, termasuk yang sudah selesai.
              </p>
            </div>
            <Link to="/admin/pesanan" className="text-sm font-medium text-brand hover:underline">
              Semua pesanan
            </Link>
          </div>
          <TabelPesanan pesanan={terbaru} />
        </section>
      )}
    </div>
  )
}
