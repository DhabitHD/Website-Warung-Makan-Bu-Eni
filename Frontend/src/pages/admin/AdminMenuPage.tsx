import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { CategoryChip } from '@/components/shared/CategoryChip'
import { EmptyState } from '@/components/shared/EmptyState'
import { KeadaanData } from '@/components/shared/KeadaanData'
import { SearchInput } from '@/components/shared/SearchInput'
import { useDaftarMenu, useHapusMenu, useUbahMenu } from '@/features/menu/hooks/useMenu'
import { apakahTersedia } from '@/features/menu/lib/ketersediaan'
import { formatRupiah } from '@/lib/currency'
import { cn } from '@/lib/utils'
import { pesanGalat } from '@/services/api'
import type { FilterKategori, MenuItem } from '@/types/menu'

const FILTERS: FilterKategori[] = ['semua', 'lauk', 'sayur']

/** Baris aksi tabel/kartu: ubah, status, hapus (dengan konfirmasi sebaris). */
interface BarisAksiProps {
  menu: MenuItem
  konfirmasiHapus: boolean
  sedangProses: boolean
  onMintaHapus: () => void
  onBatalkanHapus: () => void
  onUbahKetersediaan: () => void
  onHapus: () => void
}

function BarisAksi({
  menu,
  konfirmasiHapus,
  sedangProses,
  onMintaHapus,
  onBatalkanHapus,
  onUbahKetersediaan,
  onHapus,
}: BarisAksiProps) {
  const tersedia = apakahTersedia(menu)

  if (konfirmasiHapus) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">Hapus menu ini?</span>
        <button
          type="button"
          onClick={onHapus}
          disabled={sedangProses}
          className="rounded-lg bg-destructive px-3 py-1.5 font-medium text-destructive-foreground transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destructive disabled:opacity-60"
        >
          Hapus
        </button>
        <button
          type="button"
          onClick={onBatalkanHapus}
          disabled={sedangProses}
          className="rounded-lg border border-border px-3 py-1.5 font-medium text-ink transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60"
        >
          Batal
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={onUbahKetersediaan}
        disabled={sedangProses}
        aria-pressed={tersedia}
        aria-label={`Ubah ketersediaan ${menu.nama}`}
        title="Klik untuk mengubah ketersediaan"
        className="disabled:opacity-60"
      >
        <Badge variant={tersedia ? 'brand' : 'muted'} className="cursor-pointer">
          {tersedia ? 'Tersedia' : 'Habis'}
        </Badge>
      </button>

      <Link
        to={`/admin/menu/${menu.id}/edit`}
        aria-label={`Ubah ${menu.nama}`}
        className="flex size-8 items-center justify-center rounded-lg border border-border text-ink transition-colors hover:border-brand hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <Pencil className="size-4" aria-hidden="true" />
      </Link>

      <button
        type="button"
        onClick={onMintaHapus}
        disabled={sedangProses}
        aria-label={`Hapus ${menu.nama}`}
        className="flex size-8 items-center justify-center rounded-lg border border-border text-ink transition-colors hover:border-destructive hover:text-destructive focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destructive disabled:opacity-60"
      >
        <Trash2 className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
}

/** Thumbnail foto menu — inisial teks bila gambar gagal dimuat. */
function FotoMini({ menu }: { menu: MenuItem }) {
  const [gagal, setGagal] = useState(false)
  return (
    <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-placeholder text-[0.6rem] text-muted-foreground">
      {gagal ? (
        menu.foto.replace(/\.[^.]+$/, '').slice(0, 2).toUpperCase()
      ) : (
        <img
          src={`/foto-menu/${menu.foto}`}
          alt=""
          loading="lazy"
          onError={() => setGagal(true)}
          className="size-full object-cover"
        />
      )}
    </div>
  )
}

/** Kelola Menu — CRUD menu, harga, dan ketersediaan (Fase 2, MILIK LEAD). */
export function AdminMenuPage() {
  const { data, isLoading, isError, error, refetch } = useDaftarMenu()
  const items = useMemo(() => data ?? [], [data])
  const [pencarian, setPencarian] = useState('')
  const [kategori, setKategori] = useState<FilterKategori>('semua')
  const [idHapus, setIdHapus] = useState<string | null>(null)
  const [pesanAksi, setPesanAksi] = useState<string | null>(null)

  const ubahKetersediaan = useUbahMenu({
    onError: (galat) => setPesanAksi(pesanGalat(galat)),
  })
  const hapus = useHapusMenu({
    onSuccess: () => setIdHapus(null),
    onError: (galat) => setPesanAksi(pesanGalat(galat)),
  })

  const hasil = useMemo(() => {
    const kata = pencarian.trim().toLowerCase()
    return items.filter((menu) => {
      const cocokKategori = kategori === 'semua' || menu.kategori === kategori
      const cocokPencarian = kata === '' || menu.nama.toLowerCase().includes(kata)
      return cocokKategori && cocokPencarian
    })
  }, [items, pencarian, kategori])

  const jumlahKategori = (kat: Exclude<FilterKategori, 'semua'>) =>
    items.filter((menu) => menu.kategori === kat).length

  const sedangProses = ubahKetersediaan.isPending || hapus.isPending

  const tanganiUbahKetersediaan = (menu: MenuItem) => {
    setPesanAksi(null)
    ubahKetersediaan.mutate({ id: menu.id, payload: { tersedia: !apakahTersedia(menu) } })
  }

  const tanganiHapus = (id: string) => {
    setPesanAksi(null)
    hapus.mutate(id)
  }

  return (
    <div>
      {/* ── Kepala halaman ──────────────────────────────── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-medium text-ink">Kelola Menu</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {items.length} menu terdaftar ·{' '}
            <span className="text-ink">{jumlahKategori('lauk')} lauk</span> ·{' '}
            <span className="text-ink">{jumlahKategori('sayur')} sayur</span>
          </p>
        </div>
        <Link to="/admin/menu/baru" className="btn-accent w-full sm:w-auto">
          <Plus className="size-4" aria-hidden="true" />
          Tambah menu
        </Link>
      </div>

      {pesanAksi && (
        <div
          role="alert"
          className="mt-5 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          {pesanAksi}
        </div>
      )}

      {/* ── Filter ──────────────────────────────────────── */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1" role="group" aria-label="Filter kategori">
          {FILTERS.map((filter) => (
            <CategoryChip
              key={filter}
              kategori={filter}
              aktif={kategori === filter}
              onSelect={setKategori}
            />
          ))}
        </div>
        <SearchInput value={pencarian} onChange={setPencarian} className="sm:w-64" />
      </div>

      {/* ── Data ────────────────────────────────────────── */}
      {isLoading && (
        <div className="mt-8">
          <KeadaanData jenis="memuat" pesanMuat="Memuat menu..." />
        </div>
      )}

      {isError && (
        <div className="mt-8">
          <KeadaanData jenis="galat" pesan={pesanGalat(error)} onCobaLagi={() => refetch()} />
        </div>
      )}

      {!isLoading &&
        !isError &&
        (hasil.length === 0 ? (
          <div className="mt-8">
            <EmptyState
              judul="Menu tidak ditemukan"
              deskripsi={
                pencarian
                  ? `Tidak ada menu yang cocok dengan "${pencarian}".`
                  : 'Belum ada menu pada filter ini.'
              }
            />
          </div>
        ) : (
          <>
            {/* Tabel — layar besar */}
            <div className="mt-6 hidden rounded-xl border border-border bg-surface shadow-card lg:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Menu</TableHead>
                    <TableHead>Kategori</TableHead>
                    <TableHead>Harga</TableHead>
                    <TableHead className="text-right">Status &amp; Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {hasil.map((menu) => (
                    <TableRow key={menu.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <FotoMini menu={menu} />
                          <div className="min-w-0">
                            <p className="font-semibold text-ink">{menu.nama}</p>
                            <p className="truncate text-xs text-muted-foreground">{menu.foto}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="capitalize">
                          {menu.kategori}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-medium whitespace-nowrap text-ink">
                        Rp{formatRupiah(menu.harga)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end">
                          <BarisAksi
                            menu={menu}
                            konfirmasiHapus={idHapus === menu.id}
                            sedangProses={sedangProses}
                            onMintaHapus={() => setIdHapus(menu.id)}
                            onBatalkanHapus={() => setIdHapus(null)}
                            onUbahKetersediaan={() => tanganiUbahKetersediaan(menu)}
                            onHapus={() => tanganiHapus(menu.id)}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Kartu — layar kecil */}
            <ul className="mt-6 flex flex-col gap-4 lg:hidden">
              {hasil.map((menu) => {
                const tersedia = apakahTersedia(menu)
                return (
                  <li
                    key={menu.id}
                    className={cn(
                      'rounded-xl border border-border bg-surface p-4 shadow-card',
                      !tersedia && 'opacity-75',
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <FotoMini menu={menu} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-ink">{menu.nama}</p>
                          <Badge variant="outline" className="capitalize">
                            {menu.kategori}
                          </Badge>
                        </div>
                        <p className="mt-1 text-sm font-medium text-ink">
                          Rp{formatRupiah(menu.harga)}
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 border-t border-border pt-3">
                      <BarisAksi
                        menu={menu}
                        konfirmasiHapus={idHapus === menu.id}
                        sedangProses={sedangProses}
                        onMintaHapus={() => setIdHapus(menu.id)}
                        onBatalkanHapus={() => setIdHapus(null)}
                        onUbahKetersediaan={() => tanganiUbahKetersediaan(menu)}
                        onHapus={() => tanganiHapus(menu.id)}
                      />
                    </div>
                  </li>
                )
              })}
            </ul>
          </>
        ))}
    </div>
  )
}
