import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { Check, Loader2, Plus, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { useCartStore } from '@/features/cart/store/cart-store'
import { useDaftarMenu } from '@/features/menu/hooks/useMenu'
import { formatRupiah, formatRupiahFull } from '@/lib/currency'
import { cn } from '@/lib/utils'
import { labelMood, pesanKodeAlasan, MOOD } from '../lib/rekomendasi'
import { rekomendasiSchema, type RekomendasiFormValues } from '../schemas/rekomendasi'
import { mintaRekomendasi } from '../services/rekomendasi.service'
import type { PaketRekomendasi, TanggapanRekomendasi } from '../types'

const KELAS_SELECT =
  'h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none aria-invalid:border-destructive'
const KELAS_INPUT =
  'h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none aria-invalid:border-destructive'

function PesanError({ id, pesan }: { id: string; pesan?: string }) {
  if (!pesan) return null
  return (
    <p id={id} role="alert" className="text-xs font-medium text-destructive">
      {pesan}
    </p>
  )
}

interface RekomendasiFormProps {
  nomorMeja: string
}

/**
 * Form rekomendasi kombinasi menu di halaman keranjang.
 * Hasilnya bisa langsung ditambahkan ke keranjang lalu diubah jumlahnya sebelum checkout.
 */
export function RekomendasiForm({ nomorMeja }: RekomendasiFormProps) {
  const { data: menuData, isLoading: menuLoading } = useDaftarMenu()
  const menu = menuData ?? []
  const tambah = useCartStore((state) => state.tambah)
  const [ditambahkan, setDitambahkan] = useState<string[]>([])

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RekomendasiFormValues>({
    resolver: zodResolver(rekomendasiSchema),
    defaultValues: { mood: 'biasa', tingkatPedas: 1, anggaran: 15000 },
  })

  const mutasi = useMutation({
    mutationFn: (values: RekomendasiFormValues) =>
      mintaRekomendasi({
        nomorMeja: nomorMeja || undefined,
        mood: values.mood,
        tingkatPedas: values.tingkatPedas as 0 | 1 | 2,
        anggaran: values.anggaran,
      }),
    onSuccess: () => setDitambahkan([]),
  })

  const hasil: TanggapanRekomendasi | undefined = mutasi.data
  const daftarPaket: PaketRekomendasi[] = hasil?.data
    ? hasil.data.pilihan && hasil.data.pilihan.length > 0
      ? hasil.data.pilihan
      : [
          {
            items: hasil.data.items,
            totalHarga: hasil.data.totalHarga,
            alasan: hasil.data.alasan,
            sumberModel: hasil.data.sumberModel,
          },
        ]
    : []
  const menuUrl = nomorMeja ? `/menu?table=${encodeURIComponent(nomorMeja)}` : '/menu'

  function tambahKeKeranjang(kunciItem: string, id: string) {
    const ditemukan = menu.find((item) => item.id === id)
    if (!ditemukan) return
    tambah(ditemukan)
    setDitambahkan((daftar) => (daftar.includes(kunciItem) ? daftar : [...daftar, kunciItem]))
  }

  function tambahSatuPaket(indeksPaket: number, paket: PaketRekomendasi) {
    const kunciBaru: string[] = []
    for (const item of paket.items) {
      const kunci = `${indeksPaket}:${item.menuId}`
      if (ditambahkan.includes(kunci)) continue
      const ditemukan = menu.find((m) => m.id === item.menuId)
      if (!ditemukan) continue
      tambah(ditemukan)
      kunciBaru.push(kunci)
    }
    if (kunciBaru.length > 0) {
      setDitambahkan((daftar) => [...daftar, ...kunciBaru])
    }
  }

  return (
    <section
      aria-labelledby="judul-rekomendasi"
      className="rounded-xl border border-brand/20 bg-brand/5 p-5 shadow-card sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand text-surface">
          <Sparkles className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h2 id="judul-rekomendasi" className="font-display text-2xl font-medium text-ink">
            Butuh saran menu?
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Ceritakan suasana, tingkat pedas, dan anggaranmu. Kami bantu pilih kombinasi lauk dan
            sayur.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit((values) => mutasi.mutate(values))}
        noValidate
        className="mt-5 grid gap-4 sm:grid-cols-3"
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="rekomendasi-suasana" className="text-xs font-medium text-ink">
            Suasana hati
          </label>
          <select
            id="rekomendasi-suasana"
            aria-invalid={errors.mood ? true : undefined}
            aria-describedby={errors.mood ? 'rekomendasi-suasana-error' : undefined}
            {...register('mood')}
            className={cn(KELAS_SELECT, errors.mood && 'border-destructive')}
          >
            {MOOD.map((nilai) => (
              <option key={nilai} value={nilai}>
                {labelMood(nilai)}
              </option>
            ))}
          </select>
          <PesanError id="rekomendasi-suasana-error" pesan={errors.mood?.message} />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="rekomendasi-pedas" className="text-xs font-medium text-ink">
            Tingkat pedas
          </label>
          <select
            id="rekomendasi-pedas"
            aria-invalid={errors.tingkatPedas ? true : undefined}
            aria-describedby={errors.tingkatPedas ? 'rekomendasi-pedas-error' : undefined}
            {...register('tingkatPedas', { valueAsNumber: true })}
            className={cn(KELAS_SELECT, errors.tingkatPedas && 'border-destructive')}
          >
            <option value={0}>Tidak pedas</option>
            <option value={1}>Pedas sedang</option>
            <option value={2}>Sangat pedas</option>
          </select>
          <PesanError id="rekomendasi-pedas-error" pesan={errors.tingkatPedas?.message} />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="rekomendasi-anggaran" className="text-xs font-medium text-ink">
            Anggaran (Rp)
          </label>
          <input
            id="rekomendasi-anggaran"
            type="number"
            min={1}
            inputMode="numeric"
            placeholder="15000"
            aria-invalid={errors.anggaran ? true : undefined}
            aria-describedby={errors.anggaran ? 'rekomendasi-anggaran-error' : undefined}
            {...register('anggaran', { valueAsNumber: true })}
            className={cn(KELAS_INPUT, errors.anggaran && 'border-destructive')}
          />
          <PesanError id="rekomendasi-anggaran-error" pesan={errors.anggaran?.message} />
        </div>

        <div className="sm:col-span-3">
          <Button type="submit" variant="default" disabled={mutasi.isPending || menuLoading}>
            {mutasi.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Mencari kombinasi...
              </>
            ) : (
              <>
                <Sparkles className="size-4" aria-hidden="true" />
                Lihat rekomendasi
              </>
            )}
          </Button>
        </div>
      </form>

      {mutasi.isError && (
        <div
          role="alert"
          className="mt-5 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          Rekomendasi gagal dimuat. Kamu tetap bisa memilih menu sendiri dari katalog.
        </div>
      )}

      {hasil?.data === null && (
        <div
          role="status"
          className="mt-5 rounded-lg border border-border bg-surface px-4 py-3 text-sm text-muted-foreground"
        >
          <p className="font-medium text-ink">
            {hasil.alasan ??
              (hasil.kodeAlasan
                ? pesanKodeAlasan(hasil.kodeAlasan)
                : 'Rekomendasi sedang tidak tersedia.')}
          </p>
          <Link to={menuUrl} className="mt-2 inline-block text-sm font-medium text-brand hover:underline">
            Buka katalog menu
          </Link>
        </div>
      )}

      {daftarPaket.length > 0 && (
        <div className="mt-5 space-y-4" role="status">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {daftarPaket.length} pilihan kombinasi untukmu
            </p>
            <p className="text-xs text-muted-foreground">
              Jumlah porsi bisa diubah di keranjang sebelum checkout.
            </p>
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            {daftarPaket.map((paket, indeksPaket) => {
              const semuaSudahDitambahkan = paket.items.every((item) =>
                ditambahkan.includes(`${indeksPaket}:${item.menuId}`),
              )
              return (
                <div
                  key={`${indeksPaket}-${paket.items.map((item) => item.menuId).join('-')}`}
                  className="flex flex-col justify-between rounded-lg border border-border bg-surface p-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center rounded-full bg-brand/10 px-2.5 py-0.5 text-xs font-semibold text-brand">
                        Pilihan {indeksPaket + 1}
                      </span>
                      <span className="font-display text-lg font-medium text-ink">
                        {formatRupiahFull(paket.totalHarga)}
                      </span>
                    </div>
                    <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                      {paket.alasan}
                    </p>
                    <ul className="mt-3 divide-y divide-border border-t border-border">
                      {paket.items.map((item) => {
                        const kunciItem = `${indeksPaket}:${item.menuId}`
                        const sudahDitambahkan = ditambahkan.includes(kunciItem)
                        return (
                          <li
                            key={kunciItem}
                            className="flex items-center justify-between gap-2 py-2.5"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-ink">{item.nama}</p>
                              <p className="text-xs text-muted-foreground">
                                Rp{formatRupiah(item.harga)}
                              </p>
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => tambahKeKeranjang(kunciItem, item.menuId)}
                              disabled={sudahDitambahkan}
                            >
                              {sudahDitambahkan ? (
                                <>
                                  <Check className="size-4" aria-hidden="true" />
                                  Ditambahkan
                                </>
                              ) : (
                                <>
                                  <Plus className="size-4" aria-hidden="true" />
                                  Tambah
                                </>
                              )}
                            </Button>
                          </li>
                        )
                      })}
                    </ul>
                  </div>

                  <div className="mt-3 border-t border-border pt-3">
                    <Button
                      type="button"
                      variant={semuaSudahDitambahkan ? 'outline' : 'default'}
                      size="sm"
                      className="w-full"
                      onClick={() => tambahSatuPaket(indeksPaket, paket)}
                      disabled={semuaSudahDitambahkan}
                    >
                      {semuaSudahDitambahkan ? (
                        <>
                          <Check className="size-4" aria-hidden="true" />
                          Paket ditambahkan
                        </>
                      ) : (
                        <>
                          <Plus className="size-4" aria-hidden="true" />
                          Tambah paket ini
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}
